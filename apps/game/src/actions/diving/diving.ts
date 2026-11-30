import { Scene, Vector3, ParticleSystem, Color4, Texture } from '@babylonjs/core';
import { WATER_Y, type SpawnManager } from '../../characters/spawn-manager';

const DECK_Y = 0.22;
import type { CameraRig } from '../../camera/main-camera';

export class DivingAction {
  private busy = false;

  constructor(
    private scene: Scene,
    private spawns: SpawnManager,
    private cameras: CameraRig,
    private diveBoard: Vector3,
    private poolCenter: Vector3,
    private onBanner: (name: string | null) => void,
    private onParty: (level: number) => void = () => {},
  ) {}

  get isBusy(): boolean {
    return this.busy;
  }

  async play(donorName: string, durationMs = 5000, userKey = donorName, avatar?: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.onBanner(donorName);
    this.onParty(1);
    this.cameras.focusAction('dive');

    const actor = await this.spawns.readyViewer(userKey, donorName, avatar);
    if (!actor) {
      this.finish();
      return;
    }

    actor.pinned = true;
    const boardBase = new Vector3(6.6, DECK_Y, 2.7);
    const boardTop = new Vector3(this.diveBoard.x, this.diveBoard.y + 0.12, 3.4);
    const tip = this.diveBoard.clone();
    tip.y += 0.12;

    actor.root.position.copyFrom(boardBase);
    actor.setState('walk', 700);
    await wait(700);

    await tween(700, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(boardBase, boardTop, u));
    });
    actor.setState('walk', 600);
    await tween(600, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(boardTop, tip, u));
    });

    actor.setState('jump', 500);
    await tween(500, (u) => {
      actor.root.position.y = tip.y + Math.sin(u * Math.PI * 2) * 0.12 * (1 - u);
    });

    const end = new Vector3(this.poolCenter.x + 1.6, WATER_Y, this.poolCenter.z);
    const mid = Vector3.Center(tip, end).add(new Vector3(0, 2.6, 0));
    const travel = Math.max(1100, durationMs * 0.3);
    actor.setState('dive', travel + 100);
    await tween(travel, (u) => {
      const a = Vector3.Lerp(tip, mid, u);
      const b = Vector3.Lerp(mid, end, u);
      actor.root.position.copyFrom(Vector3.Lerp(a, b, u));
    });

    this.splash(end);
    actor.root.position.copyFrom(end);
    actor.setState('swim', 2200);
    await tween(2200, (u) => {
      actor.root.position.x = end.x + Math.sin(u * Math.PI) * 1.2;
    });

    const ladder = new Vector3(5.1, WATER_Y, 5);
    const outside = new Vector3(6.4, DECK_Y, 5);
    const from = actor.root.position.clone();
    await tween(700, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(from, ladder, u));
    });
    actor.setState('jump', 500);
    await tween(500, (u) => {
      actor.root.position.copyFrom(Vector3.Lerp(ladder, outside, u));
    });

    actor.area = 'deck';
    actor.pinned = false;
    actor.target = outside.clone();
    actor.setState('idle', 1200);
    this.finish();
  }

  private finish(): void {
    this.busy = false;
    this.onBanner(null);
    this.onParty(0);
    this.cameras.activate('main');
  }

  private splash(at: Vector3): void {
    const ps = new ParticleSystem('diveSplash', 100, this.scene);
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    ps.particleTexture = new Texture('data:soft2', this.scene, false, true, Texture.BILINEAR_SAMPLINGMODE, undefined, undefined, c.toDataURL());
    ps.emitter = at.clone();
    ps.color1 = new Color4(0.6, 0.95, 1, 1);
    ps.color2 = new Color4(0.3, 0.8, 1, 0.9);
    ps.colorDead = new Color4(0.2, 0.5, 1, 0);
    ps.minSize = 0.12;
    ps.maxSize = 0.4;
    ps.minLifeTime = 0.3;
    ps.maxLifeTime = 0.9;
    ps.manualEmitCount = 100;
    ps.emitRate = 0;
    ps.gravity = new Vector3(0, -7, 0);
    ps.direction1 = new Vector3(-1.5, 3, -1.5);
    ps.direction2 = new Vector3(1.5, 5, 1.5);
    ps.minEmitPower = 2;
    ps.maxEmitPower = 5;
    ps.targetStopDuration = 0.35;
    ps.disposeOnStop = true;
    ps.start();
  }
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
