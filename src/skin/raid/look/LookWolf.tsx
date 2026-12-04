import { forwardRef, useImperativeHandle, useMemo } from 'react';
import { AdditiveBlending, DataTexture, Group, Matrix4, Mesh, MeshBasicMaterial, RGBAFormat, Sprite, SpriteMaterial } from 'three';
import { CELL_M } from './cell';
import { voxelMaterial } from '../../voxel/material';
import { ORDER, PARENT, hiddenParts, solve } from './rig';
import type { Pose } from './rig';
import { GLOWS } from './wolf.gen';
import { partCells, wolfMeshes } from './wolfModel';

/**
 * The new raid wolf (docs/raid/look/02), drawn: one group per bone, nested as the bones are, each carrying the matrix
 * the rig gives it (`rig.ts`), and every part's mesh hung on its bone in the wolf's rest space. The pose is set from
 * outside every frame through the handle, with no React render. Drawn in the sheep's own cell as the table draws it:
 * one cell is CHAR x SHEEP_DRAW x SHEEP_SCALE metres (0.0765), so the wolf is never scaled against the sheep.
 */
export { CELL_M };

export interface LookWolfHandle {
  /** The whole wolf: place it, turn it and fade it here (the root bone is posed inside it). */
  group: Group;
  /** Poses the wolf. `opacity` fades the body; `eyesOnly` draws its two eyes alone (in the dark). */
  set: (pose: Pose, opts?: { opacity?: number; eyesOnly?: boolean; eyeFade?: number }) => void;
}

/** A soft round spot of light, white at its middle, made once (nothing random). */
let spotTex: DataTexture | null = null;
function spot(): DataTexture {
  if (spotTex) return spotTex;
  const n = 32, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2), a = Math.max(0, 1 - d) ** 2;
    data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  spotTex = new DataTexture(data, n, n, RGBAFormat);
  spotTex.needsUpdate = true;
  return spotTex;
}

/** The eyes' middles, in cells, from the eye parts' own cells: the right eye (+z) and the left. */
function eyeMiddles(): [number, number, number][] {
  const pts: Record<string, number[][]> = { r: [], l: [] };
  for (const part of ['eyesTop', 'eyesBottom']) for (const key of partCells(part).keys()) {
    const [x, y, z] = key.split(',').map(Number);
    pts[z >= 0 ? 'r' : 'l'].push([x + 0.5, y + 0.5, z + 0.5]);
  }
  return Object.values(pts).filter((p) => p.length).map((p) => [0, 1, 2].map((i) => p.reduce((s, q) => s + q[i], 0) / p.length) as [number, number, number]);
}

const m4 = new Matrix4();
export const LookWolf = forwardRef<LookWolfHandle, { castShadow?: boolean }>(function LookWolf({ castShadow = true }, ref) {
  const built = useMemo(() => {
    const top = new Group();
    const inner = new Group();
    inner.scale.setScalar(CELL_M);
    top.add(inner);
    const bones: Record<string, Group> = {};
    for (const name of ORDER) {
      const g = new Group();
      g.matrixAutoUpdate = false;
      bones[name] = g;
      (PARENT[name] ? bones[PARENT[name]!] : inner).add(g);
    }
    const lit = voxelMaterial();
    // In the raid's night the barn's light is blue and low, and the coat went a dark navy (its lightness 0.3). The plan's
    // targets are a grey of lightness 0.40 to 0.52, never blue (docs/raid/look/04, section 6): the coat takes a gain,
    // a little warmer than it is cool, to undo the moonlight's blue. Its shading is kept.
    lit.color.setRGB(1.42, 1.32, 1.18);
    // Drawn in the see-through queue (at full strength) so its render order puts it after the raid's night layer, which
    // would otherwise darken it like the barn: the wolf keeps its own light (docs/raid/look/04, section 6).
    lit.transparent = true;
    const glowColour = GLOWS.wolfEye.colour;
    const glow = new MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, transparent: true });
    const parts: Record<string, Mesh[]> = {};
    for (const p of wolfMeshes()) {
      const list: Mesh[] = [];
      if (p.lit) { const m = new Mesh(p.lit, lit); m.castShadow = castShadow; m.receiveShadow = true; list.push(m); }
      if (p.glow) { const m = new Mesh(p.glow, glow); m.renderOrder = 61; list.push(m); }
      for (const m of list) bones[p.bone].add(m);
      parts[p.name] = list;
    }
    // One soft round sprite per eye, the eye's own colour, 0.10 m in radius at strength 0.35; no bloom.
    const halo = new SpriteMaterial({ map: spot(), color: glowColour, transparent: true, opacity: GLOWS.wolfEye.strength, blending: AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const halos = eyeMiddles().map(([x, y, z]) => {
      const s = new Sprite(halo);
      s.position.set(x, y, z);
      s.scale.setScalar((GLOWS.wolfEye.radius_m * 2) / CELL_M);
      s.renderOrder = 62;
      bones.head.add(s);
      return s;
    });
    return { top, bones, parts, lit, glow, halo, halos };
  }, [castShadow]);

  useImperativeHandle(ref, () => ({
    group: built.top,
    set(pose, opts = {}) {
      const { local } = solve(pose);
      for (const name of ORDER) {
        const L = local[name];
        const g = built.bones[name];
        if (L) m4.set(L[0], L[1], L[2], L[3], L[4], L[5], L[6], L[7], L[8], L[9], L[10], L[11], L[12], L[13], L[14], L[15]);
        else m4.identity();
        g.matrix.copy(m4);
        g.matrixWorldNeedsUpdate = true;
      }
      const hide = hiddenParts(pose);
      const fade = opts.opacity ?? 1, eyesOnly = !!opts.eyesOnly;
      for (const [name, meshes] of Object.entries(built.parts)) {
        const eye = name === 'eyesTop' || name === 'eyesBottom';
        for (const m of meshes) m.visible = !hide.has(name) && (eye || (!eyesOnly && fade > 0.01));
      }
      built.lit.opacity = fade;
      const eyeFade = opts.eyeFade ?? 1;
      built.glow.opacity = eyeFade;
      const open = !hide.has('eyesBottom') || !hide.has('eyesTop');
      built.halo.opacity = GLOWS.wolfEye.strength * eyeFade * (open ? 1 : 0);
    },
  }), [built]);

  return <primitive object={built.top} />;
});
