import {
  Color3,
  Color4,
  DynamicTexture,
  GlowLayer,
  Material,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  Scene,
  StandardMaterial,
  Texture,
  Vector3,
} from '@babylonjs/core';
import {
  OUTFITS,
  buildCharacter,
  outfitById,
  type CharacterModel,
  type OutfitId,
} from './character-builder';
import { getClubBeat } from '../scene/lighting-rig';
import { SUNBEDS, sunbedSpot } from '../scene/layout';
import { advanceSprite, DJ_SKIN, nextGuestSkin, pickGuestSkin, type SpriteClip } from './meme-skins';

export type CharState =
  | 'idle'
  | 'walk'
  | 'dance'
  | 'jump'
  | 'swim'
  | 'celebrate'
  | 'dj'
  | 'aim'
  | 'slide'
  | 'dive'
  /** Lying on a sun lounger. */
  | 'rest';

/** World height of the pool surface. Sprite parts below it are hidden by the water plane. */
export const WATER_Y = 0.05;

export interface CharacterAgent {
  id: string;
  root: CharacterModel['root'];
  body: CharacterModel['body'];
  rig: CharacterModel;
  handR: CharacterModel['handR'];
  handL: CharacterModel['handL'];
  state: CharState;
  name: string;
  color: CharacterModel['outfit']['accent'];
  target: Vector3;
  stateUntil: number;
  pinned: boolean;
  groove: number;
  area: Area;
  /** Index into SUNBEDS while lying on one, else -1. */
  bed: number;
  /** Diamonds this viewer gave this session; decides who keeps a lounger when all are taken. */
  gifted: number;
  /** Current meme pack id, so "đổi nv" can step to the next look. */
  skinId: string;
  update: (dt: number, now: number) => void;
  setState: (s: CharState, ms?: number) => void;
  dispose: () => void;
}

interface Zone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Where a character lives: bar light floor, walkway around the pool, in the water, or on a lounger. */
export type Area = 'bar' | 'deck' | 'water' | 'lounge';

const AREA_Y: Record<Area, number> = { bar: 0.445, deck: 0.22, water: WATER_Y, lounge: SUNBEDS[0].top };

const AREA_ZONES: Record<Area, Zone[]> = {
  /** Light floor either side of the purple podium; the lane in front stays clear so the shooter is seen. */
  bar: [
    { minX: -5.4, maxX: -2.0, minZ: -3.9, maxZ: -1.5 },
    { minX: 2.0, maxX: 5.4, minZ: -3.9, maxZ: -1.5 },
  ],
  /** Side decks and the near apron around the pool. */
  deck: [
    { minX: -7.5, maxX: -5.9, minZ: 3.1, maxZ: 6.8 },
    { minX: 5.9, maxX: 7.5, minZ: 3.1, maxZ: 6.8 },
    { minX: -3.0, maxX: 3.0, minZ: 7.7, maxZ: 8.5 },
  ],
  water: [{ minX: -4.4, maxX: 4.4, minZ: 3.4, maxZ: 6.6 }],
  /** Loungers are fixed spots (SUNBEDS); roaming there falls back to the near apron. */
  lounge: [{ minX: -3.0, maxX: 3.0, minZ: 7.7, maxZ: 8.5 }],
};

function roamPoint(area: Area = 'deck'): Vector3 {
  const zones = AREA_ZONES[area];
  const zone = zones[Math.floor(Math.random() * zones.length)];
  return new Vector3(
    zone.minX + Math.random() * (zone.maxX - zone.minX),
    AREA_Y[area],
    zone.minZ + Math.random() * (zone.maxZ - zone.minZ),
  );
}

const AMBIENT_AREAS: Area[] = ['bar', 'lounge', 'water', 'bar', 'deck', 'lounge'];

const DECK_TOP = AREA_Y.deck;
const BAR_TOP = AREA_Y.bar;

interface Leg {
  to: Vector3;
  state: CharState;
  /** Units per second. */
  speed: number;
  /** Peak height of a jump arc over this leg. */
  hop?: number;
  splash?: boolean;
}

/** Rounded white speech bubble with a tail, up to two lines of chat text. */
function makeBubble(scene: Scene, id: string, text: string): Mesh {
  const W = 512;
  const H = 168;
  const tex = new DynamicTexture(`bubbleTex-${id}-${Date.now()}`, { width: W, height: H }, scene, false);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, W, H);
  ctx.font = 'bold 40px sans-serif';
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > W - 70 && line) {
      lines.push(line);
      line = word;
      if (lines.length === 2) break;
    } else line = next;
  }
  if (lines.length < 2 && line) lines.push(line);
  if (lines.length === 2 && words.join(' ').length > lines.join(' ').length) lines[1] = `${lines[1].slice(0, 22)}…`;
  const boxH = 40 + lines.length * 42;
  const top = H - boxH - 26;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = '#ff7ad1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(12, top, W - 24, boxH, 26);
  ctx.moveTo(W / 2 - 16, top + boxH);
  ctx.lineTo(W / 2, H - 6);
  ctx.lineTo(W / 2 + 16, top + boxH);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1b1030';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + 40 + i * 42));
  tex.update(true);
  // Sized for the wide shot: ~3 units wide is still only ~110 px on a 1080 frame.
  const plane = MeshBuilder.CreatePlane(`bubble-${id}`, { width: 3.1, height: 3.1 * (H / W) }, scene);
  plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
  const mat = new StandardMaterial(`bubbleMat-${id}`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.emissiveColor = Color3.White();
  mat.diffuseColor = Color3.Black();
  mat.useAlphaFromDiffuseTexture = true;
  mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
  mat.backFaceCulling = false;
  mat.disableLighting = true;
  plane.material = mat;
  plane.alphaIndex = 20;
  (scene.metadata as { glow?: GlowLayer } | null)?.glow?.addExcludedMesh(plane);
  return plane;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

let splashTexture: Texture | null = null;

function splash(scene: Scene, at: Vector3): void {
  if (!splashTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    splashTexture = new Texture('data:areaSplash', scene, false, true, Texture.BILINEAR_SAMPLINGMODE, undefined, undefined, c.toDataURL());
  }
  const ps = new ParticleSystem('areaSplash', 60, scene);
  ps.particleTexture = splashTexture;
  ps.emitter = at.clone();
  ps.color1 = new Color4(0.6, 0.95, 1, 1);
  ps.color2 = new Color4(0.3, 0.8, 1, 0.9);
  ps.colorDead = new Color4(0.2, 0.5, 1, 0);
  ps.minSize = 0.1;
  ps.maxSize = 0.32;
  ps.minLifeTime = 0.3;
  ps.maxLifeTime = 0.8;
  ps.manualEmitCount = 60;
  ps.gravity = new Vector3(0, -7, 0);
  ps.direction1 = new Vector3(-1.2, 3, -1.2);
  ps.direction2 = new Vector3(1.2, 4.5, 1.2);
  ps.minEmitPower = 1.5;
  ps.maxEmitPower = 3.5;
  ps.targetStopDuration = 0.3;
  ps.disposeOnStop = true;
  ps.start();
}

function wrapPi(d: number): number {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function applyPose(agent: CharacterAgent, dt: number, now: number): void {
  const t = now / 1000;
  const kick = getClubBeat().kick;
  const body = agent.body;
  const rest = (body.metadata as SpriteClip | null)?.restY ?? 0.85;
  // A lying character holds one frame; many meme loops are jumping or dancing.
  if (agent.state !== 'rest') advanceSprite(body, dt);
  body.scaling.set(1, 1, 1);
  body.position.y = rest;
  body.position.z = 0;
  body.rotation.x = 0;
  body.rotation.z = 0;
  const inWater = agent.state === 'swim';
  agent.rig.shadow?.setEnabled(!inWater && agent.state !== 'dive');
  const ripple = agent.rig.ripple;
  if (ripple) {
    ripple.setEnabled(inWater);
    if (inWater) {
      ripple.position.y = WATER_Y + 0.02 - agent.root.position.y;
      const pulse = 1 + 0.18 * Math.sin(t * 5);
      ripple.scaling.set(pulse, 1, pulse);
    }
  }

  if (agent.state === 'aim') return;

  if (agent.state === 'rest') {
    // Lean back along the lounger toward its backrest (away from the camera), feet at the near end.
    // Sitting back on the cushion with a slight lean. From the high camera a deeper recline
    // hides the character behind the backrest.
    const tilt = 0.22;
    const s = 0.86;
    body.scaling.setAll(s);
    body.rotation.x = -tilt;
    body.position.y = rest * s * Math.cos(tilt) - 0.14 + Math.sin(t * 1.4) * 0.01;
    return;
  }

  if (agent.state === 'slide') {
    body.scaling.set(1.08, 0.86, 1);
    body.position.y = rest * 0.86;
  } else if (agent.state === 'dive') {
    body.scaling.set(0.86, 1.14, 1);
  } else if (agent.state === 'walk') {
    body.position.y = rest + Math.abs(Math.sin(t * 8)) * 0.05;
  } else if (agent.state === 'dance' || agent.state === 'celebrate') {
    body.position.y = rest + kick * 0.06;
  } else if (agent.state === 'jump') {
    body.position.y = rest + Math.abs(Math.sin(t * 7)) * 0.22;
  } else if (agent.state === 'swim') {
    // Swimmers sit near the camera, so they read big; keep only head and shoulders, a bit smaller.
    body.scaling.setAll(0.82);
    body.position.y = rest * 0.18 + Math.sin(t * 3) * 0.04;
  } else if (agent.state === 'dj') {
    body.position.y = rest + kick * 0.04;
  } else {
    body.position.y = rest + Math.sin(t * 1.8) * 0.015;
  }
}

export class SpawnManager {
  private scene: Scene;
  private agents = new Map<string, CharacterAgent>();
  readonly minCap: number;
  readonly maxCap: number;

  constructor(scene: Scene, minCap = 5, maxCap = 10) {
    this.scene = scene;
    this.minCap = minCap;
    this.maxCap = maxCap;
  }

  get count(): number {
    return this.agents.size;
  }

  get(id: string): CharacterAgent | undefined {
    return this.agents.get(id);
  }

  list(): CharacterAgent[] {
    return [...this.agents.values()];
  }

  ensureAmbient(count = this.minCap): void {
    while (this.agents.size < Math.min(count, this.maxCap)) {
      const n = this.agents.size;
      const agent = this.spawn(`ambient-${n}`);
      if (agent) this.moveTo(agent, AMBIENT_AREAS[n % AMBIENT_AREAS.length]);
    }
  }

  /**
   * Put a viewer in an area, creating them on first use. Same userId keeps one character.
   * An existing viewer switching areas walks / swims / jumps there instead of teleporting.
   */
  placeViewer(userKey: string, name: string, area: Area, avatar?: string): CharacterAgent | null {
    const id = `viewer-${userKey}`;
    const existing = this.agents.get(id);
    if (existing) {
      if (existing.pinned || existing === this.djViewer) return existing;
      if (existing.area !== area) {
        void this.travel(existing, area);
        return existing;
      }
    }
    const agent = this.spawn(id, name, undefined, avatar);
    if (!agent) return null;
    if (!existing) this.moveTo(agent, area);
    if (agent.area !== 'lounge') agent.setState(area === 'water' ? 'swim' : area === 'bar' ? 'dance' : 'celebrate', 2400);
    return agent;
  }

  /**
   * Route between areas. The far walkway (z 2.15) links to the bar across the dark gap; the near
   * walkway (z 7.9) links to the loungers; the side decks join the two around the pool.
   */
  private async travel(agent: CharacterAgent, to: Area): Promise<void> {
    const from = agent.area;
    const pos = agent.root.position;
    const x = Math.max(-4, Math.min(4, pos.x));
    const sideX = pos.x < 0 ? -6.4 : 6.4;
    const FAR_Z = 2.15;
    const NEAR_Z = 7.9;
    const legs: Leg[] = [];
    let side: 'far' | 'near';

    if (from === 'water') {
      side = pos.z > 5 ? 'near' : 'far';
      const rimZ = side === 'near' ? 6.95 : 3.05;
      legs.push({ to: new Vector3(x, WATER_Y, rimZ), state: 'swim', speed: 0.9 });
      legs.push({ to: new Vector3(x, DECK_TOP, side === 'near' ? NEAR_Z : FAR_Z), state: 'jump', speed: 1.6, hop: 0.55 });
    } else if (from === 'lounge') {
      side = 'near';
      const bedX = pos.x;
      this.releaseBed(agent);
      legs.push({ to: new Vector3(bedX, DECK_TOP, 8.6), state: 'jump', speed: 1.6, hop: 0.3 });
      legs.push({ to: new Vector3(x, DECK_TOP, NEAR_Z), state: 'walk', speed: 1.6 });
    } else if (from === 'deck') {
      side = pos.z > 5 ? 'near' : 'far';
      const laneX = Math.abs(pos.x) > 5.5 ? pos.x : x;
      legs.push({ to: new Vector3(laneX, DECK_TOP, side === 'near' ? NEAR_Z : FAR_Z), state: 'walk', speed: 1.6 });
      legs.push({ to: new Vector3(x, DECK_TOP, side === 'near' ? NEAR_Z : FAR_Z), state: 'walk', speed: 1.6 });
    } else {
      side = 'far';
      legs.push({ to: new Vector3(x, BAR_TOP, -1.35), state: 'walk', speed: 1.6 });
      legs.push({ to: new Vector3(x, 0.02, -0.6), state: 'jump', speed: 1.8, hop: 0.35 });
      legs.push({ to: new Vector3(x, 0.02, 1.4), state: 'walk', speed: 1.6 });
      legs.push({ to: new Vector3(x, DECK_TOP, FAR_Z), state: 'jump', speed: 1.8, hop: 0.3 });
    }

    const swapSide = (target: 'far' | 'near') => {
      if (side === target) return;
      const fromZ = side === 'near' ? NEAR_Z : FAR_Z;
      const toZ = target === 'near' ? NEAR_Z : FAR_Z;
      legs.push({ to: new Vector3(sideX, DECK_TOP, fromZ), state: 'walk', speed: 1.8 });
      legs.push({ to: new Vector3(sideX, DECK_TOP, toZ), state: 'walk', speed: 1.8 });
      legs.push({ to: new Vector3(x, DECK_TOP, toZ), state: 'walk', speed: 1.8 });
      side = target;
    };

    let arrive: Area = to;
    let dest = roamPoint(to);
    if (to === 'bar') {
      swapSide('far');
      legs.push({ to: new Vector3(x, 0.02, 1.4), state: 'jump', speed: 1.8, hop: 0.3 });
      legs.push({ to: new Vector3(x, 0.02, -0.6), state: 'walk', speed: 1.6 });
      legs.push({ to: new Vector3(x, BAR_TOP, -1.35), state: 'jump', speed: 1.8, hop: 0.45 });
      legs.push({ to: dest, state: 'walk', speed: 1.6 });
    } else if (to === 'water') {
      const entry = new Vector3(x, WATER_Y, side === 'near' ? 6.3 : 3.9);
      legs.push({ to: entry, state: 'dive', speed: 2.2, hop: 0.8, splash: true });
      legs.push({ to: dest, state: 'swim', speed: 0.9 });
    } else if (to === 'lounge') {
      const bed = this.claimBed(agent);
      if (bed >= 0) {
        swapSide('near');
        dest = sunbedSpot(bed);
        legs.push({ to: new Vector3(dest.x, DECK_TOP, 8.6), state: 'walk', speed: 1.6 });
        legs.push({ to: dest, state: 'jump', speed: 1.4, hop: 0.35 });
      } else {
        arrive = 'deck';
        dest = roamPoint('deck');
        legs.push({ to: dest, state: 'walk', speed: 1.6 });
      }
    } else {
      legs.push({ to: dest, state: 'walk', speed: 1.6 });
    }

    agent.pinned = true;
    for (const leg of legs) {
      await this.runLeg(agent, leg);
      if (leg.splash) splash(this.scene, leg.to);
      if (!this.agents.has(agent.id)) return;
    }
    agent.area = arrive;
    agent.target = dest.clone();
    agent.pinned = false;
    const settle: Record<Area, CharState> = { water: 'swim', bar: 'dance', lounge: 'rest', deck: 'celebrate' };
    agent.setState(settle[arrive], arrive === 'lounge' ? 6000 : 2400);
  }

  private runLeg(agent: CharacterAgent, leg: Leg): Promise<void> {
    const start = agent.root.position.clone();
    const ms = Math.max(250, (Vector3.Distance(start, leg.to) / leg.speed) * 1000);
    agent.setState(leg.state, ms + 200);
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        if (!this.agents.has(agent.id)) return resolve();
        const u = Math.min(1, (performance.now() - t0) / ms);
        const p = Vector3.Lerp(start, leg.to, u);
        if (leg.hop) p.y += Math.sin(u * Math.PI) * leg.hop;
        agent.root.position.copyFrom(p);
        if (u < 1) requestAnimationFrame(step);
        else resolve();
      };
      step();
    });
  }

  moveTo(agent: CharacterAgent, area: Area): void {
    this.releaseBed(agent);
    if (area === 'lounge') {
      const bed = this.claimBed(agent);
      if (bed >= 0) {
        agent.area = 'lounge';
        agent.root.position.copyFrom(sunbedSpot(bed));
        agent.target = agent.root.position.clone();
        agent.setState('rest', 6000);
        return;
      }
      area = 'deck';
    }
    agent.area = area;
    const spot = roamPoint(area);
    agent.root.position.copyFrom(spot);
    agent.target = spot.clone();
    if (area === 'water') agent.setState('swim', 3000);
  }

  private beds: (string | null)[] = SUNBEDS.map(() => null);

  private bubbles = new Map<string, { mesh: Mesh; timer: number }>();

  /** Speech bubble over a viewer's head for a few seconds. False when they have no character yet. */
  say(userKey: string, text: string): boolean {
    const agent = this.agents.get(`viewer-${userKey}`);
    if (!agent) return false;
    const old = this.bubbles.get(agent.id);
    if (old) {
      window.clearTimeout(old.timer);
      old.mesh.dispose(false, true);
    }
    const mesh = makeBubble(this.scene, agent.id, text);
    mesh.parent = agent.root;
    mesh.position.y = 3.25;
    const timer = window.setTimeout(() => {
      mesh.dispose(false, true);
      this.bubbles.delete(agent.id);
    }, 4500);
    this.bubbles.set(agent.id, { mesh, timer });
    return true;
  }

  /** Shown on screen when someone cannot get a lounger. */
  onNotice: (text: string) => void = () => {};

  /**
   * A free lounger, or one taken from the lowest giver if this viewer gave more.
   * With every bed full, only gifts buy a spot: a 0-diamond viewer never bumps anyone.
   */
  private claimBed(agent: CharacterAgent): number {
    let bed = this.beds.findIndex((owner) => owner === null);
    if (bed < 0) {
      const victim = this.bumpableOccupant(agent);
      if (!victim) {
        if (agent.id.startsWith('viewer-')) this.onNotice(`${agent.name}: hết ghế, tặng quà để giành chỗ`);
        return -1;
      }
      bed = victim.bed;
      this.releaseBed(victim);
      this.onNotice(`${agent.name} giành ghế của ${victim.name}`);
      void this.travel(victim, 'deck');
    }
    this.beds[bed] = agent.id;
    agent.bed = bed;
    return bed;
  }

  private bumpableOccupant(agent: CharacterAgent): CharacterAgent | null {
    if (agent.gifted <= 0) return null;
    let lowest: CharacterAgent | null = null;
    for (const owner of this.beds) {
      const occupant = owner ? this.agents.get(owner) : undefined;
      if (!occupant || occupant.pinned || occupant === agent) continue;
      if (occupant.gifted >= agent.gifted) continue;
      if (!lowest || occupant.gifted < lowest.gifted) lowest = occupant;
    }
    return lowest;
  }

  private releaseBed(agent: CharacterAgent): void {
    if (agent.bed >= 0 && this.beds[agent.bed] === agent.id) this.beds[agent.bed] = null;
    agent.bed = -1;
  }

  /**
   * The viewer's own character for an action (slide, dive, money gun), created on first use.
   * Waits for any walk between areas to finish. Null when the viewer is busy in the DJ booth.
   */
  async readyViewer(userKey: string, name: string, avatar?: string): Promise<CharacterAgent | null> {
    const id = `viewer-${userKey}`;
    let agent = this.agents.get(id);
    if (!agent) {
      agent = this.spawn(id, name, undefined, avatar) ?? undefined;
      if (agent) this.moveTo(agent, 'deck');
      return agent ?? null;
    }
    if (agent === this.djViewer) {
      // The DJ may still slide / dive / fire the money gun; update() walks them back to the booth after.
      agent.pinned = false;
      this.djReturning = false;
      return agent;
    }
    const deadline = performance.now() + 8000;
    while (agent.pinned && performance.now() < deadline) await sleep(100);
    if (!this.agents.has(id)) return null;
    // Actions move the character themselves; a lounger they were lying on is free again.
    this.releaseBed(agent);
    return agent;
  }

  private djViewer: CharacterAgent | null = null;
  private djAnchor: Vector3 | null = null;
  private djReturning = false;
  private skinEpoch = 0;

  /**
   * Cycle this viewer's sprite to the next guest look. Hidden chat command — not on the overlay chips.
   * Keeps place, pose, gifts and the speech bubble if one is up.
   */
  cycleSkin(userKey: string, name: string, avatar?: string): void {
    const id = `viewer-${userKey}`;
    let agent = this.agents.get(id);
    if (!agent) {
      agent = this.spawn(id, name, undefined, avatar) ?? undefined;
      if (!agent) return;
      this.moveTo(agent, 'bar');
    }
    if (agent.id === 'resident-dj') return;
    const next = nextGuestSkin(agent.skinId);
    if (next === agent.skinId) return;
    const pos = agent.root.position.clone();
    const rotY = agent.root.rotation.y;
    const enabled = agent.root.isEnabled();
    const bubble = this.bubbles.get(agent.id);
    if (bubble) bubble.mesh.parent = null;
    agent.rig.root.dispose(false, true);
    const meshId = `${id}-s${++this.skinEpoch}`;
    const rig = buildCharacter(this.scene, meshId, agent.rig.outfit, name, next, avatar);
    rig.root.position.copyFrom(pos);
    rig.root.rotation.y = rotY;
    rig.root.setEnabled(enabled);
    agent.rig = rig;
    agent.root = rig.root;
    agent.body = rig.body;
    agent.handR = rig.handR;
    agent.handL = rig.handL;
    agent.skinId = next;
    agent.name = name;
    if (agent.gifted > 0) rig.decor.apply(agent.gifted, true);
    if (bubble) {
      bubble.mesh.parent = rig.root;
      bubble.mesh.position.y = 3.25;
    }
  }

  /** Re-draw wings / titles after admin changes the ladder or the visibility toggle. */
  reapplyDecor(): void {
    for (const agent of this.agents.values()) {
      if (agent.gifted > 0) agent.rig.decor.apply(agent.gifted, true);
      else agent.rig.decor.refreshVisibility();
    }
  }

  /** Wings, title and size for a viewer's session gift total. A tier-up gets a little hop. */
  applyGift(userKey: string, name: string, sessionTotal: number, avatar?: string): void {
    const id = `viewer-${userKey}`;
    let agent = this.agents.get(id);
    if (!agent) {
      agent = this.spawn(id, name, undefined, avatar) ?? undefined;
      if (!agent) return;
      this.moveTo(agent, 'bar');
    }
    agent.gifted = Math.max(agent.gifted, sessionTotal);
    const climbed = agent.rig.decor.apply(sessionTotal);
    if (climbed && !agent.pinned && agent.area !== 'lounge') agent.setState('celebrate', 1400);
  }

  /** The viewer DJ steps down to the bar floor and the resident DJ comes back. */
  leaveDj(userKey: string): void {
    const agent = this.djViewer;
    if (!agent || agent.id !== `viewer-${userKey}`) return;
    this.djViewer = null;
    this.djReturning = false;
    agent.pinned = false;
    if (this.agents.has(agent.id)) {
      this.moveTo(agent, 'bar');
      agent.setState('celebrate', 1500);
    }
    this.restoreResidentDj();
  }

  private restoreResidentDj(): void {
    const dj = this.agents.get('resident-dj');
    if (!dj) return;
    dj.root.setEnabled(true);
    dj.setState('dj', 1e12);
  }

  /** Put a viewer in the DJ booth. The last viewer DJ goes back to dancing on the bar floor. */
  async takeDj(userKey: string, name: string, anchor: Vector3, avatar?: string): Promise<void> {
    const agent = await this.readyViewer(userKey, name, avatar);
    if (!agent) return;
    const previous = this.djViewer;
    if (previous && previous !== agent && this.agents.has(previous.id)) {
      previous.pinned = false;
      this.moveTo(previous, 'bar');
      previous.setState('dance', 3000);
    }
    this.agents.get('resident-dj')?.root.setEnabled(false);
    this.djViewer = agent;
    this.djAnchor = anchor.clone();
    await this.walkToBooth(agent);
  }

  private async walkToBooth(agent: CharacterAgent): Promise<void> {
    const anchor = this.djAnchor;
    if (!anchor) return;
    this.djReturning = true;
    if (agent.area !== 'bar') await this.travel(agent, 'bar');
    if (!this.agents.has(agent.id) || this.djViewer !== agent) return;
    agent.pinned = true;
    await this.runLeg(agent, { to: new Vector3(anchor.x, BAR_TOP, anchor.z + 1.1), state: 'walk', speed: 1.6 });
    await this.runLeg(agent, { to: anchor.clone(), state: 'jump', speed: 1.6, hop: 0.7 });
    if (this.djViewer !== agent) return;
    agent.root.rotation.y = 0;
    agent.setState('dj', 1e12);
    this.djReturning = false;
  }

  spawnResidentDj(at: Vector3): CharacterAgent | null {
    const agent = this.spawn('resident-dj', 'DJ', 'dj');
    if (!agent) return null;
    agent.pinned = true;
    agent.groove = 0;
    agent.root.position.copyFrom(at);
    agent.root.rotation.y = 0;
    agent.setState('dj', 1e12);
    return agent;
  }

  spawn(id: string, name = 'Guest', outfitId?: OutfitId, avatar?: string): CharacterAgent | null {
    if (this.agents.has(id)) return this.agents.get(id)!;
    if (this.agents.size >= this.maxCap) {
      const ambient = [...this.agents.keys()].find((k) => k.startsWith('ambient-'));
      // Map keeps insertion order, so the first idle viewer is the one who joined earliest.
      const idleViewer = [...this.agents.values()].find(
        (a) => a.id.startsWith('viewer-') && !a.pinned && a !== this.djViewer,
      );
      if (ambient) this.despawn(ambient);
      else if (idleViewer) this.despawn(idleViewer.id);
      else return null;
    }

    const guests = OUTFITS.filter((o) => o.id !== 'dj');
    const outfit = outfitId ? outfitById(outfitId) : guests[this.agents.size % guests.length];
    const skinId = outfit.id === 'dj' ? DJ_SKIN : pickGuestSkin(id);
    const rig = buildCharacter(this.scene, id, outfit, name, skinId, avatar);
    const spot = roamPoint();
    rig.root.position.copyFrom(spot);

    const agent: CharacterAgent = {
      id,
      root: rig.root,
      body: rig.body,
      rig,
      handR: rig.handR,
      handL: rig.handL,
      state: 'idle',
      name,
      color: outfit.accent,
      target: spot.clone(),
      stateUntil: 0,
      pinned: false,
      groove: Math.floor(Math.random() * 4),
      area: 'deck',
      bed: -1,
      gifted: 0,
      skinId,
      setState(s, ms = 2000) {
        this.state = s;
        this.stateUntil = performance.now() + ms;
      },
      update(dt, now) {
        // On a lounger: stay lying down until the viewer asks to go somewhere else.
        if (!this.pinned && this.area === 'lounge' && this.state !== 'rest') this.setState('rest', 8000);
        if (!this.pinned && now > this.stateUntil) {
          const roll = Math.random();
          if (this.area === 'lounge') {
            this.setState('rest', 8000);
          } else if (this.area === 'water') {
            this.setState('swim', 2600 + Math.random() * 1800);
            this.target = roamPoint('water');
          } else if (roll < 0.3) this.setState('idle', 1800 + Math.random() * 1800);
          else if (roll < 0.6) {
            this.setState('walk', 2800);
            this.target = roamPoint(this.area);
          } else if (roll < 0.9 || this.area === 'bar') this.setState('dance', 2400 + Math.random() * 1600);
          else this.setState('celebrate', 900);
        }

        const moving = this.state === 'walk' || (this.state === 'swim' && this.area === 'water');
        if (moving && !this.pinned) {
          const dir = this.target.subtract(this.root.position);
          dir.y = 0;
          if (dir.length() > 0.18) {
            dir.normalize();
            this.root.position.addInPlace(dir.scale((this.state === 'swim' ? 0.7 : 1.25) * dt));
            const desired = Math.atan2(dir.x, dir.z);
            this.root.rotation.y += wrapPi(desired - this.root.rotation.y) * Math.min(1, dt * 6);
          }
        }

        applyPose(this, dt, now);
      },
      dispose() {
        this.rig.root.dispose(false, true);
      },
    };

    this.agents.set(id, agent);
    return agent;
  }

  despawn(id: string): void {
    const a = this.agents.get(id);
    if (!a) return;
    this.releaseBed(a);
    a.dispose();
    this.agents.delete(id);
    if (a === this.djViewer) {
      this.djViewer = null;
      this.restoreResidentDj();
    }
  }

  update(dt: number): void {
    const now = performance.now();
    for (const a of this.agents.values()) a.update(dt, now);
    // A viewer DJ who left the booth for an action walks back once the action lets go of them.
    const dj = this.djViewer;
    if (dj && !dj.pinned && !this.djReturning) void this.walkToBooth(dj);
  }
}
