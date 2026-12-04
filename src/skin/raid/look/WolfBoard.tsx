import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { NeutralToneMapping, PCFShadowMap, SRGBColorSpace } from 'three';
import { CELL_M, LookWolf } from './LookWolf';
import type { LookWolfHandle } from './LookWolf';
import type { Pose } from './rig';
import { addAngle, blink, breathe, earFlicks, pose, walkPose, walkSpeed } from './motion';
import type { WalkName } from './motion';
import { clipPose } from './clips';

/**
 * ?preview=wolf (development only): the new raid wolf (docs/raid/look/02 and 03) on boards laid out as the pack's
 * pictures are, to set beside them. `&board=turn` (the turnaround), `head` (the head close up), `poses` (the 13 poses
 * side on, or three quarters with `&view=q`), `walks` (the three walks, moving), `clips` (each clip, looping). `&t=<ms>` holds a
 * moving board at one instant.
 */
const q = new URLSearchParams(location.search);
const BOARD = q.get('board') ?? 'turn';
const HOLD = q.get('t') === null ? null : Number(q.get('t'));
const STUDIO = '#ECEBE6', FLOOR = '#D6CBB4';

/** Where the camera stands round the wolf: azimuth from its right side (+z) toward its nose (+x), and elevation, degrees. */
interface View { az: number; el: number; dist?: number; look?: [number, number, number]; fov?: number }
interface Tile { label: string; view: View; pose: (ms: number) => Pose; travel?: number }

/** The rest pose: every bone as the model is built (the pack's turnaround and head pictures). */
const rest = (): Pose => ({});
const withJaw = (name: string, jaw: number) => () => { const P: Pose = name === 'rest' ? {} : pose(name); addAngle(P, 'jaw', 'pitch', -jaw); return P; };
const living = (name: string) => (ms: number) => { const P = pose(name); breathe(P, ms); blink(P, ms); earFlicks(P, ms); return P; };

const MID: [number, number, number] = [-1, 14, 0];
const HEAD: [number, number, number] = [30, 23, 0];
const SIDE: View = { az: 0, el: 6 }, FRONT: View = { az: 90, el: 4 }, BACK: View = { az: -90, el: 8 };
const TOP: View = { az: 0, el: 89 }, Q: View = { az: 38, el: 18 }, HIGH_BEHIND: View = { az: -130, el: 40 };
const headView = (v: View): View => ({ ...v, dist: 4, look: HEAD, fov: 14 });

const BOARDS: Record<string, { cols: number; tiles: Tile[] }> = {
  turn: { cols: 3, tiles: [
    { label: 'Side', view: SIDE, pose: rest },
    { label: 'Front', view: FRONT, pose: rest },
    { label: 'Back', view: BACK, pose: rest },
    { label: 'From above', view: TOP, pose: rest },
    { label: 'Three quarters front', view: Q, pose: rest },
    { label: 'From high behind', view: HIGH_BEHIND, pose: rest },
  ] },
  head: { cols: 4, tiles: [
    { label: 'Eyes open', view: headView({ az: 50, el: 8 }), pose: rest },
    { label: 'Squint', view: headView({ az: 50, el: 8 }), pose: () => ({ ...rest(), eyes: 'squint' }) },
    { label: 'Eyes closed', view: headView({ az: 50, el: 8 }), pose: () => ({ ...rest(), eyes: 'closed' }) },
    { label: 'Jaw open 44 degrees', view: headView({ az: 50, el: 8 }), pose: withJaw('rest', 44) },
    { label: 'Front', view: headView({ az: 90, el: 4 }), pose: rest },
    { label: 'Side, jaw open 20 degrees', view: headView({ az: 0, el: 4 }), pose: withJaw('rest', 20) },
    { label: 'From high in front', view: headView({ az: 70, el: 48 }), pose: rest },
    { label: 'Ears back 38 degrees', view: headView({ az: 50, el: 8 }), pose: () => { const P = rest(); addAngle(P, 'earR', 'pitch', 38); addAngle(P, 'earL', 'pitch', 38); return P; } },
  ] },
  // One view a page (a browser keeps about 16 drawing contexts): `&view=q` for three quarters.
  poses: { cols: 5, tiles: ['stand', 'stalk', 'howl', 'sit', 'windup', 'leap', 'rearback', 'bite', 'tug', 'proud', 'carry', 'slink', 'look_left']
    .map((name) => q.get('view') === 'q'
      ? { label: `${name}, three quarters`, view: Q, pose: living(name) }
      : { label: `${name}, side`, view: SIDE, pose: living(name) }) },
  walks: { cols: 3, tiles: (['prowl', 'trot', 'slink'] as WalkName[]).flatMap((name) => {
    const g = walkSpeed(name);
    const period = { prowl: 900, trot: 460, slink: 500 }[name];
    return [
      { label: `${name}, side`, view: SIDE, pose: (ms: number) => walkPose(name, (ms % period) / period), travel: g },
      { label: `${name}, three quarters`, view: Q, pose: (ms: number) => walkPose(name, (ms % period) / period), travel: g },
    ];
  }) },
  clips: { cols: 3, tiles: ['arrive', 'halt', 'wait', 'fleece', 'hungry', 'leave_with_wool'].map((name) => ({
    label: name, view: Q, pose: (ms: number) => clipPose(name, ms),
  })) },
};

function Cam({ view }: { view: View }) {
  const { camera } = useThree();
  useEffect(() => {
    const look = (view.look ?? MID).map((v) => v * CELL_M) as [number, number, number];
    const d = view.dist ?? 11, az = (view.az * Math.PI) / 180, el = (view.el * Math.PI) / 180;
    camera.position.set(look[0] + d * Math.cos(el) * Math.sin(az), look[1] + d * Math.sin(el), look[2] + d * Math.cos(el) * Math.cos(az));
    camera.up.set(0, 1, 0);
    if (view.el > 80) camera.up.set(0, 0, -1);
    camera.lookAt(...look);
    (camera as unknown as { fov: number }).fov = view.fov ?? 15;
    camera.updateProjectionMatrix();
  }, [camera, view]);
  return null;
}

function Posed({ tile }: { tile: Tile }) {
  const ref = useRef<LookWolfHandle>(null);
  useFrame(({ clock }) => {
    const ms = HOLD ?? clock.elapsedTime * 1000;
    ref.current?.set(tile.pose(ms));
  });
  return <LookWolf ref={ref} />;
}

function Floor({ travel }: { travel?: number }) {
  // A walking wolf stays in place; its floor slides back under it at the walk's own speed, with a mark every 10 cells,
  // so a planted paw that slides shows against the marks.
  const ref = useRef<import('three').Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !travel) return;
    const ms = HOLD ?? clock.elapsedTime * 1000;
    ref.current.position.x = -(((travel * ms) / 1000) % 10) * CELL_M;
  });
  return (
    <group ref={ref}>
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[0, 0, 0]}>
        <planeGeometry args={[30, 30]} />
        <meshLambertMaterial color={FLOOR} />
      </mesh>
      {travel ? Array.from({ length: 21 }, (_, i) => (
        <mesh key={i} position={[(i - 10) * 10 * CELL_M, 0.002, 1.2]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.03, 0.6]} />
          <meshBasicMaterial color="#9C8F78" />
        </mesh>
      )) : null}
    </group>
  );
}

function TileView({ tile }: { tile: Tile }) {
  return (
    <div style={{ position: 'relative', aspectRatio: '1.6', background: STUDIO }}>
      <Canvas
        shadows={{ type: PCFShadowMap }}
        dpr={1}
        camera={{ fov: 30, near: 0.05, far: 60 }}
        gl={{ antialias: true, toneMapping: NeutralToneMapping, outputColorSpace: SRGBColorSpace }}
        style={{ position: 'absolute', inset: 0 }}
      >
        <color attach="background" args={[STUDIO]} />
        <Cam view={tile.view} />
        <hemisphereLight args={['#FFFFFF', '#B8A98E', 1.1]} />
        <directionalLight position={[3, 6, 4]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} />
        <Floor travel={tile.travel} />
        <Posed tile={tile} />
      </Canvas>
      <div style={{ position: 'absolute', left: 8, top: 6, font: '700 12px system-ui', color: '#2A2420' }}>{tile.label}</div>
    </div>
  );
}

export default function WolfBoard() {
  const board = BOARDS[BOARD] ?? BOARDS.turn;
  return (
    <div data-wolf-board={BOARD} style={{ display: 'grid', gridTemplateColumns: `repeat(${board.cols}, 1fr)`, gap: 4, background: '#FFF', minHeight: '100vh' }}>
      {board.tiles.map((t) => <TileView key={t.label} tile={t} />)}
    </div>
  );
}
