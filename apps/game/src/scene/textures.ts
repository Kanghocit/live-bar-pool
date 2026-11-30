import { DynamicTexture, Scene, Texture } from '@babylonjs/core';

function ctx2d(tex: DynamicTexture): CanvasRenderingContext2D {
  return tex.getContext() as CanvasRenderingContext2D;
}

function finish(tex: DynamicTexture, wrap = false): DynamicTexture {
  tex.hasAlpha = false;
  if (wrap) {
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    tex.wrapV = Texture.WRAP_ADDRESSMODE;
  }
  tex.update(false);
  return tex;
}

/** Dark tiled rooftop deck. */
export function makeDeckTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('deckTex', { width: 256, height: 256 }, scene, false);
  const ctx = ctx2d(tex);
  ctx.fillStyle = '#100c1c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#241832';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(90, 40, 120, 0.18)';
  for (let y = 4; y < 256; y += 32) {
    for (let x = 4; x < 256; x += 32) {
      ctx.fillRect(x, y, 24, 24);
    }
  }
  return finish(tex, true);
}

/** Caustic-like pool surface. Scroll UVs; no per-frame redraw. */
export function makeWaterTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('waterTex', { width: 256, height: 256 }, scene, false);
  const ctx = ctx2d(tex);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#063a66');
  g.addColorStop(1, '#021426');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    const x = (i * 67) % 256;
    const y = (i * 41) % 256;
    const rad = 18 + (i % 5) * 8;
    const blob = ctx.createRadialGradient(x, y, 2, x, y, rad);
    blob.addColorStop(0, 'rgba(170, 255, 255, 0.55)');
    blob.addColorStop(0.45, 'rgba(20, 180, 255, 0.22)');
    blob.addColorStop(1, 'rgba(0, 40, 80, 0)');
    ctx.fillStyle = blob;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 0.55, i * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(180, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 20; y < 256; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) {
      ctx.lineTo(x, y + Math.sin(x * 0.08 + y) * 4);
    }
    ctx.stroke();
  }
  return finish(tex, true);
}

/** Dark metal tiles with a neon grid. Pulse the material, not the canvas. */
const FLOOR_W = 768;
const FLOOR_H = 384;
const FLOOR_COLS = 6;
const FLOOR_ROWS = 3;

/** Wide bar-floor tiles. Six big squares across, three deep. */
export function makeDancefloorTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('floorTex', { width: FLOOR_W, height: FLOOR_H }, scene, false);
  paintDancefloor(tex, 0, 0);
  return finish(tex, false);
}

export function paintDancefloor(tex: DynamicTexture, phase: number, kick: number): void {
  const ctx = ctx2d(tex);
  ctx.fillStyle = '#090712';
  ctx.fillRect(0, 0, FLOOR_W, FLOOR_H);
  const cw = FLOOR_W / FLOOR_COLS;
  const ch = FLOOR_H / FLOOR_ROWS;
  const gap = 10;
  for (let y = 0; y < FLOOR_ROWS; y++) {
    for (let x = 0; x < FLOOR_COLS; x++) {
      const wave = Math.sin(phase * Math.PI * 2 + x * 0.85 + y * 1.4);
      const pink = (x + y) % 2 === 0;
      const on = wave > 0.05 || (pink && kick > 0.55);
      ctx.fillStyle = on ? (pink ? '#ff2f9a' : '#19e7ff') : pink ? '#24101c' : '#0e1c28';
      ctx.fillRect(x * cw + gap, y * ch + gap, cw - gap * 2, ch - gap * 2);
      ctx.strokeStyle = on ? '#fff4ea' : pink ? '#6a3058' : '#1d4e5c';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * cw + gap + 3, y * ch + gap + 3, cw - gap * 2 - 6, ch - gap * 2 - 6);
    }
  }
  tex.update(false);
}

export function makeSkyTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('skyTex', { width: 512, height: 512 }, scene, false);
  const ctx = ctx2d(tex);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#070414');
  g.addColorStop(0.45, '#1a0b33');
  g.addColorStop(0.72, '#5a2468');
  g.addColorStop(0.86, '#c4554a');
  g.addColorStop(1, '#ffb15a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#fff6d8';
  for (let i = 0; i < 70; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 300;
    const s = i % 5 === 0 ? 2.2 : 1.1;
    ctx.globalAlpha = 0.35 + (i % 4) * 0.15;
    ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;
  return finish(tex, false);
}

export function makeSkylineTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('skylineTex', { width: 128, height: 256 }, scene, false);
  const ctx = ctx2d(tex);
  ctx.fillStyle = '#07060e';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 8; y < 248; y += 14) {
    for (let x = 8; x < 120; x += 12) {
      const lit = (x * 3 + y * 7) % 11 > 4;
      ctx.fillStyle = lit ? (x % 24 === 8 ? '#ffd27a' : '#7ecbff') : '#161222';
      ctx.globalAlpha = lit ? 0.9 : 1;
      ctx.fillRect(x, y, 6, 8);
    }
  }
  ctx.globalAlpha = 1;
  return finish(tex, false);
}

export function makeNeonSignTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('signTex', { width: 512, height: 128 }, scene, false);
  const ctx = ctx2d(tex);
  ctx.fillStyle = '#120816';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#12e8ff';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.strokeStyle = '#ff2e97';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 484, 100);
  ctx.fillStyle = '#9ffcff';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POOL CLUB', 256, 58);
  ctx.fillStyle = '#ff8ad4';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('ROOFTOP  ·  OPEN LATE', 256, 98);
  return finish(tex, false);
}

/** Bar front: glossy black lacquer, gold fluting, gold script badge in the middle. */
export function makeCounterFrontTexture(scene: Scene): DynamicTexture {
  const w = 1024;
  const h = 128;
  const tex = new DynamicTexture('counterFrontTex', { width: w, height: h }, scene, true);
  const ctx = ctx2d(tex);
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#1b1424');
  base.addColorStop(0.5, '#0a0710');
  base.addColorStop(1, '#16101e');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let x = 12; x < w; x += 28) {
    const g = ctx.createLinearGradient(x, 0, x + 6, 0);
    g.addColorStop(0, 'rgba(255, 214, 120, 0.05)');
    g.addColorStop(0.5, 'rgba(255, 214, 120, 0.55)');
    g.addColorStop(1, 'rgba(255, 214, 120, 0.05)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 10, 6, h - 20);
  }
  ctx.fillStyle = '#e8c06a';
  ctx.fillRect(0, 0, w, 5);
  ctx.fillRect(0, h - 5, w, 5);
  const bw = 300;
  ctx.fillStyle = '#0a0710';
  ctx.fillRect((w - bw) / 2, 14, bw, h - 28);
  ctx.strokeStyle = '#e8c06a';
  ctx.lineWidth = 3;
  ctx.strokeRect((w - bw) / 2 + 6, 20, bw - 12, h - 40);
  const gold = ctx.createLinearGradient(0, 30, 0, 100);
  gold.addColorStop(0, '#fff2c2');
  gold.addColorStop(0.5, '#e2b04d');
  gold.addColorStop(1, '#a8761f');
  ctx.fillStyle = gold;
  ctx.font = 'italic bold 52px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Neon Pool', w / 2, h / 2 + 2);
  return finish(tex, false);
}

/** Back-lit amber onyx panel behind the bottles. */
export function makeOnyxTexture(scene: Scene): DynamicTexture {
  const s = 512;
  const tex = new DynamicTexture('onyxTex', { width: s, height: s / 2 }, scene, true);
  const ctx = ctx2d(tex);
  const g = ctx.createRadialGradient(s / 2, s / 4, 20, s / 2, s / 4, s / 1.6);
  g.addColorStop(0, '#ffcf7a');
  g.addColorStop(0.45, '#c9772a');
  g.addColorStop(1, '#2a1208');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s / 2);
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#fff1d0';
  for (let i = 0; i < 26; i++) {
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y = (i * 37) % (s / 2);
    ctx.moveTo(0, y);
    for (let x = 0; x <= s; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.015 + i) * 14 + Math.cos(x * 0.04 + i * 2) * 5);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return finish(tex, false);
}

/** Throttled LED equalizer. Call at ~15 Hz. */
export function paintEqualizer(tex: DynamicTexture, phase: number, kick: number): void {
  const ctx = ctx2d(tex);
  const w = 256;
  const h = 128;
  ctx.fillStyle = '#070014';
  ctx.fillRect(0, 0, w, h);
  const bars = 22;
  const gap = 3;
  const bw = (w - 16 - gap * bars) / bars;
  for (let i = 0; i < bars; i++) {
    const wave = 0.22 + 0.78 * Math.abs(Math.sin(phase * 1.7 + i * 0.62));
    const low = i < 3 ? kick * 0.38 : i > 17 ? kick * 0.12 : 0;
    const bh = Math.min(h - 14, (wave + low) * (h - 18));
    const x = 8 + i * (bw + gap);
    const grad = ctx.createLinearGradient(0, h, 0, h - bh);
    grad.addColorStop(0, '#12e8ff');
    grad.addColorStop(0.55, '#7b2fff');
    grad.addColorStop(1, '#ff2e97');
    ctx.fillStyle = grad;
    ctx.fillRect(x, h - 8 - bh, bw, bh);
  }
  tex.update(false);
}

export function makeEqualizerTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('eqTex', { width: 256, height: 128 }, scene, false);
  paintEqualizer(tex, 0, 0);
  return tex;
}
