import {
  Color3,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';

export const CLUB_BPM = 124;

export interface ClubBeat {
  bpm: number;
  /** Continuous beat count. */
  phase: number;
  /** 1 on the downbeat, falling to 0. */
  kick: number;
  bar: number;
  update(dt: number): void;
}

export function createClubBeat(): ClubBeat {
  const beat: ClubBeat = {
    bpm: CLUB_BPM,
    phase: 0,
    kick: 0,
    bar: 0,
    update(dt: number) {
      beat.phase += (beat.bpm / 60) * dt;
      const frac = beat.phase % 1;
      beat.kick = Math.pow(Math.max(0, 1 - frac * 3.2), 1.6);
      beat.bar = Math.floor(beat.phase / 4);
    },
  };
  return beat;
}

let shared: ClubBeat | null = null;

export function getClubBeat(): ClubBeat {
  if (!shared) shared = createClubBeat();
  return shared;
}

export interface LightingRig {
  root: TransformNode;
  update(dt: number, now: number, boost: number): void;
}

function coneMat(scene: Scene, name: string, color: Color3): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.Black();
  m.emissiveColor = color;
  m.specularColor = Color3.Black();
  m.alpha = 0.22;
  m.transparencyMode = Material.MATERIAL_ALPHABLEND;
  m.backFaceCulling = false;
  m.disableLighting = true;
  return m;
}

/**
 * Truss, moving heads, and fake volumetric cones.
 * Cones are emissive meshes — no extra real-time spot lights.
 */
export function buildLightingRig(scene: Scene, parent: TransformNode): LightingRig {
  const root = new TransformNode('lightingRig', scene);
  root.parent = parent;
  root.position = new Vector3(0, 5.15, -5.2);

  const metal = new StandardMaterial('trussMetal', scene);
  metal.diffuseColor = new Color3(0.18, 0.18, 0.22);
  metal.emissiveColor = new Color3(0.16, 0.18, 0.24);
  metal.specularColor = new Color3(0.4, 0.4, 0.45);

  const span = MeshBuilder.CreateBox('trussSpan', { width: 11.5, height: 0.16, depth: 0.16 }, scene);
  span.parent = root;
  span.material = metal;
  const front = span.clone('trussFront', root);
  front.position.z = 1.15;
  const left = MeshBuilder.CreateBox('trussLeft', { width: 0.16, height: 0.16, depth: 1.3 }, scene);
  left.parent = root;
  left.position = new Vector3(-5.6, 0, 0.55);
  left.material = metal;
  const right = left.clone('trussRight', root);
  right.position.x = 5.6;

  for (const x of [-5.6, 5.6]) {
    const leg = MeshBuilder.CreateBox(`trussLeg${x}`, { width: 0.14, height: 5.1, depth: 0.14 }, scene);
    leg.parent = root;
    leg.position = new Vector3(x, -2.5, 0);
    leg.material = metal;
    const leg2 = leg.clone(`trussLegB${x}`, root);
    leg2.position.z = 1.15;
  }

  const heads: Mesh[] = [];
  const cones: Mesh[] = [];
  const colors = [
    new Color3(1, 0.18, 0.55),
    new Color3(0.1, 0.9, 1),
    new Color3(0.55, 0.25, 1),
    new Color3(1, 0.75, 0.25),
  ];
  const xs = [-3.6, -1.2, 1.2, 3.6];
  xs.forEach((x, i) => {
    const head = MeshBuilder.CreateBox(`mover${i}`, { width: 0.38, height: 0.28, depth: 0.5 }, scene);
    head.parent = root;
    head.position = new Vector3(x, -0.28, 0.35);
    const hm = new StandardMaterial(`moverMat${i}`, scene);
    hm.diffuseColor = Color3.Black();
    hm.emissiveColor = colors[i];
    head.material = hm;
    heads.push(head);

    const cone = MeshBuilder.CreateCylinder(`laser${i}`, {
      height: 7.2,
      diameterTop: 0.08,
      diameterBottom: 1.35,
      tessellation: 10,
    }, scene);
    cone.parent = head;
    cone.position = new Vector3(0, -3.5, 0.15);
    cone.material = coneMat(scene, `laserMat${i}`, colors[i]);
    cones.push(cone);
  });

  return {
    root,
    update(_dt, now, boost) {
      const t = now / 1000;
      const beat = getClubBeat();
      heads.forEach((head, i) => {
        const swing = Math.sin(t * (0.55 + i * 0.07) + i) * (0.42 + boost * 0.12);
        head.rotation.z = swing;
        head.rotation.x = 0.25 + Math.sin(t * 0.35 + i * 1.3) * 0.18;
        const mat = head.material as StandardMaterial;
        const pulse = 0.45 + beat.kick * 0.7 + boost * 0.35;
        mat.emissiveColor = colors[i].scale(pulse);
        const coneMatInst = cones[i].material as StandardMaterial;
        coneMatInst.alpha = 0.16 + beat.kick * 0.1 + boost * 0.1;
        coneMatInst.emissiveColor = colors[i].scale(0.7 + boost * 0.5);
      });
    },
  };
}
