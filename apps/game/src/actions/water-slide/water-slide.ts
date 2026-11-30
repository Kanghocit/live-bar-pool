import { Scene, Vector3, ParticleSystem, Color4, Texture } from '@babylonjs/core';
import { WATER_Y, type SpawnManager } from '../../characters/spawn-manager';

const DECK_Y = 0.22;
/** Rider sits on the chute surface: tube radius 0.42 above the path centerline. */
const CHUTE_TOP = 0.3;
import type { CameraRig } from '../../camera/main-camera';

export class WaterSlideAction {
  private busy = false;

  constructor(
    private scene: Scene,
    private spawns: SpawnManager,
    private cameras: CameraRig,
    private slideStart: Vector3,
    private slideEnd: Vector3,
    private poolCenter: Vector3,
    private onBanner: (name: string | null) => void,
    private slidePath: Vector3[] = [],
    private onParty: (level: number) => void = () => {},
  ) {}

  get isBusy(): boolean {
    return this.busy;
  }

  async play(donorName: string, durationMs = 6000, userKey = donorName, avatar?: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.onBanner(donorName);
    this.onParty(1);
    this.cameras.focusAction('slide');

    const actor = await this.spawns.readyViewer(userKey, donorName, avatar);
    if (!actor) {
      this.busy = false;
      this.onBanner(null);
      this.onParty(0);
      this.cameras.activate('main');
      return;
    }

    actor.pinned = true;
    const path = this.slidePath.length > 1 ? this.slidePath : [this.slideStart, this.slideEnd];
    const onChute = (u: number) => {
      const p = pointOnPath(path, u);
      p.y += CHUTE_TOP;
      return p;
    };

    const ladderFoot = new Vector3(-7.6, DECK_Y, 2.7);
    const top = onChute(0);
    actor.root.position.copyFrom(ladderFoot);
    actor.setState('walk', 1000);
    await tween(1000, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(ladderFoot, top, u));
    });
    actor.setState('jump', 450);
    await wait(450);

    const travel = Math.max(1800, durationMs * 0.4);
    actor.setState('slide', travel + 100);
    await tween(travel, (u) => {
      actor.root.position.copyFrom(onChute(u * u * (3 - 2 * u)));
    });

    const launch = actor.root.position.clone();
    const entry = new Vector3(this.poolCenter.x - 1.2, WATER_Y, this.poolCenter.z);
    actor.setState('dive', 450);
    await tween(400, (u) => {
      const p = Vector3.Lerp(launch, entry, u);
      p.y += Math.sin(u * Math.PI) * 0.6;
      actor.root.position.copyFrom(p);
    });

    this.splash(entry);
    actor.setState('swim', 2000);
    await tween(2000, (u) => {
      actor.root.position.x = entry.x - Math.sin(u * Math.PI) * 1.0;
      actor.root.position.z = entry.z + u * 0.6;
    });

    const edge = new Vector3(-5.1, WATER_Y, 5.6);
    const outside = new Vector3(-6.5, DECK_Y, 5.6);
    const from = actor.root.position.clone();
    await tween(700, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(from, edge, u));
    });
    actor.setState('jump', 500);
    await tween(500, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(edge, outside, u));
    });

    actor.area = 'deck';
    actor.pinned = false;
    actor.target = outside.clone();
    actor.setState('idle', 1000);
    this.onBanner(null);
    this.onParty(0);
    this.cameras.activate('main');
    this.busy = false;
  }

  private splash(at: Vector3): void {
    const ps = new ParticleSystem('slideSplash', 80, this.scene);
    ps.particleTexture = softTex(this.scene);
    ps.emitter = at.clone();
    ps.color1 = new Color4(0.5, 0.9, 1, 1);
    ps.color2 = new Color4(0.2, 0.7, 1, 0.8);
    ps.colorDead = new Color4(0.2, 0.5, 1, 0);
    ps.minSize = 0.1;
    ps.maxSize = 0.35;
    ps.minLifeTime = 0.3;
    ps.maxLifeTime = 0.8;
    ps.emitRate = 200;
    ps.manualEmitCount = 80;
    ps.gravity = new Vector3(0, -6, 0);
    ps.direction1 = new Vector3(-1, 2, -1);
    ps.direction2 = new Vector3(1, 4, 1);
    ps.minEmitPower = 1;
    ps.maxEmitPower = 4;
    ps.targetStopDuration = 0.4;
    ps.disposeOnStop = true;
    ps.start();
  }
}

function pointOnPath(path: Vector3[], u: number): Vector3 {
  const n = path.length - 1;
  const f = Math.min(n, Math.max(0, u * n));
  const i = Math.min(n - 1, Math.floor(f));
  return Vector3.Lerp(path[i], path[i + 1], f - i);
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function tween(ms: number, apply: (u: number) => void): Promise<void> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    const step = () => {
      const u = Math.min(1, (performance.now() - t0) / ms);
      apply(u);
      if (u < 1) requestAnimationFrame(step);
      else resolve();
    };
    step();
  });
}

function softTex(scene: Scene): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new Texture('data:soft', scene, false, true, Texture.BILINEAR_SAMPLINGMODE, undefined, undefined, c.toDataURL());
}
