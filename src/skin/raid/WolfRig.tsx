import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, Color, NearestFilter, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';
import type { Group, Mesh } from 'three';
import { direWolfModel } from '../voxel/direWolf';
import { voxelMaterial } from '../voxel/material';
import { TAIL_HANG } from './wolfAct';
import type { WolfPose } from './wolfAct';

/**
 * The raid's wolf as a jointed figure (voxel/direWolf.ts, raid/wolfBones.ts). The whole figure banks about the ground
 * (`roll`) and sinks on its legs (`drop`); the trunk pitches about the hips and carries the head, the tail and the
 * front legs; the head turns on the nape and the jaw opens on its hinge; each leg turns at its shoulder or hip and
 * folds at its elbow or hock; the tail hangs from the croup in two parts, the end trailing the root.
 *
 * Whoever draws it hands it a `WolfPose` every frame through `set`; the rig holds no clock and solves nothing (the
 * paws are placed in wolfAct.ts). Everything here is drawn after the raid's night (RaidWolf.tsx), so the wolf keeps
 * its own light while the barn goes dark round it. Its eyes are cells that glow, as the barn's lanterns do, each with
 * a small star of light drawn square to the picture's pixels: no soft halo (it hid the whole face).
 */
export type { WolfPose } from './wolfAct';
export interface WolfHandle {
  /** `night`: how far the barn has gone to night, 0 to 1: its coat takes the moon's colour with it. */
  set(pose: WolfPose, night?: number): void;
  root: Group | null; head: Group | null;
}

/** Past the night's layer (RaidWolf draws it at 50) and its floor light, before the tufts. */
export const WOLF_ORDER = 60;
const AMBER = new Color('#FFB02E'), RED = new Color('#FF3B1F');
/** Its coat in full shadow: the night's own blue-black, so in the yard it is a shape with eyes. */
const LIT = new Color('#FFFFFF'), SHADOW = new Color('#141A2E');
/**
 * Its coat under the raid's moon, as a gain on its own colours (linear, and over 1): the barn's lamps are few and warm,
 * and by them alone a grey wolf seen from its far side is a navy blot. The gain is the moon's: the blue most.
 */
const MOON = new Color().setRGB(1.4, 1.52, 1.82);
/** A lower leg is drawn a hair narrower than the upper it folds into, so their side faces never lie in one plane. */
const INSET = 0.96;

let starMap: CanvasTexture | null = null;
/** The eye's glint: a four-pointed star on a 9 x 9 grid, shown with square pixels. */
function star(): CanvasTexture {
  if (starMap) return starMap;
  const c = document.createElement('canvas');
  c.width = c.height = 9;
  const x = c.getContext('2d')!;
  const dot = (u: number, v: number, a: number) => { x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(u, v, 1, 1); };
  for (let i = 0; i < 9; i++) { const a = [0.12, 0.25, 0.45, 0.8, 1, 0.8, 0.45, 0.25, 0.12][i]; dot(i, 4, a); dot(4, i, a); }
  for (const [u, v] of [[3, 3], [5, 3], [3, 5], [5, 5]] as const) dot(u, v, 0.4);
  starMap = new CanvasTexture(c);
  starMap.magFilter = starMap.minFilter = NearestFilter;
  starMap.generateMipmaps = false;
  starMap.colorSpace = SRGBColorSpace;
  return starMap;
}

export const WolfRig = forwardRef<WolfHandle, { scale?: number; shadow?: boolean }>(function WolfRig({ scale = 1, shadow = true }, ref) {
  const m = useMemo(() => direWolfModel(), []);
  const fur = useMemo(() => voxelMaterial({ always: true, transparent: true }), []);
  const glow = useMemo(() => voxelMaterial({ emissive: '#FFB02E', emissiveIntensity: 3, transparent: true, always: true }), []);
  const glints = useMemo(() => [0, 1].map(() => new Sprite(new SpriteMaterial({ map: star(), color: AMBER.clone(), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false }))), []);
  useEffect(() => () => { fur.dispose(); glow.dispose(); glints.forEach((h) => h.material.dispose()); }, [fur, glow, glints]);
  const root = useRef<Group>(null), lean = useRef<Group>(null), lift = useRef<Group>(null), trunk = useRef<Group>(null), head = useRef<Group>(null), jaw = useRef<Group>(null);
  const tail = useRef<Group>(null), tailEnd = useRef<Group>(null), wool = useRef<Mesh>(null);
  const upper = useRef<(Group | null)[]>([]), lower = useRef<(Group | null)[]>([]);
  const tint = useMemo(() => new Color(), []);

  useImperativeHandle(ref, () => ({
    get root() { return root.current; },
    get head() { return head.current; },
    set(p: WolfPose, night = 0) {
      if (!trunk.current || !head.current || !jaw.current || !tail.current || !tailEnd.current || !lift.current || !lean.current) return;
      lean.current.rotation.z = p.roll;
      lift.current.position.y = -p.drop;
      trunk.current.rotation.x = p.pitch;
      head.current.rotation.set(p.headPitch, p.headYaw, p.headRoll, 'YXZ');
      jaw.current.rotation.x = p.jaw;
      // The tail and the front legs ride on the trunk: its pitch is taken back off them, so their angles are to the ground.
      tail.current.rotation.set(p.tailLift - TAIL_HANG - p.pitch, p.tailSwing, 0, 'YXZ');
      tailEnd.current.rotation.set(-p.tailCurl, p.tailWhip, 0, 'YXZ');
      for (let i = 0; i < 4; i++) {
        const u = upper.current[i], l = lower.current[i];
        if (u) u.rotation.x = p.legs[i] - (i < 2 ? p.pitch : 0);
        if (l) l.rotation.x = p.knees[i];
      }
      if (wool.current) wool.current.visible = p.carry;
      fur.color.copy(LIT).lerp(MOON, Math.min(1, night)).lerp(SHADOW, p.shade);
      tint.copy(AMBER).lerp(RED, p.rage);
      glow.emissive.copy(tint);
      glow.emissiveIntensity = 1.6 * p.eyes;
      for (const g of glints) { g.material.color.copy(tint); g.material.opacity = Math.min(1, 0.5 * p.eyes); g.scale.setScalar(0.07 + 0.04 * p.eyes + 0.04 * p.rage); }
    },
  }), [fur, glow, glints, tint]);

  const hip = m.body.pivot;
  const from = (p: readonly number[], o: readonly number[]) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]] as const;
  const leg = (i: number, parent: readonly number[]) => (
    <group key={i} ref={(el) => { upper.current[i] = el; }} position={from(m.legs[i].upper.pivot, parent)}>
      <mesh geometry={m.legs[i].upper.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
      <group ref={(el) => { lower.current[i] = el; }} position={from(m.legs[i].lower.pivot, m.legs[i].upper.pivot)} scale={[INSET, 1, INSET]}>
        <mesh geometry={m.legs[i].lower.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
      </group>
    </group>
  );
  return (
    <group ref={root} scale={scale}>
      <group ref={lean}>
        <group ref={lift} position={[0, 0, -m.mid]}>
          <group ref={trunk} position={[hip[0], hip[1], hip[2]]}>
            <mesh geometry={m.body.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
            <group ref={head} position={from(m.head.pivot, hip)}>
              <mesh geometry={m.head.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
              <mesh geometry={m.eyes.geo} material={glow} renderOrder={WOLF_ORDER + 1} />
              {glints.map((g, i) => <primitive key={i} object={g} position={m.eyeAt[i]} renderOrder={WOLF_ORDER + 2} />)}
              <group ref={jaw} position={from(m.jaw.pivot, m.head.pivot)}>
                <mesh geometry={m.jaw.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
              </group>
              <mesh ref={wool} geometry={m.wool} material={fur} visible={false} renderOrder={WOLF_ORDER + 1} />
            </group>
            <group ref={tail} position={from(m.tail.pivot, hip)}>
              <mesh geometry={m.tail.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
              <group ref={tailEnd} position={from(m.tailEnd.pivot, m.tail.pivot)} scale={[INSET, INSET, 1]}>
                <mesh geometry={m.tailEnd.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
              </group>
            </group>
            {[0, 1].map((i) => leg(i, hip))}
          </group>
          {[2, 3].map((i) => leg(i, [0, 0, 0]))}
        </group>
      </group>
    </group>
  );
});
