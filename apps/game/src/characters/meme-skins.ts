import { DynamicTexture, Mesh } from "@babylonjs/core";

export interface MemeSkin {
  id: string;
  w: number;
  h: number;
  fps: number;
  frames: HTMLCanvasElement[];
}

export interface SpriteClip {
  frames: HTMLCanvasElement[];
  fps: number;
  w: number;
  h: number;
  frame: number;
  acc: number;
  tex: DynamicTexture;
  restY: number;
}

interface SkinMeta {
  id: string;
  frames: number;
  w: number;
  h: number;
  fps: number;
  prefix: string;
}

const cache = new Map<string, MemeSkin>();

export const DJ_SKIN = "hanhan_video_dance";

type Rgb = [number, number, number];

/** Same Hanhan dance, different shirt / shorts / hat. Face and panda ears stay. */
const HANHAN_LOOKS: { id: string; shirt: Rgb; shorts: Rgb; hat?: Rgb }[] = [
  { id: "hanhan_cyan", shirt: [40, 200, 230], shorts: [25, 55, 130] },
  {
    id: "hanhan_pink",
    shirt: [255, 90, 170],
    shorts: [220, 40, 90],
    hat: [255, 150, 190],
  },
  {
    id: "hanhan_gold",
    shirt: [32, 32, 38],
    shorts: [230, 180, 50],
    hat: [240, 190, 70],
  },
  { id: "hanhan_lime", shirt: [90, 220, 80], shorts: [30, 40, 35] },
  { id: "hanhan_violet", shirt: [150, 80, 230], shorts: [255, 50, 90] },
  {
    id: "hanhan_ice",
    shirt: [180, 240, 255],
    shorts: [40, 80, 140],
    hat: [200, 230, 255],
  },
];

export const GUEST_SKINS = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "g",
  "h",
  "j",
  "k",
  "mushroom_dance_01",
  "mushroom_dance_15",
  "mushroom_magic_02",
  ...HANHAN_LOOKS.map((look) => look.id),
];

/** Same viewer always gets the same pack from your sprite set. */
export function pickGuestSkin(userKey: string): string {
  let h = 2166136261;
  for (let i = 0; i < userKey.length; i++) {
    h ^= userKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return GUEST_SKINS[(h >>> 0) % GUEST_SKINS.length];
}

/** Next look in the guest list. Each "đổi nv" steps one pack forward. */
export function nextGuestSkin(current?: string): string {
  const i = current ? GUEST_SKINS.indexOf(current) : -1;
  return GUEST_SKINS[(i + 1) % GUEST_SKINS.length];
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`sprite ${url}`));
    img.src = url;
  });
}

/** Same near-black key the live-bar overlay uses. */
function keyBlack(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d")!;
  // Same clarity boost live-bar applies when drawing sprites.
  ctx.filter = "contrast(1.22) saturate(1.6) brightness(1.04)";
  ctx.drawImage(img, 0, 0);
  ctx.filter = "none";
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  let hasAlpha = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) {
      hasAlpha = true;
      break;
    }
  }
  if (!hasAlpha) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 28 && data[i + 1] < 28 && data[i + 2] < 28) data[i + 3] = 0;
    }
    ctx.putImageData(image, 0, 0);
  }
  return upscaled(outlined(canvas));
}

/** 2x with high-quality smoothing so mipmapped minification keeps edges clean. */
function upscaled(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width * 2;
  out.height = src.height * 2;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

/** Sticker look: a thin dark outline so characters separate from the busy neon backdrop. */
function outlined(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d")!;
  const r = Math.max(2, Math.round(src.width / 90));
  const steps = 12;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ctx.drawImage(src, Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "rgba(10, 6, 18, 0.95)";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(src, 0, 0);
  return out;
}

function rgbToHsv(
  r: number,
  g: number,
  b: number,
): { h: number; s: number; v: number } {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function shade(target: Rgb, lum: number): Rgb {
  const k = 0.28 + 0.72 * lum;
  return [
    Math.max(0, Math.min(255, Math.round(target[0] * k))),
    Math.max(0, Math.min(255, Math.round(target[1] * k))),
    Math.max(0, Math.min(255, Math.round(target[2] * k))),
  ];
}

/** Recolor Hanhan clothes only: skip white face, blush, black ears / legs. */
function recolorHanhan(
  frames: HTMLCanvasElement[],
  look: (typeof HANHAN_LOOKS)[number],
): HTMLCanvasElement[] {
  return frames.map((src) => {
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    const image = ctx.getImageData(0, 0, out.width, out.height);
    const data = image.data;
    const h = out.height;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      if (data[i + 3] < 20) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const { h: hue, s, v } = rgbToHsv(r, g, b);
      const yn = Math.floor(p / out.width) / h;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (v < 0.16) continue;
      if (v > 0.75 && s < 0.32) continue;
      if (s > 0.35 && (hue < 18 || hue > 330) && yn < 0.45 && v > 0.55)
        continue;
      if (
        look.hat &&
        hue >= 18 &&
        hue <= 55 &&
        s > 0.4 &&
        yn < 0.5 &&
        v > 0.28
      ) {
        const c = shade(look.hat, lum);
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        continue;
      }
      if ((hue < 18 || hue > 340) && s > 0.45 && yn > 0.48) {
        const c = shade(look.shorts, lum);
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        continue;
      }
      const shirtish =
        hue >= 170 &&
        hue <= 250 &&
        s >= 0.05 &&
        s <= 0.7 &&
        v >= 0.18 &&
        v <= 0.7;
      const grayBody = s < 0.22 && v >= 0.22 && v <= 0.65 && yn > 0.28;
      if (shirtish || grayBody) {
        const c = shade(look.shirt, lum);
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
      }
    }
    ctx.putImageData(image, 0, 0);
    return out;
  });
}

async function loadSkin(meta: SkinMeta): Promise<void> {
  const frames: HTMLCanvasElement[] = [];
  for (let i = 0; i < meta.frames; i++) {
    const num = String(i).padStart(3, "0");
    const img = await loadImage(`${meta.prefix}/${num}.png`);
    frames.push(keyBlack(img));
  }
  cache.set(meta.id, {
    id: meta.id,
    w: frames[0]?.width || meta.w,
    h: frames[0]?.height || meta.h,
    fps: meta.fps || 10,
    frames,
  });
}

export async function preloadMemeSkins(): Promise<void> {
  const res = await fetch("/characters/manifest.json");
  if (!res.ok) throw new Error("character manifest missing");
  const manifest = (await res.json()) as { skins: SkinMeta[] };
  await Promise.all(manifest.skins.map((skin) => loadSkin(skin)));
  const hanhan = cache.get(DJ_SKIN);
  if (hanhan) {
    for (const look of HANHAN_LOOKS) {
      cache.set(look.id, {
        ...hanhan,
        id: look.id,
        frames: recolorHanhan(hanhan.frames, look),
      });
    }
  }
}

export function memeSkin(id: string): MemeSkin {
  const skin = cache.get(id) ?? cache.get(GUEST_SKINS[0]);
  if (!skin) throw new Error("meme skins are not loaded");
  return skin;
}

export function advanceSprite(body: Mesh, dt: number): void {
  const clip = body.metadata as SpriteClip | null;
  if (!clip || clip.frames.length < 2) return;
  clip.acc += dt;
  const step = 1 / clip.fps;
  if (clip.acc < step) return;
  clip.acc %= step;
  clip.frame = (clip.frame + 1) % clip.frames.length;
  const ctx = clip.tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, clip.w, clip.h);
  ctx.drawImage(clip.frames[clip.frame], 0, 0);
  clip.tex.update(true);
}
