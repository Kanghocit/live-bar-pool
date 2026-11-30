import {
  Color3,
  DynamicTexture,
  GlowLayer,
  Material,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { memeSkin } from './meme-skins';
import { GiftDecor } from './gift-decor';

export type HairStyle = 'fade' | 'bob' | 'ponytail' | 'cap';
export type OutfitId =
  | 'beachBoy'
  | 'beachGirl'
  | 'sporty'
  | 'hipster'
  | 'kawaii'
  | 'sunset'
  | 'summer'
  | 'dj';

export interface Outfit {
  id: OutfitId;
  skin: Color3;
  top: Color3;
  bottom: Color3;
  accent: Color3;
  shoe: Color3;
  hair: HairStyle;
  hairColor: Color3;
  visor: boolean;
  headphones: boolean;
  crop: boolean;
  chain: boolean;
  skirt: boolean;
  sunHat: boolean;
  catEars: boolean;
}

/** Original beach-chibi wardrobe inspired by the pool-party lineup, not a copy of it. */
export const OUTFITS: Outfit[] = [
  {
    id: 'beachBoy',
    skin: new Color3(0.93, 0.72, 0.55),
    top: new Color3(0.25, 0.72, 0.95),
    bottom: new Color3(0.1, 0.16, 0.38),
    accent: new Color3(1, 0.35, 0.7),
    shoe: new Color3(0.95, 0.95, 0.98),
    hair: 'fade',
    hairColor: new Color3(0.12, 0.08, 0.06),
    visor: true,
    headphones: false,
    crop: false,
    chain: false,
    skirt: false,
    sunHat: false,
    catEars: false,
  },
  {
    id: 'beachGirl',
    skin: new Color3(0.96, 0.8, 0.68),
    top: new Color3(0.95, 0.4, 0.72),
    bottom: new Color3(0.98, 0.72, 0.86),
    accent: new Color3(1, 0.45, 0.75),
    shoe: new Color3(1, 0.45, 0.7),
    hair: 'ponytail',
    hairColor: new Color3(0.35, 0.18, 0.1),
    visor: true,
    headphones: false,
    crop: true,
    chain: true,
    skirt: true,
    sunHat: false,
    catEars: false,
  },
  {
    id: 'sporty',
    skin: new Color3(0.9, 0.74, 0.6),
    top: new Color3(0.2, 0.75, 0.95),
    bottom: new Color3(0.15, 0.35, 0.7),
    accent: new Color3(0.3, 0.85, 1),
    shoe: new Color3(0.2, 0.85, 0.95),
    hair: 'bob',
    hairColor: new Color3(0.25, 0.55, 0.95),
    visor: false,
    headphones: false,
    crop: true,
    chain: false,
    skirt: false,
    sunHat: false,
    catEars: false,
  },
  {
    id: 'hipster',
    skin: new Color3(0.86, 0.68, 0.52),
    top: new Color3(0.95, 0.55, 0.25),
    bottom: new Color3(0.18, 0.22, 0.34),
    accent: new Color3(0.15, 0.15, 0.18),
    shoe: new Color3(0.92, 0.9, 0.82),
    hair: 'cap',
    hairColor: new Color3(0.16, 0.1, 0.06),
    visor: true,
    headphones: false,
    crop: false,
    chain: false,
    skirt: false,
    sunHat: false,
    catEars: false,
  },
  {
    id: 'kawaii',
    skin: new Color3(0.98, 0.84, 0.76),
    top: new Color3(1, 0.45, 0.75),
    bottom: new Color3(0.55, 0.25, 0.7),
    accent: new Color3(1, 0.55, 0.85),
    shoe: new Color3(1, 0.55, 0.8),
    hair: 'bob',
    hairColor: new Color3(0.95, 0.4, 0.7),
    visor: false,
    headphones: true,
    crop: true,
    chain: false,
    skirt: true,
    sunHat: false,
    catEars: true,
  },
  {
    id: 'sunset',
    skin: new Color3(0.95, 0.78, 0.62),
    top: new Color3(1, 0.78, 0.25),
    bottom: new Color3(1, 0.62, 0.3),
    accent: new Color3(1, 0.45, 0.2),
    shoe: new Color3(1, 0.7, 0.35),
    hair: 'bob',
    hairColor: new Color3(0.55, 0.28, 0.12),
    visor: true,
    headphones: false,
    crop: true,
    chain: false,
    skirt: false,
    sunHat: true,
    catEars: false,
  },
  {
    id: 'summer',
    skin: new Color3(0.93, 0.76, 0.6),
    top: new Color3(0.08, 0.08, 0.1),
    bottom: new Color3(0.95, 0.85, 0.2),
    accent: new Color3(0.2, 0.85, 0.55),
    shoe: new Color3(0.15, 0.8, 0.45),
    hair: 'fade',
    hairColor: new Color3(0.92, 0.78, 0.35),
    visor: true,
    headphones: false,
    crop: false,
    chain: false,
    skirt: false,
    sunHat: false,
    catEars: false,
  },
  {
    id: 'dj',
    skin: new Color3(0.84, 0.66, 0.5),
    top: new Color3(0.06, 0.06, 0.09),
    bottom: new Color3(0.07, 0.08, 0.12),
    accent: new Color3(0.15, 0.9, 0.95),
    shoe: new Color3(0.1, 0.85, 0.9),
    hair: 'cap',
    hairColor: new Color3(0.9, 0.85, 0.55),
    visor: true,
    headphones: true,
    crop: false,
    chain: false,
    skirt: false,
    sunHat: false,
    catEars: false,
  },
];

export function outfitById(id: OutfitId): Outfit {
  return OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
}

export interface CharacterModel {
  root: TransformNode;
  handR: TransformNode;
  handL: TransformNode;
  body: Mesh;
  outfit: Outfit;
  nameplate?: Mesh;
  shadow?: Mesh;
  ripple?: Mesh;
  decor: GiftDecor;
}

function excludeGlow(scene: Scene, mesh: Mesh): void {
  const glow = (scene.metadata as { glow?: GlowLayer } | null)?.glow;
  glow?.addExcludedMesh(mesh);
}

function makeNameplate(scene: Scene, id: string, name: string, parent: TransformNode): Mesh {
  const plane = MeshBuilder.CreatePlane(`name-${id}`, { width: 0.9, height: 0.22 }, scene);
  plane.parent = parent;
  plane.position.y = 1.95;
  plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
  const tex = new DynamicTexture(`nameTex-${id}`, { width: 256, height: 64 }, scene, false);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(8, 4, 18, 0.78)';
  ctx.fillRect(8, 8, 240, 48);
  ctx.strokeStyle = '#ff7ad1';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 34);
  tex.update(true);
  const mat = new StandardMaterial(`nameMat-${id}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveColor = Color3.White();
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  mat.backFaceCulling = false;
  mat.disableLighting = true;
  plane.material = mat;
  excludeGlow(scene, plane);
  return plane;
}

function makeAvatar(scene: Scene, id: string, name: string, url: string | undefined, parent: TransformNode): Mesh {
  const disc = MeshBuilder.CreateDisc(`avatar-${id}`, { radius: 0.16, tessellation: 24 }, scene);
  disc.parent = parent;
  disc.position.y = 2.28;
  disc.billboardMode = Mesh.BILLBOARDMODE_ALL;
  const tex = new DynamicTexture(`avatarTex-${id}`, { width: 128, height: 128 }, scene, false);
  tex.hasAlpha = true;
  const paintLetter = () => {
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#2a1038';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff7ad1';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((name.trim()[0] || '?').toUpperCase(), 64, 68);
    tex.update(true);
  };
  paintLetter();
  if (url) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ctx = tex.getContext() as CanvasRenderingContext2D;
      ctx.clearRect(0, 0, 128, 128);
      ctx.save();
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, 4, 4, 120, 120);
      ctx.restore();
      ctx.strokeStyle = '#ff7ad1';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.stroke();
      tex.update(true);
    };
    img.onerror = () => paintLetter();
    img.src = url;
  }
  const mat = new StandardMaterial(`avatarMat-${id}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = Color3.White();
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  disc.material = mat;
  excludeGlow(scene, disc);
  return disc;
}

const SPRITE_HEIGHT = 1.85;

export function buildCharacter(
  scene: Scene,
  id: string,
  outfit: Outfit,
  name?: string,
  skinId = 'a',
  avatarUrl?: string,
): CharacterModel {
  const skin = memeSkin(skinId);
  const root = new TransformNode(`char-${id}`, scene);

  const height = SPRITE_HEIGHT;
  const width = height * (skin.w / skin.h);
  // Frames are 2x upscaled; mipmaps plus anisotropy minify them without shimmer.
  const tex = new DynamicTexture(
    `meme-${id}`,
    { width: skin.w, height: skin.h },
    scene,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  tex.hasAlpha = true;
  tex.anisotropicFilteringLevel = 8;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, skin.w, skin.h);
  ctx.drawImage(skin.frames[0], 0, 0);
  tex.update(true);

  const body = MeshBuilder.CreatePlane(`sprite-${id}`, { width, height }, scene);
  body.parent = root;
  body.position.y = height / 2;
  body.billboardMode = Mesh.BILLBOARDMODE_Y;
  const mat = new StandardMaterial(`spriteMat-${id}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  // A touch above 1 so sprites read brighter than the graded, darker club around them.
  mat.emissiveColor = new Color3(1.25, 1.25, 1.25);
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
  mat.alphaCutOff = 0.08;
  mat.backFaceCulling = false;
  mat.disableLighting = true;
  mat.fogEnabled = false;
  body.material = mat;
  body.alphaIndex = 10;
  excludeGlow(scene, body);
  body.metadata = {
    frames: skin.frames,
    fps: skin.fps,
    w: skin.w,
    h: skin.h,
    frame: 0,
    acc: 0,
    tex,
    restY: height / 2,
  };

  const handR = new TransformNode(`handR-${id}`, scene);
  handR.parent = body;
  handR.position = new Vector3(width * 0.32, 0.02, 0.06);
  const handL = new TransformNode(`handL-${id}`, scene);
  handL.parent = body;
  handL.position = new Vector3(-width * 0.32, 0.02, 0.06);

  const shadow = MeshBuilder.CreateDisc(`shadow-${id}`, { radius: 0.32, tessellation: 16 }, scene);
  shadow.parent = root;
  shadow.rotation.x = Math.PI / 2;
  shadow.position.y = 0.02;
  const shadowMat = new StandardMaterial(`shadowMat-${id}`, scene);
  shadowMat.diffuseColor = Color3.Black();
  shadowMat.emissiveColor = Color3.Black();
  shadowMat.alpha = 0.35;
  shadowMat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  shadow.material = shadowMat;
  excludeGlow(scene, shadow);

  const ripple = MeshBuilder.CreateTorus(`ripple-${id}`, { diameter: 0.95, thickness: 0.05, tessellation: 28 }, scene);
  ripple.parent = root;
  ripple.position.y = 0.04;
  const rippleMat = new StandardMaterial(`rippleMat-${id}`, scene);
  rippleMat.diffuseColor = Color3.Black();
  rippleMat.emissiveColor = new Color3(0.85, 1, 1);
  rippleMat.disableLighting = true;
  rippleMat.alpha = 0.75;
  ripple.material = rippleMat;
  ripple.setEnabled(false);

  let nameplate: Mesh | undefined;
  if (name && name !== 'Guest' && name !== 'DJ') {
    nameplate = makeNameplate(scene, id, name, root);
    makeAvatar(scene, id, name, avatarUrl, root);
  }

  return {
    root,
    handR,
    handL,
    body,
    outfit,
    nameplate,
    shadow,
    ripple,
    decor: new GiftDecor(scene, id, body, root, width),
  };
}
