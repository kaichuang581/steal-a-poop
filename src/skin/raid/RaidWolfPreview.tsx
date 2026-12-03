import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace } from 'three';
import type { RaidState } from '../../engine/raid/types';
import { STEAL_MS } from '../../engine/raid/raidConfig';
import { SHEEP_SCALE } from '../scene/layout';
import { animalModel } from '../voxel/animals';
import { Sheep } from '../table/Sheep';
import { WolfRig } from './WolfRig';
import type { WolfHandle } from './WolfRig';
import { BITE, CHARGE, REAR, REST, WOLF_DRAW, wolfFrame } from './wolfAct';
import type { WolfPose } from './wolfAct';

/**
 * ?preview=raidwolf (development only): the raid's wolf alone, beside a sheep for its size, in each of its poses.
 * `&cam=front|side|back|top|q` (three quarters by default), `&pose=<name>` for one wolf close up, `&t=<ms>` to hold a
 * moving pose at one moment.
 */
const WARN = 2600, RACE = 10000;
const raid = (over: Partial<RaidState>): RaidState => ({
  rng: 1, round: 1, phase: 'race', startedAt: 0, phaseEndsAt: WARN + RACE, raceStartsAt: WARN, raceEndsAt: WARN + RACE, letter: 'b',
  sheep: [], entries: [], bots: [], lastFleecedBy: {}, winner: null, eligible: [], botChoiceAt: null, outcome: null, ...over,
} as RaidState);
const env = { n: 4, ringOf: (s: number) => s };
const steal = raid({ phase: 'steal', winner: 0, phaseEndsAt: WARN + RACE + 3000 + STEAL_MS, outcome: { winner: 0, victim: 1, wool: 1, why: 'fleeced', chosenBy: 'player' } });
const S = WARN + RACE + 3000;
const POSES: Record<string, (t: number) => WolfPose> = {
  stand: () => REST,
  arrive: (t) => wolfFrame(raid({ phase: 'warning' }), 300 + (t % 500), env).pose,
  howl: () => wolfFrame(raid({ phase: 'warning' }), WARN * 0.6, env).pose,
  leap: () => wolfFrame(raid({}), WARN + 300, env).pose,
  circle: (t) => wolfFrame(raid({}), WARN + 3000 + (t % 4000), env).pose,
  hot: (t) => wolfFrame(raid({}), WARN + 8200 + (t % 1500), env).pose,
  rear: () => wolfFrame(steal, S + STEAL_MS * (REAR - 0.005), env).pose,
  strike: () => wolfFrame(steal, S + STEAL_MS * (BITE - 0.01), env).pose,
  shake: (t) => wolfFrame(steal, S + STEAL_MS * (BITE + 0.02 + ((t % 600) / 600) * 0.1), env).pose,
  charge: (t) => wolfFrame(steal, S + STEAL_MS * CHARGE * ((t % 800) / 800), env).pose,
};
const q = new URLSearchParams(location.search);
const ONE = q.get('pose'), CAM = q.get('cam') ?? 'q', HOLD = q.get('t');

function Wolf({ pose, x }: { pose: string; x: number }) {
  const rig = useRef<WolfHandle>(null);
  useFrame(({ clock }) => rig.current?.set(POSES[pose](HOLD !== null ? Number(HOLD) : clock.elapsedTime * 1000)));
  return <group position={[x, 0, 0]}><WolfRig ref={rig} scale={WOLF_DRAW} /></group>;
}

export default function RaidWolfPreview() {
  const names = ONE ? [ONE] : ['stand', 'howl', 'circle', 'rear', 'strike', 'shake'];
  const gap = 3.6, w = (names.length - 1) * gap;
  const r = ONE ? 6.2 : 9 + names.length * 1.5;
  const cam: Record<string, [number, number, number]> = { front: [0, 1.4, r], side: [r, 1.4, 0.4], back: [0, 1.6, -r], top: [0.01, r, 0.3], q: [r * 0.62, r * 0.36, r * 0.72], low: [r * 0.3, 0.5, r * 0.8], game: [0, 6.2, 16] };
  const sheep = animalModel('sheep');
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#141B33' }}>
      <Canvas shadows={{ type: PCFShadowMap }} dpr={1} gl={{ outputColorSpace: SRGBColorSpace, toneMapping: ACESFilmicToneMapping }}
        camera={{ fov: ONE ? 30 : 26, position: cam[CAM] ?? cam.q }} onCreated={({ camera }) => camera.lookAt(0, 0.9, 0.4)}>
        <hemisphereLight args={['#AEBEDA', '#655F5C', 0.62]} />
        <directionalLight position={[4, 8, 6]} intensity={1.15} color="#C8D8F0" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
        <directionalLight position={[-3, 3.4, 2]} intensity={0.55} color="#FFB464" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshLambertMaterial color="#B9A27C" /></mesh>
        {names.map((p, i) => <Wolf key={p} pose={p} x={i * gap - w / 2} />)}
        <group position={[-w / 2 - 2.4, 0, 0.6]} scale={SHEEP_SCALE * sheep.drawScale}><Sheep level={2} state="idle" /></group>
      </Canvas>
    </div>
  );
}
