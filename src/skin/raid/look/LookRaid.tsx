import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AddEquation, BoxGeometry, Color, CustomBlending, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, OneFactor, PlaneGeometry, ShaderMaterial, SrcColorFactor, Vector2, Vector3, ZeroFactor } from 'three';
import { RAID_LIGHT } from '../../../engine/raid/raidConfig';
import type { RaidState } from '../../../engine/raid/types';
import { useStore } from '../../../state/store';
import { meshModel, toGeometry } from '../../dream/models';
import { COLOURS as DREAM_COLOURS, GLOW as DREAM_GLOW, MODELS as DREAM_MODELS } from '../../dream/models.gen';
import { seatPosition } from '../../scene/layout';
import type { RaidBody } from '../../table/BarnTable';
import { solid } from '../../voxel/paint';
import { NIGHT_OUT_MS, nightAt } from '../wolfAct';
import { CELL_M } from './cell';
import { LookWolf } from './LookWolf';
import type { LookWolfHandle } from './LookWolf';
import { LEGS, PAW_PIVOT_HEIGHT, PIVOT, point, solve } from './rig';
import { WARN_K, headOf, lookFrame } from './stage';
import type { LookEnv } from './stage';

/**
 * The wolf raid in the new look (docs/raid/look/04 to 06), in the barn: the wolf of wolf.json on its 22 bones, placed
 * and posed by stage.ts every frame (read from the store, so nothing here renders the table again), the full moon
 * behind the howl, the night with its pool of moonlight on the thing to look at (and a small pool on the sheep the wolf
 * looks at), the wool puff, strand and tufts, puffs of straw or snow at its paws and its breath in the cold. Every move
 * is fixed; nothing is random.
 *
 * It writes, for the table: `bodies` (the whole-sheep moves, and which name tags slide under their sheep's feet so no
 * tag is ever drawn on the wolf), and `gaze` (where the wolf's head is, for the sheep to watch).
 */
const LEFT = new Color().setRGB(0.6 * RAID_LIGHT, 0.95 * RAID_LIGHT, 2.1 * RAID_LIGHT);
/** What the pool of moonlight leaves (#DDE6FF, the dream's moonlight): wool stays white under it. */
const POOL = new Color('#DDE6FF').convertSRGBToLinear();
const NIGHT_ORDER = 50, MOON_ORDER = 55, WOLF_ORDER = 60;
const MAX_CUBES = 48, PUFFS = 24;
const WOOL2 = new Color().setRGB(...solid('wool', 2)), WOOL1 = new Color().setRGB(...solid('wool', 1));
const STRAW = new Color().setRGB(...solid('straw', -1)), SNOW = new Color().setRGB(...solid('snow', 2));

export function LookRaid({ n, ringOf, still, gaze, bodies, looking }: {
  n: number; ringOf: (seat: number) => number; still: boolean; gaze?: [number, number, number];
  bodies: Map<number, RaidBody>; looking?: { current: number | null };
}) {
  const wolf = useRef<LookWolfHandle>(null);
  const night = useMemo(() => new ShaderMaterial({
    uniforms: {
      uNight: { value: 0 }, uLeft: { value: LEFT }, uPool: { value: POOL }, uAspect: { value: 1.6 },
      uSpot: { value: new Vector2(0.5, 0.5) }, uReach: { value: 0.3 }, uOn: { value: 1 },
      uSpot2: { value: new Vector2(0.5, 0.5) }, uReach2: { value: 0.1 }, uOn2: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // The picture is multiplied by what the night leaves of each colour; inside a pool (soft edge, the last 10 of its 34
    // cells) far more is left, a cool white. Two pools: the wolf's, and the small one on the sheep it looks at.
    fragmentShader: `uniform float uNight; uniform vec3 uLeft; uniform vec3 uPool; uniform float uAspect;
      uniform vec2 uSpot; uniform float uReach; uniform float uOn; uniform vec2 uSpot2; uniform float uReach2; uniform float uOn2; varying vec2 vUv;
      void main() {
        float d = length((vUv - uSpot) * vec2(uAspect, 1.0)), d2 = length((vUv - uSpot2) * vec2(uAspect, 1.0));
        float pool = max(uOn * (1.0 - smoothstep(uReach * 0.7, uReach, d)), uOn2 * (1.0 - smoothstep(uReach2 * 0.6, uReach2, d2)));
        vec3 left = mix(uLeft, uPool, pool);
        gl_FragColor = vec4(mix(vec3(1.0), left, uNight), 1.0);
      }`,
    transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    depthTest: false, depthWrite: false, toneMapped: false, fog: false,
  }), []);
  const quad = useMemo(() => new PlaneGeometry(2, 2), []);
  // The full moon: the dream's own model (moonFull), unlit, never hazed, only behind the howl.
  const moon = useMemo(() => {
    const mm = meshModel('moonFull', DREAM_MODELS.moonFull, DREAM_COLOURS, DREAM_GLOW, { festive: true, ao: false });
    const g = toGeometry({ pos: [...mm.lit.pos, ...mm.glow.pos], nor: [...mm.lit.nor, ...mm.glow.nor], col: [...mm.lit.col, ...mm.glow.col], idx: [...mm.lit.idx, ...mm.glow.idx.map((i) => i + mm.lit.pos.length / 3)] });
    g.center();
    const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: DoubleSide, transparent: true }));
    m.renderOrder = MOON_ORDER;
    m.visible = false;
    return m;
  }, []);
  const cubeGeo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const woolMat = useMemo(() => new MeshLambertMaterial({ color: '#FFFFFF', fog: false, transparent: true }), []);
  const puffMat = useMemo(() => new MeshLambertMaterial({ color: WOOL2, fog: false, transparent: true }), []);
  const dustMat = useMemo(() => new MeshLambertMaterial({ color: '#FFFFFF', fog: false, transparent: true }), []);
  useEffect(() => () => { night.dispose(); quad.dispose(); moon.geometry.dispose(); (moon.material as MeshBasicMaterial).dispose(); cubeGeo.dispose(); woolMat.dispose(); puffMat.dispose(); dustMat.dispose(); }, [night, quad, moon, cubeGeo, woolMat, puffMat, dustMat]);
  const nightMesh = useRef<Mesh>(null), cubes = useRef<InstancedMesh>(null), puff = useRef<Mesh>(null), dust = useRef<InstancedMesh>(null);
  const holder = useRef<Group>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const st = useRef({ raid: null as RaidState | null, goneAt: null as number | null, stealAt: null as number | null, lifts: {} as Record<string, number>, puffs: [] as { x: number; z: number; at: number; snow: boolean }[], tagApart: new Map<number, number>() });
  const v = useMemo(() => new Vector3(), []), w = useMemo(() => new Vector3(), []);

  // Every instance parked at no size until it is wanted.
  useEffect(() => {
    dummy.scale.setScalar(0); dummy.updateMatrix();
    for (const m of [cubes.current, dust.current]) if (m) { for (let i = 0; i < m.count; i++) m.setMatrixAt(i, dummy.matrix); m.instanceMatrix.needsUpdate = true; }
  }, [dummy]);

  useFrame(({ camera, size }) => {
    const s = st.current;
    const { game, now } = useStore.getState();
    const live = game?.phase === 'raid' ? game.raid ?? null : null;
    if (live) {
      if (s.raid?.startedAt !== live.startedAt) { s.stealAt = null; s.puffs = []; }
      s.raid = live; s.goneAt = null;
      if (live.phase === 'steal' && s.stealAt === null) s.stealAt = now;
    } else if (s.raid && s.goneAt === null) s.goneAt = now;
    const env: LookEnv = { n, ringOf, stealAt: s.stealAt, goneAt: s.goneAt, looking: looking?.current ?? null, reduced: still };
    const f = lookFrame(s.raid, now, env);
    if (import.meta.env.DEV) (window as unknown as { __lookFrame?: unknown }).__lookFrame = { act: f.act, show: f.show, x: f.x, z: f.z, yaw: f.yaw, now, holder: holder.current?.visible, cam: camera.position.toArray() };
    if (!f.show && s.goneAt !== null && now - s.goneAt >= NIGHT_OUT_MS + 2000) { s.raid = null; s.goneAt = null; s.stealAt = null; }

    // ---- the wolf
    const h = wolf.current;
    if (holder.current) holder.current.visible = f.show;
    if (h && f.show) {
      h.group.position.set(f.x, f.y, f.z);
      h.group.rotation.set(0, f.yaw, 0);
      h.set(f.pose, { opacity: f.opacity, eyesOnly: f.eyesOnly, eyeFade: f.eyeFade });
      const head = headOf(f.pose, f.x, f.y, f.z, f.yaw);
      if (gaze) { gaze[0] = head[0]; gaze[1] = head[1]; gaze[2] = head[2]; }
    }

    // ---- the whole sheep, and the name tags kept off the wolf's head
    bodies.clear();
    for (const [seat, m] of f.bodies) bodies.set(seat, { ...m });
    if (f.show && !f.eyesOnly && s.raid) {
      const head = headOf(f.pose, f.x, f.y, f.z, f.yaw);
      v.set(head[0], head[1], head[2]).project(camera);
      for (const sh of s.raid.sheep) {
        const p = seatPosition(ringOf(sh.seat), n);
        w.set(p.x, 1.45, p.z).project(camera);
        const apart = Math.hypot((v.x - w.x) * size.width * 0.5, (v.y - w.y) * size.height * 0.5) > 120;
        if (!apart) s.tagApart.set(sh.seat, now);
        const low = now - (s.tagApart.get(sh.seat) ?? -Infinity) < 300;
        if (low) bodies.set(sh.seat, { ...(bodies.get(sh.seat) ?? { out: 0, up: 0, turn: 0, tip: 0, lean: 0, sy: 1, sxz: 1, side: 0 }), tagLow: true });
      }
      if (f.act === 'fleece' && s.raid.outcome?.victim != null && f.t < 1450) {
        const vv = s.raid.outcome.victim;
        bodies.set(vv, { ...(bodies.get(vv) ?? { out: 0, up: 0, turn: 0, tip: 0, lean: 0, sy: 1, sxz: 1, side: 0 }), tagLow: true });
      }
    }

    // ---- the night and its pools
    const dark = still ? 0 : nightAt(s.raid, now, env);
    night.uniforms.uNight.value = Math.min(1, dark);
    if (nightMesh.current) nightMesh.current.visible = dark > 0.002;
    if (dark > 0.002) {
      const toScreen = (x: number, z: number, r: number, out: Vector2) => {
        w.copy(camera.up).applyQuaternion(camera.quaternion).multiplyScalar(r).add(v.set(x, 0.4, z)).project(camera);
        v.set(x, 0.4, z).project(camera);
        out.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
        return Math.max(0.04, Math.hypot(w.x - v.x, (w.y - v.y)) * 0.5);
      };
      night.uniforms.uReach.value = toScreen(f.pool.x, f.pool.z, f.pool.r * CELL_M, night.uniforms.uSpot.value as Vector2);
      night.uniforms.uOn.value = f.show ? f.pool.on : 0;
      if (f.small) night.uniforms.uReach2.value = toScreen(f.small.x, f.small.z, 16 * CELL_M, night.uniforms.uSpot2.value as Vector2);
      night.uniforms.uOn2.value = f.small ? f.small.on : 0;
      night.uniforms.uAspect.value = size.width / Math.max(1, size.height);
    }

    // ---- the full moon behind the howl: 30% of the picture's height, on the line through the wolf's chest and head
    const howl = !still && f.show && (f.act === 'arrive' || f.act === 'howl' || (f.act === 'lurk'));
    moon.visible = howl;
    if (howl) {
      const head = headOf(f.pose, f.x, f.y, f.z, f.yaw);
      const chest = [f.x, f.y + 17 * CELL_M, f.z];
      const at = [chest[0] + (head[0] - chest[0]) * 0.62, chest[1] + (head[1] - chest[1]) * 0.62, chest[2] + (head[2] - chest[2]) * 0.62];
      v.set(at[0], at[1], at[2]).sub(camera.position).normalize();
      // Just past the yard's fence: in front of the far hills and trees (which would hide it), behind the doors and the wolf.
      const D = 13;
      moon.position.copy(camera.position).addScaledVector(v, D);
      moon.lookAt(camera.position);
      const fov = (camera as unknown as { fov?: number }).fov ?? 40;
      const tall = (2 * D * Math.tan((fov * Math.PI) / 360)) / 1.275;
      moon.scale.setScalar((0.3 * tall) / 32);
      (moon.material as MeshBasicMaterial).opacity = Math.min(1, dark * 1.2);
    }

    // ---- the wool: the puff, the strand, the chomp's cubes and the tufts
    const c = cubes.current;
    let k = 0;
    const wool = f.show ? f.wool : null;
    if (puff.current) {
      const p = wool?.puff;
      puff.current.visible = !!p && p.grow > 0.01;
      if (p) {
        const tall = (s.raid?.outcome?.wool ?? 1) >= 2 ? 3 : 2;
        puff.current.position.set(p.x, p.y, p.z);
        puff.current.rotation.set(0, p.yaw, 0);
        const g = Math.max(0.001, p.grow) * CELL_M;
        puff.current.scale.set((p.inJaws ? 4 : 4) * g, tall * p.squash * g, (p.inJaws ? 6 : 6) * g);
      }
    }
    if (c) {
      if (wool?.strand) {
        const { from, to } = wool.strand;
        for (let i = 0; i < 5; i++) {
          const u = (i + 0.5) / 5;
          dummy.position.set(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, from[2] + (to[2] - from[2]) * u);
          dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(CELL_M); dummy.updateMatrix();
          c.setMatrixAt(k, dummy.matrix); c.setColorAt(k++, WOOL2);
        }
      }
      for (const q of wool?.cubes ?? []) {
        if (k >= MAX_CUBES) break;
        dummy.position.set(q.x, q.y, q.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(Math.max(0, q.size) * CELL_M); dummy.updateMatrix();
        c.setMatrixAt(k, dummy.matrix); c.setColorAt(k++, q.big ? WOOL1 : WOOL2);
      }
      dummy.scale.setScalar(0); dummy.updateMatrix();
      for (let i = k; i < MAX_CUBES; i++) c.setMatrixAt(i, dummy.matrix);
      c.instanceMatrix.needsUpdate = true;
      if (c.instanceColor) c.instanceColor.needsUpdate = true;
    }

    // ---- paw puffs (straw in the barn, snow outside) at each paw's landing, and breath at the howl
    const d = dust.current;
    if (d) {
      let j = 0;
      if (!still && f.show && !f.eyesOnly) {
        const { world } = solve(f.pose);
        for (const leg of Object.keys(LEGS) as (keyof typeof LEGS)[]) {
          const lift = f.pose.feet?.[leg]?.lift ?? 0, was = s.lifts[leg] ?? 0;
          if (was > 0.3 && lift === 0) {
            const paw = LEGS[leg][2], a = PIVOT[paw], p = point(world, paw, [a[0], a[1] - PAW_PIVOT_HEIGHT, a[2]]);
            const fx = Math.cos(f.yaw), fz = -Math.sin(f.yaw), rx = Math.sin(f.yaw), rz = Math.cos(f.yaw);
            const x = f.x + (p[0] * fx + p[2] * rx) * CELL_M, z = f.z + (p[0] * fz + p[2] * rz) * CELL_M;
            s.puffs.push({ x, z, at: now, snow: z > 7 });
          }
          s.lifts[leg] = lift;
        }
        s.puffs = s.puffs.filter((p) => now - p.at < 240).slice(-8);
        for (const p of s.puffs) {
          const u = (now - p.at) / 240;
          for (let i = 0; i < 3 && j < PUFFS; i++) {
            const a = (i * 2 * Math.PI) / 3 + 0.4;
            dummy.position.set(p.x + Math.cos(a) * 1.6 * u * CELL_M, (2 * Math.sin(Math.PI * u) + 0.5) * CELL_M, p.z + Math.sin(a) * 1.6 * u * CELL_M);
            dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(CELL_M * (1 - u * 0.5)); dummy.updateMatrix();
            d.setMatrixAt(j, dummy.matrix); d.setColorAt(j++, p.snow ? SNOW : STRAW);
          }
        }
        // Breath: three puffs from the mouth at 1,050, 1,200 and 1,350 ms of the warning, rising and shrinking over 700 ms.
        if (s.raid && now < s.raid.raceStartsAt) {
          const t = (now - s.raid.startedAt) / WARN_K;
          const mouth = point(world, 'head', [24, 19, 0]);
          const fx = Math.cos(f.yaw), fz = -Math.sin(f.yaw);
          for (const at of [1050, 1200, 1350]) {
            const u = (t - at) / 700;
            if (u < 0 || u > 1 || j >= PUFFS) continue;
            const along = (14 * u * 0.7);
            dummy.position.set(f.x + (mouth[0] + along) * fx * CELL_M, f.y + (mouth[1] + 3 * u) * CELL_M, f.z + (mouth[0] + along) * fz * CELL_M);
            dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(CELL_M * (1 - u)); dummy.updateMatrix();
            d.setMatrixAt(j, dummy.matrix); d.setColorAt(j++, SNOW);
          }
        }
      }
      dummy.scale.setScalar(0); dummy.updateMatrix();
      for (let i = j; i < PUFFS; i++) d.setMatrixAt(i, dummy.matrix);
      d.instanceMatrix.needsUpdate = true;
      if (d.instanceColor) d.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      <mesh ref={nightMesh} geometry={quad} material={night} frustumCulled={false} renderOrder={NIGHT_ORDER} visible={false} />
      <primitive object={moon} />
      <group ref={holder} visible={false}>
        <group renderOrder={WOLF_ORDER}><LookWolf ref={wolf} /></group>
      </group>
      <mesh ref={puff} geometry={cubeGeo} material={puffMat} renderOrder={WOLF_ORDER + 2} visible={false} castShadow />
      <instancedMesh ref={cubes} args={[cubeGeo, woolMat, MAX_CUBES]} frustumCulled={false} renderOrder={WOLF_ORDER + 3} />
      <instancedMesh ref={dust} args={[cubeGeo, dustMat, PUFFS]} frustumCulled={false} renderOrder={WOLF_ORDER + 3} />
    </>
  );
}
