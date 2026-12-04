import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace } from 'three';
import type { Group } from 'three';
import type { RaidState } from '../../engine/raid/types';
import { STEAL_MS } from '../../engine/raid/raidConfig';
import { SHEEP_SCALE } from '../scene/layout';
import { animalModel } from '../voxel/animals';
import { Sheep } from '../table/Sheep';
import { WolfRig } from './WolfRig';
import type { WolfHandle } from './WolfRig';
import { ARRIVE, BITE, CHARGE, EYES, HOWL_AT, HOWL_END, LEAP_MS, REAR, REST, SHAKE, WOLF_DRAW, wolfFrame } from './wolfAct';

/**
 * ?preview=raidwolf (development only): the raid's wolf alone, in the moments of its act, each read from the act
 * itself (wolfAct.ts). `&cam=front|side|back|top|q|low` (three quarters by default), `&pose=<name>` for one moment
 * close up, `&t=<ms>` to hold a moving one at one instant, `&set=walk|leap|fleece|all` for a row of moments.
 */
const WARN = 2600, RACE = 10000, S = WARN + RACE + 3000;
const raid = (over: Partial<RaidState>): RaidState => ({
  rng: 1, round: 1, phase: 'race', startedAt: 0, phaseEndsAt: WARN + RACE, raceStartsAt: WARN, raceEndsAt: WARN + RACE, letter: 'b',
  sheep: [], entries: [], bots: [], lastFleecedBy: {}, winner: null, eligible: [], botChoiceAt: null, outcome: null, ...over,
} as RaidState);
const env = { n: 4, ringOf: (s: number) => s };
const warning = raid({ phase: 'warning' }), racing = raid({});
const steal = raid({ phase: 'steal', winner: 0, phaseEndsAt: S + STEAL_MS, outcome: { winner: 0, victim: 1, wool: 1, why: 'fleeced', chosenBy: 'player' } });
const hungry = raid({ phase: 'result', winner: null, phaseEndsAt: WARN + RACE + 1000 });
/** A moment: the raid, when (ms; a function of the page's clock for one that moves), and whether a sheep stands where the bitten one would. */
const MOMENTS: Record<string, [RaidState, (t: number) => number, boolean?]> = {
  lurk: [warning, () => WARN * EYES * 0.9],
  arrive: [warning, (t) => WARN * (EYES + (ARRIVE - EYES) * ((t % 900) / 900))],
  planted: [warning, () => WARN * ARRIVE],
  howl: [warning, () => WARN * (HOWL_AT + 0.12)],
  gather: [warning, () => WARN * (HOWL_END + 0.13)],
  leap1: [racing, () => WARN + LEAP_MS * 0.14],
  leap2: [racing, () => WARN + LEAP_MS * 0.35],
  leap3: [racing, () => WARN + LEAP_MS * 0.6],
  leap4: [racing, () => WARN + LEAP_MS * 0.9],
  walk: [racing, (t) => WARN + 1500 + (t % 3000)],
  trot: [racing, (t) => WARN + 8200 + (t % 1500)],
  snap: [hungry, (t) => WARN + RACE + 200 + (t % 800)],
  charge: [steal, (t) => S + STEAL_MS * CHARGE * ((t % 800) / 800)],
  crouch: [steal, () => S + STEAL_MS * CHARGE * 0.99, true],
  spring: [steal, () => S + STEAL_MS * (CHARGE + (REAR - CHARGE) * 0.5), true],
  over: [steal, () => S + STEAL_MS * REAR, true],
  bite: [steal, () => S + STEAL_MS * BITE * 0.999, true],
  tug: [steal, (t) => S + STEAL_MS * (BITE + (SHAKE - BITE) * (0.1 + 0.5 * ((t % 600) / 600))), true],
  proud: [steal, () => S + STEAL_MS * (SHAKE + 0.03)],
  away: [steal, (t) => S + STEAL_MS * SHAKE + 150 + (t % 500)],
};
const SETS: Record<string, string[]> = {
  key: ['planted', 'howl', 'walk', 'trot', 'over', 'tug'],
  warn: ['lurk', 'arrive', 'planted', 'howl', 'gather'],
  leap: ['gather', 'leap1', 'leap2', 'leap3', 'leap4'],
  walk: ['walk', 'trot', 'charge', 'away', 'snap'],
  fleece: ['crouch', 'spring', 'over', 'bite', 'tug', 'proud'],
};
const q = new URLSearchParams(location.search);
const ONE = q.get('pose'), CAM = q.get('cam') ?? 'q', HOLD = q.get('t'), SET = q.get('set') ?? 'key';

function Wolf({ moment, x }: { moment: string; x: number }) {
  const rig = useRef<WolfHandle>(null), lift = useRef<Group>(null);
  const [state, at, withSheep] = MOMENTS[moment] ?? MOMENTS.planted;
  const sheep = animalModel('sheep');
  useFrame(({ clock }) => {
    const f = wolfFrame(state, at(HOLD !== null ? Number(HOLD) : clock.elapsedTime * 1000), env);
    rig.current?.set(moment === 'rest' ? REST : f.pose);
    if (lift.current) lift.current.position.y = f.y;
  });
  return (
    <group position={CAM === 'side' ? [0, 0, -x] : [x, 0, 0]}>
      <group ref={lift}><WolfRig ref={rig} scale={WOLF_DRAW} /></group>
      {/* Where the bitten sheep stands: its flank to the wolf. */}
      {withSheep && <group position={[0.25, 0, 1.43]} rotation={[0, Math.PI / 2, 0]} scale={SHEEP_SCALE * sheep.drawScale}><Sheep level={2} state="idle" /></group>}
    </group>
  );
}

export default function RaidWolfPreview() {
  const names = ONE ? [ONE] : SETS[SET] ?? SETS.key;
  const gap = 4.2, w = (names.length - 1) * gap;
  const r = ONE ? 6.4 : 8 + names.length * 2.1;
  const cam: Record<string, [number, number, number]> = { front: [0, 1.3, r], side: [r, 1.3, 0.5], back: [0, 1.6, -r], top: [0.01, r, 0.3], q: [r * 0.62, r * 0.36, r * 0.72], low: [r * 0.3, 0.5, r * 0.8], rear: [r * 0.8, r * 0.34, -r * 0.5], hi: [r * 0.55, r * 0.8, r * 0.25] };
  const sheep = animalModel('sheep');
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#141B33' }}>
      <Canvas shadows={{ type: PCFShadowMap }} dpr={1} gl={{ outputColorSpace: SRGBColorSpace, toneMapping: ACESFilmicToneMapping }}
        camera={{ fov: ONE ? 30 : 24, position: cam[CAM] ?? cam.q }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0.5)}>
        <hemisphereLight args={['#AEBEDA', '#655F5C', 0.62]} />
        <directionalLight position={[4, 8, 6]} intensity={1.15} color="#C8D8F0" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
        <directionalLight position={[-3, 3.4, 2]} intensity={0.55} color="#FFB464" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshLambertMaterial color="#B9A27C" /></mesh>
        {names.map((p, i) => <Wolf key={p} moment={p} x={i * gap - w / 2} />)}
        {ONE === 'rest' && <group position={[-2.6, 0, 0.6]} scale={SHEEP_SCALE * sheep.drawScale}><Sheep level={2} state="idle" /></group>}
      </Canvas>
    </div>
  );
}
