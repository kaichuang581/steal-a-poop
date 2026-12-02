import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, Color, Group, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, Object3D } from 'three';
import { STEAL_MS } from '../../engine/raid/raidConfig';
import { useStore } from '../../state/store';
import { BARN, SHEEP_SCALE, seatPosition } from '../scene/layout';
import { solid } from '../voxel/paint';
import { wolfModel } from '../voxel/characters';

/**
 * Wolf Raid in the barn (plan 4.4 and 4.5): the game's own voxel wolf (voxel/characters.ts, built for the old steal
 * feature) drawn unlit in ink 0, a dark shape standing in the open back doors past the ring, with two brass eyes that
 * do not flash. It walks in from behind the wall as the raid begins and walks off when it ends. At the fleece, wool tufts
 * fly from the victim to the wolf, which takes them (wool is destroyed, nobody gains it). Read from the store each frame,
 * so nothing here re-renders the table. `still`: reduced motion or the Low tier, the wolf simply stands there, no tufts.
 */
export const WOLF_AT = { x: 1.25, z: BARN.maxZ + 1.4 } as const;
const WOLF_DRAW = 1.5;
/** Behind the back wall, out of the camera's sight, where the wolf comes from and goes back to. */
const WOLF_FROM_X = 3.6;
const WALK_MS = 600;
/** The plan says 0.05 m cubes; at the wide shot that is about 5 px on a cream floor and was not seen, so a tuft is 0.16 m. */
const TUFT = 0.16;
const TUFT_FLIGHT_MS = 700;
/** How high the tufts arc (m): over the tree, the presents and the heads between the victim and the doors, where a low arc hid them. */
const TUFT_ARC = 2.2;
const TUFT_GAP_MS = 40;
const TUFTS_BY_WOOL = [0, 10, 16];
/** Fixed offsets for the tufts (plan: "never random"), a small spread round each path. */
const SPREAD = Array.from({ length: 16 }, (_, i) => [Math.sin(i * 2.4) * 0.22, Math.cos(i * 1.7) * 0.18, Math.sin(i * 3.1) * 0.2] as const);

const rgb = (c: readonly number[]) => new Color(c[0], c[1], c[2]);
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export function RaidWolf({ n, ringOf, still }: { n: number; ringOf: (seat: number) => number; still: boolean }) {
  const model = useMemo(() => wolfModel(), []);
  const ink = useMemo(() => new MeshBasicMaterial({ color: rgb(solid('ink', 0)) }), []);
  const eyes = useMemo(() => new MeshBasicMaterial({ color: rgb(solid('brass', 2)) }), []);
  const fluff = useMemo(() => new MeshLambertMaterial({ color: rgb(solid('trimWhite', 2)) }), []);
  const cube = useMemo(() => new BoxGeometry(TUFT, TUFT, TUFT), []);
  const root = useRef<Group>(null);
  const legs = useRef<(Group | null)[]>([]);
  const tufts = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  // The wolf's walk: when it set off, which way, and when the raid it came for was last seen.
  const st = useRef({ raidAt: -1, gone: -1 });

  useFrame(() => {
    const g = root.current;
    if (!g) return;
    const { game, now } = useStore.getState();
    const raid = game?.phase === 'raid' ? game.raid ?? null : null;
    if (raid) { st.current.raidAt = raid.startedAt; st.current.gone = -1; }
    else if (st.current.raidAt >= 0 && st.current.gone < 0) st.current.gone = now;

    // Where the wolf stands: walking in over WALK_MS from the raid's start, out over WALK_MS once it is gone.
    let x = WOLF_AT.x, walking = false, facing = Math.PI;
    if (!raid && st.current.gone < 0) { g.visible = false; hide(); return; }
    if (raid && now < raid.startedAt) { g.visible = false; hide(); return; }
    if (!still) {
      const inU = raid ? (now - raid.startedAt) / WALK_MS : 1;
      const outU = st.current.gone >= 0 ? (now - st.current.gone) / WALK_MS : 0;
      if (outU >= 1) { g.visible = false; st.current.raidAt = -1; st.current.gone = -1; hide(); return; }
      if (inU < 1) { x = WOLF_FROM_X + (WOLF_AT.x - WOLF_FROM_X) * ease(inU); walking = true; facing = -Math.PI / 2; }
      else if (outU > 0) { x = WOLF_AT.x + (WOLF_FROM_X - WOLF_AT.x) * ease(outU); walking = true; facing = Math.PI / 2; }
    } else if (!raid) { g.visible = false; st.current.raidAt = -1; st.current.gone = -1; hide(); return; }
    g.visible = true;
    g.position.set(x, 0, WOLF_AT.z);
    g.rotation.y = facing;
    const swing = walking ? Math.sin(now / 70) * 0.5 : 0;
    legs.current.forEach((l, i) => { if (l) l.rotation.x = (i % 3 === 0 ? 1 : -1) * swing; });

    // The tufts, from the victim to the wolf's mouth, one every TUFT_GAP_MS, each on a flat arc.
    const t = tufts.current;
    const o = raid?.outcome;
    if (!t || still || !raid || raid.phase !== 'steal' || !o || o.victim === null || o.wool <= 0) { hide(); return; }
    const from = seatPosition(ringOf(o.victim), n);
    const steal = raid.phaseEndsAt - STEAL_MS;
    const count = TUFTS_BY_WOOL[Math.min(2, o.wool)];
    const mouth = [WOLF_AT.x, 0.62 * WOLF_DRAW, WOLF_AT.z - 0.4] as const;
    for (let i = 0; i < 16; i++) {
      const u = (now - (steal + 100 + i * TUFT_GAP_MS)) / TUFT_FLIGHT_MS;
      const on = i < count && u > 0 && u < 1;
      const [dx, dy, dz] = SPREAD[i];
      const k = ease(Math.max(0, Math.min(1, u)));
      dummy.position.set(
        from.x + dx + (mouth[0] - from.x - dx) * k,
        0.9 * SHEEP_SCALE + dy + (mouth[1] - 0.9 * SHEEP_SCALE - dy) * k + Math.sin(Math.PI * k) * TUFT_ARC,
        from.z + dz + (mouth[2] - from.z - dz) * k,
      );
      dummy.rotation.set(k * 4 + i, k * 3, 0);
      dummy.scale.setScalar(on ? 1 : 0);
      dummy.updateMatrix();
      t.setMatrixAt(i, dummy.matrix);
    }
    t.instanceMatrix.needsUpdate = true;
  });
  function hide() {
    const t = tufts.current;
    if (!t) return;
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < 16; i++) t.setMatrixAt(i, dummy.matrix);
    t.instanceMatrix.needsUpdate = true;
  }

  const p = (part: { pivot: readonly number[] }) => [part.pivot[0], part.pivot[1], part.pivot[2]] as const;
  return (
    <>
      <group ref={root} visible={false} scale={WOLF_DRAW}>
        <mesh geometry={model.body.geo} material={ink} position={p(model.body)} />
        <mesh geometry={model.head.geo} material={ink} position={p(model.head)} />
        <mesh geometry={model.eyes.geo} material={eyes} position={p(model.eyes)} />
        <mesh geometry={model.tail.geo} material={ink} position={p(model.tail)} />
        {model.legs.map((leg, i) => (
          <group key={i} ref={(el) => { legs.current[i] = el; }} position={p(leg)}>
            <mesh geometry={leg.geo} material={ink} />
          </group>
        ))}
      </group>
      <instancedMesh ref={tufts} args={[cube, fluff, 16]} frustumCulled={false} />
    </>
  );
}
