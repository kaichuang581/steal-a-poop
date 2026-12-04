import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AddEquation, AdditiveBlending, BoxGeometry, CanvasTexture, Color, CustomBlending, InstancedMesh, MeshBasicMaterial, Object3D, OneFactor, PlaneGeometry, ShaderMaterial, SrcColorFactor, Vector2, Vector3, ZeroFactor } from 'three';
import type { Mesh } from 'three';
import { RAID_LIGHT, STEAL_MS } from '../../engine/raid/raidConfig';
import type { RaidState } from '../../engine/raid/types';
import { useStore } from '../../state/store';
import { BARN, SHEEP_SCALE, seatPosition } from '../scene/layout';
import { WolfRig, WOLF_ORDER } from './WolfRig';
import type { WolfHandle } from './WolfRig';
import { BITE, DOOR, NIGHT_OUT_MS, REST, WOLF_DRAW, nightAt, raidFocus, stealStart, wolfFrame, wolfHead } from './wolfAct';

/**
 * Wolf Raid in the barn. The wolf is the dire wolf of voxel/direWolf.ts on the rig of WolfRig.tsx, and everything it
 * does is raid/wolfAct.ts, read from the store every frame, so nothing here re-renders the table. Round it:
 *
 *  the night    one layer over the whole picture that takes most of its light away, the warm colours most, drawn after
 *               the barn and the sheep and before the wolf: the barn turns to moonlight. It is not even: a pool of
 *               moonlight lies on whatever the moment is about (wolfAct.raidFocus: the wolf in the doors, the whole
 *               ring through the race, the wolf and its sheep for the fleece), so the sheep stay white and the fleece
 *               can be seen (Brian, 2026-12-03: "really sloppily done": the first night turned every sheep to a navy
 *               slab). It eases in and out on the game's clock; nothing flashes (the game is for children:
 *               docs/raid/PLAN_WOLF_RAID.md, 4.6).
 *  the moon     a shaft of cold light on the floor inside the open doors.
 *  the wool     at the bite, tufts are torn off the victim's back toward the wolf, hang in the air and drift down
 *               (fixed paths, never random); the wolf carries a mouthful away. Wool is destroyed: nobody gains it.
 *               The victim's own model is never changed.
 *
 * `still` (reduced motion): the wolf simply stands in the doors while the raid is on; no night, no tufts.
 * `gaze`: where its head is, written here every frame for the table's sheep to watch.
 */
/** The share of the barn's light the night leaves, colour by colour (linear): RAID_LIGHT of it over all, the red least and the blue most. */
const LEFT = new Color().setRGB(0.6 * RAID_LIGHT, 0.95 * RAID_LIGHT, 2.1 * RAID_LIGHT);
/** And what it leaves inside the pool of moonlight: enough that wool is still white, a cold white. */
const POOL = new Color().setRGB(0.4, 0.52, 0.88);
/**
 * The pool over the fleece keeps more of the red: the victim's red hat is right under the wolf's jaws there, and in a
 * blue light it went a dark maroon that could be taken for something else. A hat must look like a hat.
 */
const POOL_FLEECE = new Color().setRGB(0.6, 0.64, 0.9);
const NIGHT_ORDER = 50;
const TUFTS = 44, TUFT = 0.06, TUFT_MS = 2300;
const TUFTS_BY_WOOL = [0, 28, TUFTS];
/** How quickly a tuft's first rush dies in the air (1/s), and how fast it then sinks (m/s). */
const DRAG = 3.4, SINK = 0.5;
/**
 * Each tuft's own way off the sheep (plan: "never random"): where on the back it is torn from, how hard and which way
 * it is thrown (the wolf's pull is added to this), how it sways as it sinks, a moment's delay, its own size and tone.
 * The tones are wool by moonlight: a tuft is drawn after the night, in its own colour.
 */
const PATHS = Array.from({ length: TUFTS }, (_, i) => {
  const a = i * 2.39996, ring = 0.35 + ((i * 5) % 7) * 0.09;
  return {
    ox: Math.cos(a) * ring * 0.5, oz: Math.sin(a) * ring * 0.5, vx: Math.cos(a) * (0.5 + (i % 4) * 0.35), vz: Math.sin(a) * (0.5 + (i % 4) * 0.35), vy: 1.4 + ((i * 3) % 5) * 0.55,
    pull: 0.9 + (i % 5) * 0.45, sway: 0.07 + (i % 3) * 0.04, beat: 1.6 + (i % 4) * 0.5, spin: 0.8 + (i % 5) * 0.5, late: (i % 9) * 22,
    size: 0.7 + ((i * 7) % 6) * 0.22, life: 0.75 + ((i * 11) % 7) * 0.04, tone: ['#DDE3F2', '#C6CEE2', '#AEB7D0', '#E9EDF7'][i % 4],
  };
});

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
    uniforms: { uNight: { value: 0 }, uLeft: { value: LEFT }, uPool: { value: POOL.clone() }, uSpot: { value: new Vector2(0.5, 0.5) }, uReach: { value: 0.6 }, uAspect: { value: 1.6 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // What is written is the share of each colour's light that is left, and the picture is multiplied by it: the warm
    // lamps lose most, the blue least, so the barn turns to moonlight. Inside the pool (uSpot, uReach: its middle and its
    // reach in the picture's own heights) far more is left. Past 1 (the fleece) the dark round the pool deepens a little.
    fragmentShader: `uniform float uNight; uniform vec3 uLeft; uniform vec3 uPool; uniform vec2 uSpot; uniform float uReach; uniform float uAspect; varying vec2 vUv;
      void main() {
        float d = length((vUv - uSpot) * vec2(uAspect, 1.0));
        float pool = 1.0 - smoothstep(uReach * 0.42, uReach, d);
        vec3 left = mix(uLeft * (1.0 - 1.6 * max(0.0, uNight - 1.0)), uPool, pool);
        gl_FragColor = vec4(mix(vec3(1.0), left, min(1.0, uNight)), 1.0);
      }`,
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

  const at = useMemo(() => new Vector3(), []), rim = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const s = st.current;
    const { game, now } = useStore.getState();
    const live = game?.phase === 'raid' ? game.raid ?? null : null;
    if (live) {
      if (s.raid?.startedAt !== live.startedAt) s.stealAt = null;
      s.raid = live; s.goneAt = null;
      if (live.phase === 'steal' && s.stealAt === null) s.stealAt = now;
    } else if (s.raid && s.goneAt === null) s.goneAt = now;
    const up = !!s.raid && now >= s.raid.startedAt;
    const env = { n, ringOf, stealAt: s.stealAt, goneAt: s.goneAt };

    // ---- the night: down as the raid begins, back as it ends, read off the game's clock (wolfAct.nightAt)
    s.dark = still ? 0 : nightAt(s.raid, now, env);

    // ---- the wolf
    const root = rig.current?.root;
    let f = wolfFrame(s.raid, now, env);
    if (still) f = up && s.goneAt === null ? { show: true, act: 'howl', x: DOOR.x, y: 0, z: DOOR.z, yaw: Math.PI, pose: { ...REST, headPitch: 0.2, jaw: 0.25, eyes: 1.2, rage: 0.4 }, bite: 0 } : { ...f, show: false };
    if (!f.show && s.goneAt !== null && now - s.goneAt >= NIGHT_OUT_MS) { s.raid = null; s.goneAt = null; s.stealAt = null; }
    if (root) {
      root.visible = f.show;
      if (f.show) {
        root.position.set(f.x, f.y, f.z);
        root.rotation.y = f.yaw;
        rig.current!.set(f.pose, s.dark);
      }
    }
    if (gaze && f.show) { const h = wolfHead(f); gaze[0] = h[0]; gaze[1] = h[1]; gaze[2] = h[2]; }

    // ---- the pool of moonlight: where the moment is, as a place in the picture and a reach in its heights
    night.uniforms.uNight.value = s.dark;
    if (nightMesh.current) nightMesh.current.visible = s.dark > 0.002;
    if (s.dark > 0.002) {
      const focus = raidFocus(s.raid, now, env, f);
      at.set(focus.x, focus.y, focus.z);
      rim.copy(camera.up).applyQuaternion(camera.quaternion).multiplyScalar(focus.r).add(at).project(camera);
      at.project(camera);
      (night.uniforms.uSpot.value as Vector2).set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
      night.uniforms.uReach.value = Math.max(0.2, Math.hypot(rim.x - at.x, rim.y - at.y) * 0.5);
      night.uniforms.uAspect.value = size.width / Math.max(1, size.height);
      (night.uniforms.uPool.value as Color).copy(POOL).lerp(POOL_FLEECE, focus.fleece);
    }
    moon.opacity = Math.min(1, s.dark) * 0.4;
    if (moonMesh.current) moonMesh.current.visible = s.dark > 0.002;

    // ---- the wool: torn off the victim's back at the bite, toward the wolf, then adrift
    const t = tufts.current;
    if (!t) return;
    const o = s.raid?.outcome;
    const biteAt = s.raid && o && o.victim !== null && o.wool > 0 && (s.raid.phase === 'steal' || s.raid.phase === 'done') ? stealStart(s.raid, s.stealAt) + BITE * STEAL_MS : null;
    const since = biteAt === null ? -1 : now - biteAt;
    const flying = !still && since >= 0 && since < TUFT_MS + 200;
    if (!flying && !s.shown) return;
    s.shown = flying;
    const from = flying ? seatPosition(ringOf(o!.victim!), n) : null, count = flying ? TUFTS_BY_WOOL[Math.min(2, o!.wool)] : 0;
    // The way the wolf pulls: from the sheep to where the wolf stood as its jaws shut (the act is pure, so that is known).
    let px = 0, pz = 0;
    if (flying && from) { const w = wolfFrame(s.raid, biteAt!, { ...env, goneAt: null }), d = Math.hypot(w.x - from.x, w.z - from.z) || 1; px = (w.x - from.x) / d; pz = (w.z - from.z) / d; }
    for (let i = 0; i < TUFTS; i++) {
      const p = PATHS[i], u = (since - p.late) / 1000, life = (TUFT_MS / 1000) * p.life, on = i < count && u > 0 && u < life;
      if (on && from) {
        // The rush dies in the air (drag), then the tuft sinks slowly, swaying, and shrinks away as it nears the floor.
        const run = (1 - Math.exp(-DRAG * u)) / DRAG, sway = Math.sin(u * p.beat * 2 + i) * p.sway * Math.min(1, u * 2);
        dummy.position.set(
          from.x + p.ox + (p.vx + px * p.pull) * run + pz * sway,
          Math.max(TUFT, 1.02 * SHEEP_SCALE + p.vy * run - SINK * Math.max(0, u - 0.3)),
          from.z + p.oz + (p.vz + pz * p.pull) * run - px * sway,
        );
        dummy.rotation.set(u * p.spin, u * p.spin * 0.7 + i, 0);
        dummy.scale.setScalar(p.size * Math.min(1, u / 0.07) * (1 - Math.max(0, (u - life + 0.5) / 0.5)));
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
