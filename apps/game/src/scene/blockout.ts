import {
  Color3,
  DynamicTexture,
  FresnelParameters,
  GlowLayer,
  Material,
  Mesh,
  MeshBuilder,
  MirrorTexture,
  Plane,
  PointLight,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { buildLightingRig, getClubBeat, type LightingRig } from './lighting-rig';
import { SUNBEDS } from './layout';
import {
  makeCounterFrontTexture,
  makeDancefloorTexture,
  makeOnyxTexture,
  makeDeckTexture,
  makeEqualizerTexture,
  makeNeonSignTexture,
  makeSkyTexture,
  makeSkylineTexture,
  makeWaterTexture,
  paintDancefloor,
  paintEqualizer,
} from './textures';

export interface ClubWorld {
  root: TransformNode;
  podium: TransformNode;
  slideStart: Vector3;
  slideEnd: Vector3;
  slidePath: Vector3[];
  diveBoard: Vector3;
  poolCenter: Vector3;
  djAnchor: Vector3;
  update: (dt: number, now: number) => void;
  setPartyBoost: (level: number) => void;
}

function neon(
  scene: Scene,
  name: string,
  color: Color3,
  emissiveScale = 0.65,
): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = color;
  // The set sits a step under the characters so they read first.
  m.emissiveColor = color.scale(emissiveScale * 0.8);
  m.specularColor = new Color3(0.18, 0.18, 0.22);
  m.maxSimultaneousLights = 4;
  return m;
}

function glass(scene: Scene, name: string, color: Color3): StandardMaterial {
  const m = neon(scene, name, color, 0.45);
  m.alpha = 0.28;
  m.transparencyMode = Material.MATERIAL_ALPHABLEND;
  m.backFaceCulling = false;
  return m;
}

function excludeGlow(scene: Scene, mesh: Mesh): void {
  const glow = (scene.metadata as { glow?: GlowLayer } | null)?.glow;
  glow?.addExcludedMesh(mesh);
}

function slideCurve(): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    const x = -6.2 + 4.2 * t + Math.sin(t * Math.PI) * -0.25;
    const z = 3.5 + 1.7 * t;
    const y = 3.5 * Math.pow(1 - t, 1.25) + 0.4;
    pts.push(new Vector3(x, y, z));
  }
  return pts;
}

/** Portrait depth: skyline → pool → bar/DJ → dancefloor → Money Gun podium. */
export function buildBlockout(scene: Scene): ClubWorld {
  const root = new TransformNode('world', scene);
  const beat = getClubBeat();

  const deckTex = makeDeckTexture(scene);
  deckTex.uScale = 4;
  deckTex.vScale = 6;
  const ground = MeshBuilder.CreateGround('ground', { width: 26, height: 48 }, scene);
  ground.parent = root;
  ground.position = new Vector3(0, 0, -1);
  const deck = new StandardMaterial('deck', scene);
  deck.diffuseTexture = deckTex;
  deck.emissiveTexture = deckTex;
  deck.emissiveColor = new Color3(0.18, 0.14, 0.28);
  deck.specularColor = new Color3(0.05, 0.05, 0.08);
  deck.maxSimultaneousLights = 4;
  ground.material = deck;
  excludeGlow(scene, ground);

  const skyTex = makeSkyTexture(scene);
  const sky = MeshBuilder.CreatePlane('horizon', { width: 42, height: 22 }, scene);
  sky.parent = root;
  sky.position = new Vector3(0, 8.2, -18.5);
  const skyMat = new StandardMaterial('skyMat', scene);
  skyMat.diffuseTexture = skyTex;
  skyMat.emissiveTexture = skyTex;
  skyMat.emissiveColor = new Color3(0.85, 0.75, 0.7);
  skyMat.disableLighting = true;
  skyMat.backFaceCulling = false;
  sky.material = skyMat;
  excludeGlow(scene, sky);

  const sunDisc = MeshBuilder.CreateDisc('sun', { radius: 1.55, tessellation: 28 }, scene);
  sunDisc.parent = root;
  sunDisc.position = new Vector3(1.4, 4.6, -17.6);
  sunDisc.material = neon(scene, 'sunMat', new Color3(1, 0.62, 0.28), 0.95);

  buildSkyline(scene, root);
  buildPool(scene, root);
  const slide = buildSlide(scene, root);
  const diveBoard = buildDive(scene, root);
  buildZoneDecks(scene, root);
  const barGroup = new TransformNode('barGroup', scene);
  barGroup.parent = root;
  barGroup.position = new Vector3(0, 0.42, -8.55);
  const bar = buildBar(scene, barGroup);
  const eqTexture = bar.eqTex;
  const floorMat = buildDancefloor(scene, root);
  buildLounges(scene, root);
  buildForeground(scene, root);
  buildRails(scene, root);
  const podiumNode = buildPodium(scene, root);
  const rig: LightingRig = buildLightingRig(scene, root);

  const poolLight = new PointLight('poolLight', new Vector3(0, 2.2, 5), scene);
  poolLight.diffuse = new Color3(0.15, 0.75, 1);
  poolLight.intensity = 0.85;
  poolLight.range = 14;

  const barLight = new PointLight('barLight', new Vector3(0, 3.4, -5.2), scene);
  barLight.diffuse = new Color3(1, 0.25, 0.7);
  barLight.intensity = 0.7;
  barLight.range = 12;

  const podiumLight = new PointLight('podiumLight', new Vector3(0, 2.6, -2.7), scene);
  podiumLight.diffuse = new Color3(1, 0.82, 0.35);
  podiumLight.intensity = 1.05;
  podiumLight.range = 9;

  const water = scene.getMeshByName('poolWater') as Mesh;
  const waterMat = water.material as StandardMaterial;
  const sign = scene.getMeshByName('neonSign') as Mesh;
  const signMat = sign.material as StandardMaterial;
  const speakers = ['spkL', 'spkR'].map((n) => scene.getMeshByName(n) as Mesh);
  const floorTex = floorMat.emissiveTexture as DynamicTexture;
  let eqAcc = 0;
  let targetBoost = 0;
  let boost = 0;
  const baseGlow = ((scene.metadata as { glow?: GlowLayer } | null)?.glow?.intensity) ?? 0.62;

  const poolCenter = new Vector3(0, 0.08, 5);

  return {
    root,
    podium: podiumNode,
    slideStart: slide[0].clone(),
    slideEnd: slide[slide.length - 1].clone(),
    slidePath: slide,
    diveBoard,
    poolCenter,
    djAnchor: new Vector3(0, 1.5, -4.75),
    setPartyBoost(level: number) {
      targetBoost = Math.max(0, Math.min(1, level));
    },
    update(dt, now) {
      beat.update(dt);
      boost += (targetBoost - boost) * (1 - Math.exp(-dt * 2.4));
      const kick = beat.kick;
      rig.update(dt, now, boost);

      const waterUv = waterMat.emissiveTexture as Texture | null;
      if (waterUv) {
        waterUv.uOffset = (now / 1000) * 0.035;
        waterUv.vOffset = Math.sin(now / 1400) * 0.03;
      }
      floorMat.emissiveColor = new Color3(0.9, 0.9, 0.95).scale(0.55 + kick * 0.3 + boost * 0.2);

      speakers.forEach((spk, i) => {
        if (!spk) return;
        const s = 1 + kick * 0.07;
        spk.scaling.y = s;
        spk.scaling.x = 1 + (i === 0 ? kick * 0.03 : 0);
      });

      eqAcc += dt;
      if (eqAcc > 1 / 12) {
        eqAcc = 0;
        paintEqualizer(eqTexture, beat.phase, kick + boost);
        paintDancefloor(floorTex, beat.phase, kick + boost);
      }

      const flicker = 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(now / 180)) * (Math.sin(now / 47) > -0.92 ? 1 : 0.45);
      signMat.emissiveColor = new Color3(0.7, 0.95, 1).scale(flicker + boost * 0.25);

      poolLight.intensity = 0.75 + kick * 0.25 + boost * 0.45;
      barLight.intensity = 0.6 + kick * 0.35 + boost * 0.4;
      bar.warm.emissiveColor = new Color3(1, 0.72, 0.38).scale(0.75 + kick * 0.25 + boost * 0.2);
      podiumLight.intensity = 0.9 + kick * 0.2 + boost * 0.55;
      const glow = (scene.metadata as { glow?: GlowLayer } | null)?.glow;
      if (glow) glow.intensity = baseGlow + boost * 0.28;
    },
  };
}

/** Raised bar platform in the back, sunken pool frame in front, dark gap between. */
function buildZoneDecks(scene: Scene, root: TransformNode): void {
  const barMat = neon(scene, 'barDeck', new Color3(0.1, 0.05, 0.16), 0.18);
  const barDeck = MeshBuilder.CreateBox('barDeck', { width: 14, height: 0.42, depth: 6.4 }, scene);
  barDeck.parent = root;
  barDeck.position = new Vector3(0, 0.21, -4.3);
  barDeck.material = barMat;
  excludeGlow(scene, barDeck);
  const lip = MeshBuilder.CreateBox('barLipLight', { width: 12, height: 0.06, depth: 0.12 }, scene);
  lip.parent = root;
  lip.position = new Vector3(0, 0.45, -1.15);
  lip.material = neon(scene, 'barLipNeon', new Color3(1, 0.25, 0.65), 0.9);

  const walk = neon(scene, 'poolWalk', new Color3(0.16, 0.14, 0.22), 0.12);
  const far = MeshBuilder.CreateBox('poolWalkFar', { width: 13, height: 0.18, depth: 1.15 }, scene);
  far.parent = root;
  far.position = new Vector3(0, 0.12, 2.15);
  far.material = walk;
  excludeGlow(scene, far);
  const near = MeshBuilder.CreateBox('poolWalkNear', { width: 13, height: 0.18, depth: 1.2 }, scene);
  near.parent = root;
  near.position = new Vector3(0, 0.12, 7.7);
  near.material = walk;
  excludeGlow(scene, near);
  for (const x of [-6.3, 6.3]) {
    const side = MeshBuilder.CreateBox(`poolWalkSide${x}`, { width: 1.35, height: 0.18, depth: 6.6 }, scene);
    side.parent = root;
    side.position = new Vector3(x, 0.12, 5);
    side.material = walk;
    excludeGlow(scene, side);
  }
}

function buildSkyline(scene: Scene, root: TransformNode): void {
  const winTex = makeSkylineTexture(scene);
  const shell = neon(scene, 'towerShell', new Color3(0.04, 0.035, 0.07), 0.08);
  const heights = [3.6, 5.6, 4.4, 6.8, 4.8, 5.9, 3.8];
  const xs = [-11, -7.4, -3.8, 0.2, 3.6, 7.2, 10.6];
  heights.forEach((h, i) => {
    const tower = MeshBuilder.CreateBox(`tower${i}`, { width: 2.3, depth: 2.1, height: h }, scene);
    tower.parent = root;
    tower.position = new Vector3(xs[i], h / 2, -15.4);
    tower.material = shell;
    excludeGlow(scene, tower);
    const face = MeshBuilder.CreatePlane(`towerWin${i}`, { width: 2.05, height: h * 0.86 }, scene);
    face.parent = tower;
    face.position.z = 1.06;
    const wm = new StandardMaterial(`winMat${i}`, scene);
    wm.diffuseTexture = winTex;
    wm.emissiveTexture = winTex;
    wm.emissiveColor = new Color3(0.9, 0.85, 0.7);
    wm.disableLighting = true;
    face.material = wm;
  });

  const sign = MeshBuilder.CreatePlane('neonSign', { width: 4.6, height: 1.15 }, scene);
  sign.parent = root;
  sign.position = new Vector3(0, 4.15, -13.15);
  sign.rotation.y = Math.PI;
  const signTex = makeNeonSignTexture(scene);
  const sm = new StandardMaterial('signMat', scene);
  sm.diffuseTexture = signTex;
  sm.emissiveTexture = signTex;
  sm.emissiveColor = new Color3(0.75, 0.95, 1);
  sm.disableLighting = true;
  sm.backFaceCulling = false;
  sign.material = sm;

  for (const x of [-9.5, 9.5]) {
    const trunk = MeshBuilder.CreateCylinder(`palm${x}`, { height: 2.6, diameter: 0.22, tessellation: 8 }, scene);
    trunk.parent = root;
    trunk.position = new Vector3(x, 1.3, -12.2);
    trunk.material = neon(scene, 'palmTrunk', new Color3(0.28, 0.16, 0.1), 0.15);
    const frond = MeshBuilder.CreateSphere(`frond${x}`, { diameter: 1.5, segments: 8 }, scene);
    frond.parent = root;
    frond.position = new Vector3(x, 2.7, -12.2);
    frond.scaling = new Vector3(1.4, 0.45, 1.4);
    frond.material = neon(scene, 'palm', new Color3(0.05, 0.28, 0.16), 0.25);
    excludeGlow(scene, frond);
  }
}

function buildPool(scene: Scene, root: TransformNode): void {
  const basin = MeshBuilder.CreateBox('poolBasin', { width: 11, height: 0.55, depth: 4.6 }, scene);
  basin.parent = root;
  basin.position = new Vector3(0, -0.28, 5);
  basin.material = neon(scene, 'basin', new Color3(0.02, 0.08, 0.16), 0.2);
  excludeGlow(scene, basin);

  const waterTex = makeWaterTexture(scene);
  waterTex.uScale = 2;
  waterTex.vScale = 2;
  const water = MeshBuilder.CreateGround('poolWater', { width: 10.2, height: 3.8 }, scene);
  water.parent = root;
  water.position = new Vector3(0, 0.05, 5);
  const wm = new StandardMaterial('poolWaterMat', scene);
  wm.diffuseColor = new Color3(0.02, 0.25, 0.45);
  wm.emissiveTexture = waterTex;
  wm.emissiveColor = new Color3(0.07, 0.42, 0.66);
  wm.specularColor = new Color3(0.8, 0.9, 1);
  wm.specularPower = 96;
  wm.maxSimultaneousLights = 4;

  // Mirror the bar, lights and swimmers in the pool; stronger at grazing angles like real water.
  const mirror = new MirrorTexture('poolMirror', { ratio: 0.5 }, scene, true);
  mirror.mirrorPlane = new Plane(0, -1, 0, 0.05);
  mirror.level = 0.55;
  mirror.adaptiveBlurKernel = 12;
  mirror.renderListPredicate = (mesh) =>
    mesh !== water && mesh.name !== 'ground' && mesh.name !== 'poolBasin' && !mesh.name.startsWith('led');
  wm.reflectionTexture = mirror;
  wm.reflectionFresnelParameters = new FresnelParameters();
  wm.reflectionFresnelParameters.bias = 0.15;
  wm.reflectionFresnelParameters.power = 2;
  wm.reflectionFresnelParameters.leftColor = Color3.White();
  wm.reflectionFresnelParameters.rightColor = new Color3(0.25, 0.25, 0.25);
  water.material = wm;

  const coping = neon(scene, 'coping', new Color3(0.75, 0.8, 0.9), 0.25);
  const rimZ = MeshBuilder.CreateBox('rimFar', { width: 13.2, height: 0.18, depth: 0.35 }, scene);
  rimZ.parent = root;
  rimZ.position = new Vector3(0, 0.16, 2.55);
  rimZ.material = coping;
  const rimNear = rimZ.clone('rimNear', root);
  rimNear.position.z = 7.45;
  for (const x of [-5.55, 5.55]) {
    const side = MeshBuilder.CreateBox(`rimSide${x}`, { width: 0.35, height: 0.18, depth: 5.05 }, scene);
    side.parent = root;
    side.position = new Vector3(x, 0.16, 5);
    side.material = coping;
  }

  const infinity = MeshBuilder.CreateBox('infinityLip', { width: 12.2, height: 0.12, depth: 0.18 }, scene);
  infinity.parent = root;
  infinity.position = new Vector3(0, 0.28, 2.5);
  infinity.material = neon(scene, 'infinity', new Color3(0.15, 0.95, 1), 0.9);

  const stripMat = neon(scene, 'underLed', new Color3(0.1, 0.85, 1), 0.95);
  for (const z of [4, 5, 6]) {
    const strip = MeshBuilder.CreateBox(`led${z}`, { width: 10.5, height: 0.06, depth: 0.08 }, scene);
    strip.parent = root;
    strip.position = new Vector3(0, -0.02, z);
    strip.material = stripMat;
  }

  const loungerMat = neon(scene, 'lounger', new Color3(0.85, 0.85, 0.9), 0.18);
  const cushion = neon(scene, 'cushion', new Color3(1, 0.25, 0.55), 0.4);
  for (const x of [-6.8, 6.8]) {
    const bed = MeshBuilder.CreateBox(`lounge${x}`, { width: 0.9, height: 0.16, depth: 1.6 }, scene);
    bed.parent = root;
    bed.position = new Vector3(x, 0.28, 5);
    bed.material = loungerMat;
    const pad = MeshBuilder.CreateBox(`pad${x}`, { width: 0.78, height: 0.08, depth: 2.0 }, scene);
    pad.parent = bed;
    pad.position.y = 0.1;
    pad.material = cushion;
    const lamp = MeshBuilder.CreateSphere(`orb${x}`, { diameter: 0.38, segments: 10 }, scene);
    lamp.parent = root;
    lamp.position = new Vector3(x > 0 ? x - 0.8 : x + 0.8, 0.7, 3.5);
    lamp.material = neon(scene, `orbMat${x}`, x < 0 ? new Color3(1, 0.2, 0.6) : new Color3(0.2, 0.9, 1), 0.9);
    const pole = MeshBuilder.CreateCylinder(`orbPole${x}`, { height: 0.7, diameter: 0.06 }, scene);
    pole.parent = root;
    pole.position = new Vector3(lamp.position.x, 0.35, lamp.position.z);
    pole.material = loungerMat;
  }
}

function buildSlide(scene: Scene, root: TransformNode): Vector3[] {
  const path = slideCurve();
  const chuteMat = neon(scene, 'slideMat', new Color3(1, 0.18, 0.62), 0.75);
  const railMat = neon(scene, 'slideRail', new Color3(0.15, 0.95, 1), 0.85);
  const chute = MeshBuilder.CreateTube('slide', { path, radius: 0.42, tessellation: 12, cap: Mesh.CAP_ALL }, scene);
  chute.parent = root;
  chute.material = chuteMat;
  const left = path.map((p) => p.add(new Vector3(-0.36, 0.32, 0)));
  const right = path.map((p) => p.add(new Vector3(0.36, 0.32, 0)));
  const railL = MeshBuilder.CreateTube('slideRailL', { path: left, radius: 0.06, tessellation: 8 }, scene);
  railL.parent = root;
  railL.material = railMat;
  const railR = MeshBuilder.CreateTube('slideRailR', { path: right, radius: 0.06, tessellation: 8 }, scene);
  railR.parent = root;
  railR.material = railMat;

  const towerMat = neon(scene, 'tower', new Color3(0.1, 0.07, 0.18), 0.22);
  const tower = MeshBuilder.CreateBox('slideTower', { width: 2.2, height: 4.4, depth: 2.2 }, scene);
  tower.parent = root;
  tower.position = new Vector3(-6.4, 1.8, 3.3);
  tower.material = towerMat;
  excludeGlow(scene, tower);
  const deck = MeshBuilder.CreateBox('slideDeck', { width: 2.3, height: 0.12, depth: 2.3 }, scene);
  deck.parent = root;
  deck.position = new Vector3(-6.3, 3.7, 3.4);
  deck.material = neon(scene, 'slideDeck', new Color3(0.2, 0.9, 1), 0.45);

  for (let i = 0; i < 5; i++) {
    const step = MeshBuilder.CreateBox(`slideStep${i}`, { width: 0.7, height: 0.12, depth: 0.32 }, scene);
    step.parent = root;
    step.position = new Vector3(-7.6, 0.35 + i * 0.62, 3.2);
    step.material = railMat;
  }
  const railPost = MeshBuilder.CreateCylinder('ladder', { height: 4.2, diameter: 0.08 }, scene);
  railPost.parent = root;
  railPost.position = new Vector3(-7.3, 1.7, 3.7);
  railPost.material = railMat;
  const railPost2 = railPost.clone('ladder2', root);
  railPost2.position.z = 2.9;

  return path;
}

function buildDive(scene: Scene, root: TransformNode): Vector3 {
  const metal = neon(scene, 'diveMetal', new Color3(0.85, 0.9, 1), 0.55);
  const edge = neon(scene, 'diveEdge', new Color3(0.2, 1, 0.9), 0.95);
  const post = MeshBuilder.CreateBox('divePost', { width: 0.7, height: 2.4, depth: 0.7 }, scene);
  post.parent = root;
  post.position = new Vector3(5.8, 1.2, 3.6);
  post.material = neon(scene, 'divePostMat', new Color3(0.12, 0.1, 0.2), 0.25);
  for (let i = 0; i < 4; i++) {
    const step = MeshBuilder.CreateBox(`diveStep${i}`, { width: 0.7, height: 0.1, depth: 0.32 }, scene);
    step.parent = root;
    step.position = new Vector3(6.5, 0.3 + i * 0.45, 3.0 - i * 0.05);
    step.material = edge;
  }
  const board = MeshBuilder.CreateBox('diveBoard', { width: 0.85, height: 0.1, depth: 2.6 }, scene);
  board.parent = root;
  board.position = new Vector3(5.3, 2.45, 4.5);
  board.material = metal;
  const trim = MeshBuilder.CreateBox('diveTrim', { width: 0.9, height: 0.04, depth: 2.65 }, scene);
  trim.parent = board;
  trim.position.y = 0.06;
  trim.material = edge;
  const railL = MeshBuilder.CreateBox('diveRailL', { width: 0.06, height: 0.45, depth: 1.4 }, scene);
  railL.parent = root;
  railL.position = new Vector3(4.9, 2.8, 4.0);
  railL.material = edge;
  const railR = railL.clone('diveRailR', root);
  railR.position.x = 5.7;
  const beacon = MeshBuilder.CreateSphere('diveBeacon', { diameter: 0.34, segments: 10 }, scene);
  beacon.parent = root;
  beacon.position = new Vector3(5.8, 3.2, 3.6);
  beacon.material = edge;
  return new Vector3(5.3, 2.4, 5.6);
}

interface BarParts {
  eqTex: DynamicTexture;
  /** Pendant globes and warm strips that breathe with the beat. */
  warm: StandardMaterial;
}

function gold(scene: Scene, name: string, glow = 0.55): StandardMaterial {
  const m = neon(scene, name, new Color3(0.95, 0.72, 0.32), glow);
  m.specularColor = new Color3(1, 0.9, 0.6);
  m.specularPower = 48;
  return m;
}

function buildBar(scene: Scene, root: TransformNode): BarParts {
  const goldMat = gold(scene, 'barGold');
  const warm = neon(scene, 'barWarm', new Color3(1, 0.72, 0.38), 0.95);

  // Counter: black lacquer front with gold fluting and badge, white marble top, gold edges.
  const frontTex = makeCounterFrontTexture(scene);
  const counter = MeshBuilder.CreateBox('bar', { width: 8.6, height: 1.05, depth: 1.15 }, scene);
  counter.parent = root;
  counter.position = new Vector3(0, 0.52, 3.35);
  const lacquer = new StandardMaterial('barLacquer', scene);
  lacquer.diffuseColor = new Color3(0.08, 0.06, 0.1);
  lacquer.specularColor = new Color3(0.5, 0.45, 0.55);
  lacquer.specularPower = 64;
  lacquer.maxSimultaneousLights = 4;
  counter.material = lacquer;
  excludeGlow(scene, counter);
  const face = MeshBuilder.CreatePlane('barFace', { width: 8.6, height: 1.0 }, scene);
  face.parent = root;
  face.position = new Vector3(0, 0.52, 3.35 + 0.58);
  // Plane text reads mirrored from the camera side unless turned around.
  face.rotation.y = Math.PI;
  const faceMat = new StandardMaterial('barFaceMat', scene);
  faceMat.diffuseTexture = frontTex;
  faceMat.emissiveTexture = frontTex;
  faceMat.emissiveColor = new Color3(0.85, 0.8, 0.85);
  faceMat.specularColor = new Color3(0.6, 0.55, 0.5);
  faceMat.disableLighting = true;
  faceMat.backFaceCulling = false;
  face.material = faceMat;
  excludeGlow(scene, face);

  const top = MeshBuilder.CreateBox('barTop', { width: 8.9, height: 0.1, depth: 1.35 }, scene);
  top.parent = root;
  top.position = new Vector3(0, 1.1, 3.35);
  const marble = new StandardMaterial('barMarble', scene);
  marble.diffuseColor = new Color3(0.93, 0.9, 0.88);
  marble.emissiveColor = new Color3(0.32, 0.28, 0.3);
  marble.specularColor = new Color3(1, 1, 1);
  marble.specularPower = 96;
  marble.maxSimultaneousLights = 4;
  top.material = marble;
  excludeGlow(scene, top);
  const edge = MeshBuilder.CreateBox('barEdge', { width: 8.95, height: 0.04, depth: 0.05 }, scene);
  edge.parent = root;
  edge.position = new Vector3(0, 1.05, 3.35 + 0.69);
  edge.material = goldMat;
  const kick = MeshBuilder.CreateBox('barKick', { width: 8.5, height: 0.05, depth: 0.05 }, scene);
  kick.parent = root;
  kick.position = new Vector3(0, 0.06, 3.35 + 0.6);
  kick.material = warm;

  // Gold columns framing the bar, neon caps.
  for (const x of [-4.55, 4.55]) {
    const col = MeshBuilder.CreateCylinder(`barCol${x}`, { height: 3.3, diameter: 0.22, tessellation: 18 }, scene);
    col.parent = root;
    col.position = new Vector3(x, 1.65, 3.25);
    col.material = goldMat;
    const cap = MeshBuilder.CreateCylinder(`barCap${x}`, { height: 0.08, diameter: 0.4, tessellation: 18 }, scene);
    cap.parent = col;
    cap.position.y = 1.68;
    cap.material = neon(scene, 'barCapNeon', new Color3(1, 0.3, 0.75), 0.95);
  }

  // Back bar: amber onyx panel, gold shelves with warm strips, bottles in front.
  const onyx = MeshBuilder.CreatePlane('onyx', { width: 6.2, height: 2.2 }, scene);
  onyx.parent = root;
  onyx.position = new Vector3(0, 1.75, 1.7);
  const onyxMat = new StandardMaterial('onyxMat', scene);
  const onyxTex = makeOnyxTexture(scene);
  onyxMat.diffuseTexture = onyxTex;
  onyxMat.emissiveTexture = onyxTex;
  onyxMat.emissiveColor = new Color3(0.7, 0.55, 0.45);
  onyxMat.disableLighting = true;
  onyxMat.backFaceCulling = false;
  onyx.material = onyxMat;
  excludeGlow(scene, onyx);
  const frame = MeshBuilder.CreateBox('backbar', { width: 6.5, height: 2.45, depth: 0.2 }, scene);
  frame.parent = root;
  frame.position = new Vector3(0, 1.75, 1.55);
  frame.material = neon(scene, 'backbar', new Color3(0.05, 0.035, 0.06), 0.1);
  excludeGlow(scene, frame);

  const bottleColors = [
    new Color3(0.95, 0.55, 0.15),
    new Color3(0.2, 0.55, 0.3),
    new Color3(0.85, 0.85, 0.9),
    new Color3(0.55, 0.12, 0.2),
    new Color3(0.95, 0.8, 0.35),
  ];
  for (let row = 0; row < 2; row++) {
    const shelf = MeshBuilder.CreateBox(`shelf${row}`, { width: 5.8, height: 0.05, depth: 0.32 }, scene);
    shelf.parent = root;
    shelf.position = new Vector3(0, 1.3 + row * 0.85, 1.82);
    shelf.material = goldMat;
    const strip = MeshBuilder.CreateBox(`shelfLed${row}`, { width: 5.7, height: 0.03, depth: 0.03 }, scene);
    strip.parent = shelf;
    strip.position = new Vector3(0, -0.04, 0.15);
    strip.material = warm;
    for (let i = 0; i < 9; i++) {
      const tall = i % 3 === 1;
      const bottle = MeshBuilder.CreateCylinder(
        `bottle${row}-${i}`,
        { height: tall ? 0.5 : 0.4, diameterTop: 0.05, diameterBottom: 0.13, tessellation: 10 },
        scene,
      );
      bottle.parent = shelf;
      bottle.position = new Vector3(-2.5 + i * 0.62, tall ? 0.28 : 0.23, 0);
      const glassMat = neon(scene, `bottleMat${row}-${i}`, bottleColors[(i + row) % bottleColors.length], 0.6);
      glassMat.specularColor = new Color3(1, 1, 1);
      glassMat.specularPower = 80;
      bottle.material = glassMat;
    }
  }

  // Pendant globes over the counter.
  for (let i = 0; i < 5; i++) {
    const x = -3.2 + i * 1.6;
    const cord = MeshBuilder.CreateCylinder(`pendantCord${i}`, { height: 1.1, diameter: 0.02 }, scene);
    cord.parent = root;
    cord.position = new Vector3(x, 3.45, 3.35);
    cord.material = goldMat;
    const globe = MeshBuilder.CreateSphere(`pendant${i}`, { diameter: 0.3, segments: 12 }, scene);
    globe.parent = root;
    globe.position = new Vector3(x, 2.85, 3.35);
    globe.material = warm;
    const shade = MeshBuilder.CreateCylinder(
      `pendantShade${i}`,
      { height: 0.14, diameterTop: 0.1, diameterBottom: 0.36, tessellation: 16 },
      scene,
    );
    shade.parent = globe;
    shade.position.y = 0.16;
    shade.material = goldMat;
  }

  // Champagne buckets at both ends of the counter.
  for (const x of [-3.7, 3.7]) {
    const bucket = MeshBuilder.CreateCylinder(
      `bucket${x}`,
      { height: 0.28, diameterTop: 0.34, diameterBottom: 0.26, tessellation: 16 },
      scene,
    );
    bucket.parent = root;
    bucket.position = new Vector3(x, 1.29, 3.4);
    bucket.material = goldMat;
    for (const dx of [-0.06, 0.07]) {
      const neck = MeshBuilder.CreateCylinder(
        `champagne${x}${dx}`,
        { height: 0.42, diameterTop: 0.04, diameterBottom: 0.09, tessellation: 10 },
        scene,
      );
      neck.parent = bucket;
      neck.position = new Vector3(dx, 0.22, dx * 0.5);
      neck.rotation.z = dx * 2;
      neck.material = neon(scene, 'champagne', new Color3(0.12, 0.28, 0.16), 0.3);
    }
  }

  const eqTex = makeEqualizerTexture(scene);
  const eq = MeshBuilder.CreatePlane('eqScreen', { width: 3.4, height: 1.7 }, scene);
  eq.parent = root;
  eq.position = new Vector3(0, 2.55, 1.72);
  const eqMat = new StandardMaterial('eqMat', scene);
  eqMat.emissiveTexture = eqTex;
  eqMat.diffuseTexture = eqTex;
  eqMat.disableLighting = true;
  eq.material = eqMat;

  const booth = MeshBuilder.CreateBox('dj', { width: 2.2, height: 0.28, depth: 0.7 }, scene);
  booth.parent = root;
  booth.position = new Vector3(0, 1.2, 3.35);
  booth.material = neon(scene, 'djMat', new Color3(0.55, 0.15, 0.9), 0.7);
  for (const x of [-0.45, 0.45]) {
    const deck = MeshBuilder.CreateCylinder(`platter${x}`, { height: 0.06, diameter: 0.55, tessellation: 20 }, scene);
    deck.parent = root;
    deck.position = new Vector3(x, 1.38, 3.35);
    deck.material = neon(scene, 'platter', new Color3(0.15, 0.15, 0.18), 0.3);
    const dot = MeshBuilder.CreateCylinder(`platterDot${x}`, { height: 0.07, diameter: 0.12, tessellation: 10 }, scene);
    dot.parent = deck;
    dot.position.y = 0.04;
    dot.material = neon(scene, 'platterDot', new Color3(0.2, 1, 0.95), 0.9);
  }

  const spkMat = neon(scene, 'spk', new Color3(0.08, 0.07, 0.1), 0.12);
  const coneMat = neon(scene, 'cone', new Color3(0.9, 0.2, 0.5), 0.55);
  for (const x of [-4.7, 4.7]) {
    const cab = MeshBuilder.CreateBox(x < 0 ? 'spkL' : 'spkR', { width: 0.85, height: 1.7, depth: 0.7 }, scene);
    cab.parent = root;
    cab.position = new Vector3(x, 0.85, 2.7);
    cab.material = spkMat;
    const cone = MeshBuilder.CreateCylinder(`cone${x}`, { height: 0.08, diameter: 0.48, tessellation: 16 }, scene);
    cone.parent = cab;
    cone.rotation.x = Math.PI / 2;
    cone.position.z = -0.36;
    cone.position.y = 0.28;
    cone.material = coneMat;
  }

  // Gold bar stools with plum velvet seats.
  const seatMat = neon(scene, 'seat', new Color3(0.32, 0.06, 0.24), 0.25);
  for (const x of [-3.3, -1.7, 1.7, 3.3]) {
    const pole = MeshBuilder.CreateCylinder(`stool${x}`, { height: 0.7, diameter: 0.06 }, scene);
    pole.parent = root;
    pole.position = new Vector3(x, 0.35, 4.2);
    pole.material = goldMat;
    const foot = MeshBuilder.CreateCylinder(`stoolFoot${x}`, { height: 0.03, diameter: 0.36, tessellation: 16 }, scene);
    foot.parent = pole;
    foot.position.y = -0.34;
    foot.material = goldMat;
    const seat = MeshBuilder.CreateCylinder(`stoolSeat${x}`, { height: 0.1, diameter: 0.44, tessellation: 18 }, scene);
    seat.parent = pole;
    seat.position.y = 0.38;
    seat.material = seatMat;
  }
  return { eqTex, warm };
}

function buildDancefloor(scene: Scene, root: TransformNode): StandardMaterial {
  const tex = makeDancefloorTexture(scene);
  const floor = MeshBuilder.CreateGround('dancefloor', { width: 12.4, height: 3.15 }, scene);
  floor.parent = root;
  floor.position = new Vector3(0, 0.445, -2.7);
  const mat = new StandardMaterial('danceMat', scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = new Color3(0.95, 0.95, 1);
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  floor.material = mat;
  return mat;
}

function buildLounges(scene: Scene, root: TransformNode): void {
  const sofa = neon(scene, 'sofa', new Color3(0.1, 0.05, 0.14), 0.18);
  const pip = neon(scene, 'sofaPip', new Color3(1, 0.25, 0.6), 0.7);
  for (const x of [-6.4, 6.4]) {
    const seat = MeshBuilder.CreateBox(`sofa${x}`, { width: 1.5, height: 0.42, depth: 2.4 }, scene);
    seat.parent = root;
    seat.position = new Vector3(x > 0 ? 7.2 : -7.2, 0.32, 6.6);
    seat.material = sofa;
    const back = MeshBuilder.CreateBox(`sofaBack${x}`, { width: 0.22, height: 0.7, depth: 2.4 }, scene);
    back.parent = seat;
    back.position = new Vector3(x > 0 ? 0.64 : -0.64, 0.4, 0);
    back.material = sofa;
    const stripe = MeshBuilder.CreateBox(`sofaLed${x}`, { width: 0.06, height: 0.08, depth: 2.2 }, scene);
    stripe.parent = seat;
    stripe.position = new Vector3(x > 0 ? 0.72 : -0.72, 0.15, 0);
    stripe.material = pip;
    const table = MeshBuilder.CreateCylinder(`cocktail${x}`, { height: 0.42, diameter: 0.7, tessellation: 12 }, scene);
    table.parent = root;
    table.position = new Vector3(x > 0 ? 6.2 : -6.2, 0.28, 7.5);
    table.material = neon(scene, 'table', new Color3(0.18, 0.16, 0.22), 0.2);
    const glassCup = MeshBuilder.CreateCylinder(`cup${x}`, { height: 0.16, diameter: 0.1, tessellation: 8 }, scene);
    glassCup.parent = table;
    glassCup.position.y = 0.28;
    glassCup.material = neon(scene, 'cup', new Color3(0.4, 0.9, 1), 0.6);
  }
}

/** Near-camera sun deck: loungers with towels, umbrellas, potted palms and garden lamps. */
function buildForeground(scene: Scene, root: TransformNode): void {
  const teak = neon(scene, 'teak', new Color3(0.42, 0.26, 0.14), 0.12);
  const cushion = neon(scene, 'fgCushion', new Color3(0.92, 0.9, 0.86), 0.25);
  const towels = [new Color3(1, 0.35, 0.6), new Color3(0.2, 0.8, 0.95), new Color3(1, 0.75, 0.3)];
  const pot = neon(scene, 'pot', new Color3(0.16, 0.14, 0.18), 0.1);
  const leaf = neon(scene, 'leaf', new Color3(0.08, 0.42, 0.24), 0.3);
  const goldMat = gold(scene, 'fgGold', 0.5);

  SUNBEDS.forEach(({ x, z }, i) => {
    // Sized for a 1.85-tall character: ~2.3 long, ~1.05 wide, backrest toward the pool.
    const frame = MeshBuilder.CreateBox(`sunbed${i}`, { width: 1.05, height: 0.12, depth: 2.3 }, scene);
    frame.parent = root;
    frame.position = new Vector3(x, 0.26, z);
    frame.material = teak;
    const pad = MeshBuilder.CreateBox(`sunbedPad${i}`, { width: 0.96, height: 0.1, depth: 1.6 }, scene);
    pad.parent = frame;
    pad.position = new Vector3(0, 0.11, 0.3);
    pad.material = cushion;
    const back = MeshBuilder.CreateBox(`sunbedBack${i}`, { width: 0.96, height: 0.1, depth: 0.85 }, scene);
    back.parent = frame;
    back.position = new Vector3(0, 0.36, -0.78);
    back.rotation.x = -0.75;
    back.material = cushion;
    const towel = MeshBuilder.CreateBox(`towel${i}`, { width: 0.62, height: 0.03, depth: 1.1 }, scene);
    towel.parent = pad;
    towel.position = new Vector3(0, 0.065, 0.05);
    towel.material = neon(scene, `towelMat${i}`, towels[i % towels.length], 0.4);
    for (const lx of [-0.44, 0.44]) {
      for (const lz of [-1.0, 1.0]) {
        const leg = MeshBuilder.CreateBox(`sunbedLeg${i}${lx}${lz}`, { width: 0.07, height: 0.22, depth: 0.07 }, scene);
        leg.parent = frame;
        leg.position = new Vector3(lx, -0.13, lz);
        leg.material = teak;
      }
    }
  });

  // A small side table between each pair of loungers.
  for (const x of [-2.35, 2.35]) {
    const table = MeshBuilder.CreateCylinder(`sideTable${x}`, { height: 0.45, diameter: 0.55, tessellation: 18 }, scene);
    table.parent = root;
    table.position = new Vector3(x, 0.23, 9.4);
    table.material = goldMat;
    const drink = MeshBuilder.CreateCylinder(`drink${x}`, { height: 0.2, diameterTop: 0.14, diameterBottom: 0.08, tessellation: 12 }, scene);
    drink.parent = table;
    drink.position.y = 0.33;
    drink.material = neon(scene, 'cocktailMat', new Color3(1, 0.45, 0.55), 0.7);
  }

  for (const x of [-5.0, 5.0]) {
    const pole = MeshBuilder.CreateCylinder(`umbPole${x}`, { height: 2.3, diameter: 0.06 }, scene);
    pole.parent = root;
    pole.position = new Vector3(x, 1.15, 10.4);
    pole.material = goldMat;
    const canopy = MeshBuilder.CreateCylinder(
      `umbCanopy${x}`,
      { height: 0.45, diameterTop: 0.08, diameterBottom: 2.2, tessellation: 12 },
      scene,
    );
    canopy.parent = pole;
    canopy.position.y = 1.2;
    canopy.material = neon(scene, `umbMat${x}`, x < 0 ? new Color3(0.95, 0.92, 0.85) : new Color3(0.12, 0.1, 0.14), 0.22);
    const fringe = MeshBuilder.CreateTorus(`umbFringe${x}`, { diameter: 2.15, thickness: 0.04, tessellation: 24 }, scene);
    fringe.parent = canopy;
    fringe.position.y = -0.22;
    fringe.material = goldMat;
  }

  for (const x of [-6.6, 6.6]) {
    const planter = MeshBuilder.CreateCylinder(
      `planter${x}`,
      { height: 0.7, diameterTop: 0.9, diameterBottom: 0.65, tessellation: 16 },
      scene,
    );
    planter.parent = root;
    planter.position = new Vector3(x, 0.35, 9.2);
    planter.material = pot;
    const trunk = MeshBuilder.CreateCylinder(`fgPalm${x}`, { height: 2.6, diameterTop: 0.1, diameterBottom: 0.2, tessellation: 8 }, scene);
    trunk.parent = planter;
    trunk.position.y = 1.6;
    trunk.rotation.z = x < 0 ? 0.12 : -0.12;
    trunk.material = teak;
    for (let i = 0; i < 6; i++) {
      const frond = MeshBuilder.CreateBox(`frond${x}-${i}`, { width: 0.22, height: 0.03, depth: 1.6 }, scene);
      frond.parent = trunk;
      frond.position.y = 1.3;
      frond.rotation.y = (i / 6) * Math.PI * 2;
      frond.rotation.x = 0.55;
      frond.material = leaf;
    }
  }

  for (const x of [-4.6, -0.0, 4.6]) {
    const post = MeshBuilder.CreateCylinder(`gardenLamp${x}`, { height: 0.9, diameter: 0.07 }, scene);
    post.parent = root;
    post.position = new Vector3(x, 0.45, 11.2);
    post.material = goldMat;
    const bulb = MeshBuilder.CreateSphere(`gardenBulb${x}`, { diameter: 0.2, segments: 10 }, scene);
    bulb.parent = post;
    bulb.position.y = 0.52;
    bulb.material = neon(scene, 'gardenBulbMat', new Color3(1, 0.78, 0.45), 0.95);
  }

  const warmFill = new PointLight('foregroundLight', new Vector3(0, 2.4, 10), scene);
  warmFill.diffuse = new Color3(1, 0.78, 0.55);
  warmFill.intensity = 0.55;
  warmFill.range = 9;
}

function buildRails(scene: Scene, root: TransformNode): void {
  const postMat = neon(scene, 'railPost', new Color3(0.55, 0.6, 0.7), 0.3);
  const g = glass(scene, 'railGlass', new Color3(0.4, 0.85, 1));
  for (const x of [-12.2, 12.2]) {
    const pane = MeshBuilder.CreateBox(`railPane${x}`, { width: 0.06, height: 0.9, depth: 22 }, scene);
    pane.parent = root;
    pane.position = new Vector3(x, 0.55, -2);
    pane.material = g;
    excludeGlow(scene, pane);
    for (let z = -12; z <= 8; z += 4) {
      const post = MeshBuilder.CreateBox(`post${x}${z}`, { width: 0.12, height: 1.05, depth: 0.12 }, scene);
      post.parent = root;
      post.position = new Vector3(x, 0.52, z);
      post.material = postMat;
    }
  }
}

/** Square purple stand just in front of the counter. The node sits on the top face. */
function buildPodium(scene: Scene, root: TransformNode): TransformNode {
  const podiumNode = new TransformNode('podium-main', scene);
  podiumNode.parent = root;
  podiumNode.position = new Vector3(0, 0.77, -4);

  const body = MeshBuilder.CreateBox('podiumBody', { width: 2.4, height: 0.35, depth: 1.4 }, scene);
  body.parent = podiumNode;
  body.position.y = -0.175;
  body.material = neon(scene, 'podiumPurple', new Color3(0.48, 0.12, 0.82), 0.7);
  const trim = MeshBuilder.CreateBox('podiumTrim', { width: 2.55, height: 0.06, depth: 1.55 }, scene);
  trim.parent = podiumNode;
  trim.position.y = -0.02;
  trim.material = neon(scene, 'podiumPink', new Color3(1, 0.25, 0.7), 0.9);
  const goldBand = MeshBuilder.CreateBox('podiumGold', { width: 2.62, height: 0.035, depth: 1.62 }, scene);
  goldBand.parent = podiumNode;
  goldBand.position.y = -0.3;
  goldBand.material = gold(scene, 'podiumGoldMat', 0.6);
  return podiumNode;
}
