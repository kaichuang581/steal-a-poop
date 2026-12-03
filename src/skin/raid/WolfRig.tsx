import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, Color, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';
import type { Group, Mesh } from 'three';
import { direWolfModel } from '../voxel/direWolf';
import { voxelMaterial } from '../voxel/material';
import type { WolfPose } from './wolfAct';

/**
 * The raid's wolf as a jointed figure (voxel/direWolf.ts): the trunk pitches about the hips and carries the head and
 * the front legs with it (it rears to howl, bows to pounce), the head turns on the nape, the jaw opens on its hinge,
 * the tail lifts and swings, each leg swings at its shoulder or hip. Whoever draws it hands it a `WolfPose` every
 * frame through `set`; the rig holds no clock of its own. Everything here is drawn after the raid's night (the layer
 * of dark in RaidNight), so the wolf and its eyes keep their own light while the barn goes dark round them.
 */
export type { WolfPose } from './wolfAct';
export interface WolfHandle { set(pose: WolfPose): void; root: Group | null; head: Group | null }

/** Past the night's layer (RaidNight draws at 50) and its floor light, before the tufts. */
export const WOLF_ORDER = 60;
const AMBER = new Color('#FFB02E'), RED = new Color('#FF3B1F');
/** Its coat in full shadow: the night's own blue-black, so in the yard it is a shape with eyes. */
const LIT = new Color('#FFFFFF'), SHADOW = new Color('#141A2E');

let haloMap: CanvasTexture | null = null;
function halo(): CanvasTexture {
  if (haloMap) return haloMap;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  haloMap = new CanvasTexture(c);
  haloMap.colorSpace = SRGBColorSpace;
  return haloMap;
}

export const WolfRig = forwardRef<WolfHandle, { scale?: number; shadow?: boolean }>(function WolfRig({ scale = 1, shadow = true }, ref) {
  const m = useMemo(() => direWolfModel(), []);
  const fur = useMemo(() => voxelMaterial({ always: true, transparent: true }), []);
  const glow = useMemo(() => voxelMaterial({ emissive: '#FFB02E', emissiveIntensity: 3, transparent: true, always: true }), []);
  const halos = useMemo(() => [0, 1].map(() => new Sprite(new SpriteMaterial({ map: halo(), color: AMBER.clone(), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false }))), []);
  useEffect(() => () => { fur.dispose(); glow.dispose(); halos.forEach((h) => h.material.dispose()); }, [fur, glow, halos]);
  const root = useRef<Group>(null), lift = useRef<Group>(null), trunk = useRef<Group>(null), head = useRef<Group>(null), jaw = useRef<Group>(null), tail = useRef<Group>(null), wool = useRef<Mesh>(null);
  const legs = useRef<(Group | null)[]>([]);
  const tint = useMemo(() => new Color(), []);

  useImperativeHandle(ref, () => ({
    get root() { return root.current; },
    get head() { return head.current; },
    set(p: WolfPose) {
      if (!trunk.current || !head.current || !jaw.current || !tail.current || !lift.current) return;
      lift.current.position.y = -p.drop;
      trunk.current.rotation.x = p.pitch;
      head.current.rotation.set(p.headPitch, p.headYaw, p.headRoll, 'YXZ');
      jaw.current.rotation.x = p.jaw;
      tail.current.rotation.set(-p.tailLift, p.tailSwing, 0);
      // The front legs ride on the trunk: its pitch is taken back off them, so `legs` is each leg's angle to the ground.
      legs.current.forEach((l, i) => { if (l) l.rotation.x = p.legs[i] - (i < 2 ? p.pitch : 0); });
      if (wool.current) wool.current.visible = p.carry;
      fur.color.copy(LIT).lerp(SHADOW, p.shade);
      tint.copy(AMBER).lerp(RED, p.rage);
      glow.emissive.copy(tint);
      glow.emissiveIntensity = 3 * p.eyes;
      for (const h of halos) { h.material.color.copy(tint); h.material.opacity = Math.min(1, 0.7 * p.eyes); h.scale.setScalar(0.3 * (0.8 + 0.4 * p.eyes)); }
    },
  }), [fur, glow, halos, tint]);

  const hip = m.body.pivot;
  const from = (p: readonly number[], o: readonly number[]) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]] as const;
  return (
    <group ref={root} scale={scale}>
      <group ref={lift} position={[0, 0, -m.mid]}>
        <group ref={trunk} position={[hip[0], hip[1], hip[2]]}>
          <mesh geometry={m.body.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
          <group ref={head} position={from(m.head.pivot, hip)}>
            <mesh geometry={m.head.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
            <mesh geometry={m.eyes.geo} material={glow} renderOrder={WOLF_ORDER + 1} />
            {halos.map((h, i) => <primitive key={i} object={h} position={m.eyeAt[i]} renderOrder={WOLF_ORDER + 2} />)}
            <group ref={jaw} position={from(m.jaw.pivot, m.head.pivot)}>
              <mesh geometry={m.jaw.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
            </group>
            <mesh ref={wool} geometry={m.wool} material={fur} visible={false} renderOrder={WOLF_ORDER + 1} />
          </group>
          {[0, 1].map((i) => (
            <group key={i} ref={(el) => { legs.current[i] = el; }} position={from(m.legs[i].pivot, hip)}>
              <mesh geometry={m.legs[i].geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
            </group>
          ))}
        </group>
        <group ref={tail} position={[m.tail.pivot[0], m.tail.pivot[1], m.tail.pivot[2]]}>
          <mesh geometry={m.tail.geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
        </group>
        {[2, 3].map((i) => (
          <group key={i} ref={(el) => { legs.current[i] = el; }} position={[m.legs[i].pivot[0], m.legs[i].pivot[1], m.legs[i].pivot[2]]}>
            <mesh geometry={m.legs[i].geo} material={fur} castShadow={shadow} renderOrder={WOLF_ORDER} />
          </group>
        ))}
      </group>
    </group>
  );
});
