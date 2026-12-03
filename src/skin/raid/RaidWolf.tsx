import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AddEquation, AdditiveBlending, BoxGeometry, CanvasTexture, Color, CustomBlending, InstancedMesh, MeshBasicMaterial, Object3D, OneFactor, PlaneGeometry, ShaderMaterial, SrcColorFactor, ZeroFactor } from 'three';
import type { Mesh } from 'three';
import { RAID_LIGHT, STEAL_MS } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import { useStore } from '../../state/store';
import { BARN, SHEEP_SCALE, seatPosition } from '../scene/layout';
import { WolfRig, WOLF_ORDER } from './WolfRig';
import type { WolfHandle } from './WolfRig';
import { BITE, DOOR, NIGHT_OUT_MS, REST, WOLF_DRAW, nightAt, stealStart, wolfFrame, wolfHead } from './wolfAct';

/**
 * Wolf Raid in the barn (Brian, 2026-12-03: "make it more exciting/scary, the models for it and just overall are really
 * underwhelming"). The wolf is the dire wolf of voxel/direWolf.ts on the rig of WolfRig.tsx, and everything it does is
 * raid/wolfAct.ts, read from the store every frame, so nothing here re-renders the table. Round it:
 *
 *  the night    one layer over the whole picture that takes most of its light away, the warm colours most, drawn after
 *               the barn and the sheep and before the wolf: the barn turns to moonlight and the wolf, its eyes and
 *               the wool it takes keep their own light. It eases in and out on the game's clock; nothing flashes (the
 *               game is for children: docs/raid/PLAN_WOLF_RAID.md, 4.6).
 *  the moon     a shaft of cold light on the floor inside the open doors.
 *  the wool     at the bite, tufts burst off the victim's back and fall (fixed paths, never random); the wolf carries a
 *               mouthful away. Wool is destroyed: nobody gains it. The victim's own model is never changed.
 *
 * `still` (reduced motion): the wolf simply stands in the doors while the raid is on; no night, no tufts.
 * `gaze`: where its head is, written here every frame for the table's sheep to watch.
 */
/** The share of the barn's light the night leaves, colour by colour (linear): RAID_LIGHT of it over all, the red least and the blue most. */
const LEFT = new Color().setRGB(0.6 * RAID_LIGHT, 0.95 * RAID_LIGHT, 2.1 * RAID_LIGHT);
const NIGHT_ORDER = 50;
const TUFTS = 36, TUFT = 0.085, TUFT_MS = 1250;
const TUFTS_BY_WOOL = [0, 22, TUFTS];
/** Each tuft's own way off the sheep (plan: "never random"): out and up, a spin, a moment's delay, its own size and tone. */
const PATHS = Array.from({ length: TUFTS }, (_, i) => ({
  vx: Math.sin(i * 2.4) * (1.1 + (i % 4) * 0.45), vy: 2.2 + Math.cos(i * 1.7) * 1.2 + (i % 3) * 0.5, vz: Math.cos(i * 2.4) * (1.1 + (i % 4) * 0.45),
  spin: 3 + (i % 5), late: (i % 7) * 24, size: 0.7 + ((i * 7) % 5) * 0.2, tone: ['#FFFFFF', '#EDE7DC', '#D8D1C4'][i % 3],
}));
const GRAVITY = 6.5;

let shaftMap: CanvasTexture | null = null;
function shaft(): CanvasTexture {
  if (shaftMap) return shaftMap;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const x = c.getContext('2d')!, d = x.createImageData(64, 128);
  for (let v = 0; v < 128; v++) for (let u = 0; u < 64; u++) {
    // Brightest at the doors (the canvas's last row, which the plane lays at +z), fading into the barn; soft at its sides.
    const along = v / 127, side = 1 - Math.abs(u / 31.5 - 1), a = along ** 1.6 * Math.min(1, side * 3);
    const i = (v * 64 + u) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = Math.round(255 * a);
  }
  x.putImageData(d, 0, 0);
  shaftMap = new CanvasTexture(c);
  return shaftMap;
}

export function RaidWolf({ n, ringOf, still, gaze }: { n: number; ringOf: (seat: number) => number; still: boolean; gaze?: [number, number, number] }) {
  const rig = useRef<WolfHandle>(null);
  const night = useMemo(() => new ShaderMaterial({
    uniforms: { uNight: { value: 0 }, uLeft: { value: LEFT } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // What is written is the share of each colour's light that is left, and the picture is multiplied by it: the warm
    // lamps lose most, the blue least, so the barn turns to moonlight. Darker toward the picture's edges, so the eye
    // is drawn to the middle of the barn. Past 1 (the fleece) it only deepens a little.
    fragmentShader: 'uniform float uNight; uniform vec3 uLeft; varying vec2 vUv; void main() { float e = smoothstep(0.22, 0.82, length(vUv - 0.5)); vec3 left = uLeft * mix(1.0, 0.42, e) * (1.0 - 1.6 * max(0.0, uNight - 1.0)); gl_FragColor = vec4(mix(vec3(1.0), left, min(1.0, uNight)), 1.0); }',
    transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    depthTest: false, depthWrite: false, toneMapped: false, fog: false,
  }), []);
  const quad = useMemo(() => new PlaneGeometry(2, 2), []);
  const moon = useMemo(() => new MeshBasicMaterial({ map: shaft(), color: '#9FB6FF', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }), []);
  const moonGeo = useMemo(() => new PlaneGeometry(BARN.backDoor.maxX - BARN.backDoor.minX + 1.2, 5.2).rotateX(-Math.PI / 2), []);
  const fluff = useMemo(() => new MeshBasicMaterial({ color: '#FFFFFF', transparent: true, fog: false }), []);
  const cube = useMemo(() => new BoxGeometry(TUFT, TUFT, TUFT), []);
  useEffect(() => () => { night.dispose(); quad.dispose(); moon.dispose(); moonGeo.dispose(); fluff.dispose(); cube.dispose(); }, [night, quad, moon, moonGeo, fluff, cube]);
  const tufts = useRef<InstancedMesh>(null);
  const moonMesh = useRef<Mesh>(null), nightMesh = useRef<Mesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  // Parked at no size until a fleece: an instance left at its identity matrix is a white cube on the millstone.
  useEffect(() => {
    const m = tufts.current;
    if (!m) return;
    dummy.scale.setScalar(0); dummy.updateMatrix();
    const tone = new Color();
    for (let i = 0; i < TUFTS; i++) { m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tone.set(PATHS[i].tone)); }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [dummy]);
  // The raid as last seen (kept while the wolf leaves), when it went, and when this screen saw the fleece begin.
  const st = useRef({ raid: null as RaidState | null, goneAt: null as number | null, stealAt: null as number | null, dark: 0, shown: false });

  useFrame(() => {
    const s = st.current;
    const { game, now } = useStore.getState();
    const live = game?.phase === 'raid' ? game.raid ?? null : null;
    if (live) {
      if (s.raid?.startedAt !== live.startedAt) s.stealAt = null;
      s.raid = live; s.goneAt = null;
      if (live.phase === 'steal' && s.stealAt === null) s.stealAt = now;
    } else if (s.raid && s.goneAt === null) s.goneAt = now;
    const up = !!s.raid && now >= s.raid.startedAt;

    // ---- the wolf
    const root = rig.current?.root;
    let f = wolfFrame(s.raid, now, { n, ringOf, stealAt: s.stealAt, goneAt: s.goneAt });
    if (still) f = up && s.goneAt === null ? { show: true, act: 'howl', x: DOOR.x, y: 0, z: DOOR.z, yaw: Math.PI, pose: { ...REST, headPitch: 0.2, jaw: 0.25, eyes: 1.2, rage: 0.4 }, bite: 0 } : { ...f, show: false };
    if (!f.show && s.goneAt !== null && now - s.goneAt >= NIGHT_OUT_MS) { s.raid = null; s.goneAt = null; s.stealAt = null; }
    if (root) {
      root.visible = f.show;
      if (f.show) {
        root.position.set(f.x, f.y, f.z);
        root.rotation.y = f.yaw;
        rig.current!.set(f.pose);
      }
    }
    if (gaze && f.show) { const h = wolfHead(f); gaze[0] = h[0]; gaze[1] = h[1]; gaze[2] = h[2]; }

    // ---- the night: down as the raid begins, back as it ends, read off the game's clock (wolfAct.nightAt)
    s.dark = still ? 0 : nightAt(s.raid, now, { stealAt: s.stealAt, goneAt: s.goneAt });
    night.uniforms.uNight.value = s.dark;
    if (nightMesh.current) nightMesh.current.visible = s.dark > 0.002;
    moon.opacity = Math.min(1, s.dark) * 0.4;
    if (moonMesh.current) moonMesh.current.visible = s.dark > 0.002;

    // ---- the wool: off the victim's back at the bite
    const t = tufts.current;
    if (!t) return;
    const o = s.raid?.outcome;
    const since = s.raid && o && o.victim !== null && o.wool > 0 && (s.raid.phase === 'steal' || s.raid.phase === 'done') ? now - (stealStart(s.raid, s.stealAt) + BITE * STEAL_MS) : -1;
    const flying = !still && since >= 0 && since < TUFT_MS + 200;
    if (!flying && !s.shown) return;
    s.shown = flying;
    const from = flying ? seatPosition(ringOf(o!.victim!), n) : null, count = flying ? TUFTS_BY_WOOL[Math.min(2, o!.wool)] : 0;
    for (let i = 0; i < TUFTS; i++) {
      const p = PATHS[i], u = (since - p.late) / 1000, on = i < count && u > 0 && u < TUFT_MS / 1000;
      if (on && from) {
        dummy.position.set(from.x + p.vx * u, Math.max(TUFT / 2, 0.95 * SHEEP_SCALE + p.vy * u - (GRAVITY * u * u) / 2), from.z + p.vz * u);
        dummy.rotation.set(u * p.spin, u * p.spin * 0.7, 0);
        dummy.scale.setScalar(p.size * (1 - Math.max(0, (u - 0.85) / (TUFT_MS / 1000 - 0.85))));
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      t.setMatrixAt(i, dummy.matrix);
    }
    t.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <mesh ref={nightMesh} geometry={quad} material={night} frustumCulled={false} renderOrder={NIGHT_ORDER} visible={false} />
      <mesh ref={moonMesh} geometry={moonGeo} material={moon} position={[0, 0.03, BARN.maxZ - 2.5]} renderOrder={NIGHT_ORDER + 2} visible={false} />
      <WolfRig ref={rig} scale={WOLF_DRAW} />
      <instancedMesh ref={tufts} args={[cube, fluff, TUFTS]} frustumCulled={false} renderOrder={WOLF_ORDER + 4} />
    </>
  );
}
