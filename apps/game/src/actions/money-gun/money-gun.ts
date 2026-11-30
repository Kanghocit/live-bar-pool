import {
  Scene,
  Vector3,
  MeshBuilder,
  StandardMaterial,
  Color3,
  ParticleSystem,
  Texture,
  Color4,
  TransformNode,
  DynamicTexture,
  GlowLayer,
} from '@babylonjs/core';
import type { CharacterAgent, SpawnManager } from '../../characters/spawn-manager';
import type { CameraRig } from '../../camera/main-camera';

export type MoneyGunState = 'idle' | 'approach' | 'equip' | 'fire' | 'celebrate' | 'exit';

export class MoneyGunAction {
  private scene: Scene;
  private spawns: SpawnManager;
  private cameras: CameraRig;
  private podium: TransformNode;
  particleLimit: number;
  private state: MoneyGunState = 'idle';
  private actor: CharacterAgent | null = null;
  private gun: TransformNode | null = null;
  private gunL: TransformNode | null = null;
  private muzzle: TransformNode | null = null;
  private muzzleL: TransformNode | null = null;
  private particles: ParticleSystem | null = null;
  private particlesRight: ParticleSystem | null = null;
  private smoke: ParticleSystem[] = [];
  private confetti: ParticleSystem | null = null;
  private stateUntil = 0;
  private donorName = '';
  private onBanner: (name: string | null) => void;
  private onParty: (level: number) => void;
  private busy = false;

  constructor(opts: {
    scene: Scene;
    spawns: SpawnManager;
    cameras: CameraRig;
    podium: TransformNode;
    particleLimit: number;
    onBanner: (name: string | null) => void;
    onParty?: (level: number) => void;
  }) {
    this.scene = opts.scene;
    this.spawns = opts.spawns;
    this.cameras = opts.cameras;
    this.podium = opts.podium;
    this.particleLimit = opts.particleLimit;
    this.onBanner = opts.onBanner;
    this.onParty = opts.onParty ?? (() => {});
  }

  get isBusy(): boolean {
    return this.busy;
  }

  setParticleLimit(n: number): void {
    this.particleLimit = n;
  }

  async play(donorName: string, userKey = donorName, durationMs = 8000, avatar?: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.donorName = donorName;
    this.onBanner(donorName);
    this.onParty(1);
    this.cameras.focusAction('podium');

    this.actor = await this.spawns.readyViewer(userKey, donorName, avatar);
    if (!this.actor) {
      this.finish();
      return;
    }

    this.actor.pinned = true;
    this.setState('approach', 1400);
    const stand = this.podium.position.clone();
    this.actor.root.position = new Vector3(1.7, stand.y, stand.z);
    this.actor.target = stand.clone();
    this.actor.setState('walk', 1400);

    await this.waitUntilStateDone();
    // Equip
    this.actor.root.position = stand.clone();
    this.actor.root.rotation.y = 0;
    this.actor.target = stand.clone();
    this.actor.setState('aim', 800);
    this.ensureGun();
    this.setState('equip', 800);
    await this.waitUntilStateDone();

    // Fire
    this.setState('fire', Math.max(2000, durationMs * 0.45));
    this.actor.setState('aim', Math.max(2000, durationMs * 0.45));
    this.startParticles();
    await this.waitUntilStateDone();
    this.stopParticles();

    // Celebrate
    this.setState('celebrate', 1500);
    this.actor.setState('jump', 1500);
    await this.waitUntilStateDone();

    // Exit
    this.setState('exit', 1000);
    if (this.gun) {
      this.gun.dispose();
      this.gun = null;
      this.muzzle = null;
    }
    if (this.gunL) {
      this.gunL.dispose();
      this.gunL = null;
      this.muzzleL = null;
    }
    this.actor.target = new Vector3(stand.x + 1.8, 0.445, stand.z);
    this.actor.setState('walk', 900);
    await this.waitUntilStateDone();
    this.actor.area = 'bar';
    this.actor.root.position = new Vector3(stand.x + 2.4, 0.445, -2.4);
    this.actor.target = this.actor.root.position.clone();
    this.actor.pinned = false;
    this.finish();
  }

  private finish(): void {
    if (this.actor) this.actor.pinned = false;
    this.state = 'idle';
    this.busy = false;
    this.onBanner(null);
    this.onParty(0);
    this.cameras.activate('main');
    this.stopParticles();
  }

  private setState(s: MoneyGunState, ms: number): void {
    this.state = s;
    this.stateUntil = performance.now() + ms;
  }

  private waitUntilStateDone(): Promise<void> {
    return new Promise((resolve) => {
      const tick = () => {
        if (performance.now() >= this.stateUntil) resolve();
        else requestAnimationFrame(tick);
      };
      tick();
    });
  }

  private ensureGun(): void {
    if (this.gun || !this.actor) return;
    this.gun = new TransformNode('moneyGun', this.scene);
    this.gun.parent = this.actor.handR;
    this.gun.position = new Vector3(0.08, 0.05, -0.06);

    const red = new StandardMaterial('gunMat', this.scene);
    red.diffuseColor = Color3.Black();
    red.emissiveColor = new Color3(0.86, 0.06, 0.12);
    red.disableLighting = true;
    const dark = new StandardMaterial('gunDark', this.scene);
    dark.diffuseColor = Color3.Black();
    dark.emissiveColor = new Color3(0.42, 0.02, 0.06);
    dark.disableLighting = true;

    const body = MeshBuilder.CreateBox('gunBody', { width: 0.62, height: 0.24, depth: 0.16 }, this.scene);
    body.parent = this.gun;
    body.material = red;
    const grip = MeshBuilder.CreateBox('gunGrip', { width: 0.14, height: 0.26, depth: 0.13 }, this.scene);
    grip.parent = this.gun;
    grip.position = new Vector3(-0.16, -0.2, 0);
    grip.rotation.z = 0.25;
    grip.material = dark;
    const slot = MeshBuilder.CreateBox('gunSlot', { width: 0.05, height: 0.16, depth: 0.12 }, this.scene);
    slot.parent = this.gun;
    slot.position.x = 0.32;
    slot.material = dark;

    const label = MeshBuilder.CreatePlane('gunLabel', { width: 0.5, height: 0.15 }, this.scene);
    label.parent = this.gun;
    label.position.z = -0.085;
    const labelTex = new DynamicTexture('gunLabelTex', { width: 256, height: 80 }, this.scene, true);
    const lctx = labelTex.getContext() as CanvasRenderingContext2D;
    lctx.fillStyle = '#e01224';
    lctx.fillRect(0, 0, 256, 80);
    lctx.fillStyle = '#ffffff';
    lctx.font = 'italic bold 52px sans-serif';
    lctx.textAlign = 'center';
    lctx.textBaseline = 'middle';
    lctx.fillText('CASH', 128, 42);
    labelTex.update(true);
    const labelMat = new StandardMaterial('gunLabelMat', this.scene);
    labelMat.diffuseColor = Color3.Black();
    labelMat.emissiveTexture = labelTex;
    labelMat.disableLighting = true;
    labelMat.backFaceCulling = false;
    label.material = labelMat;

    const glow = (this.scene.metadata as { glow?: GlowLayer } | null)?.glow;
    for (const m of [body, grip, slot, label]) glow?.addExcludedMesh(m);

    this.muzzle = new TransformNode('muzzle', this.scene);
    this.muzzle.parent = this.gun;
    this.muzzle.position = new Vector3(0.36, 0, 0);

    this.gunL = this.gun.clone('moneyGunL', this.actor.handL) as TransformNode;
    this.gunL.scaling.x = -1;
    this.gunL.position = new Vector3(-0.08, 0.05, -0.06);
    this.muzzleL = (this.gunL.getChildren((n) => n.name.endsWith('muzzle'), true)[0] as TransformNode) ?? null;
    this.gunL.computeWorldMatrix(true);
    this.muzzleL?.computeWorldMatrix(true);
    this.muzzle.computeWorldMatrix(true);
  }

  private startParticles(): void {
    this.stopParticles();
    if (!this.actor) return;
    const emitter = this.actor.root;
    const billCount = Math.max(16, Math.round(this.particleLimit * 0.75));
    const confettiCount = Math.max(8, this.particleLimit - billCount);
    const leftAt = this.muzzleL ? this.muzzleL.getAbsolutePosition() : emitter.position.add(new Vector3(-0.4, 1.3, 0.2));
    const rightAt = this.muzzle ? this.muzzle.getAbsolutePosition() : emitter.position.add(new Vector3(0.4, 1.3, 0.2));
    const perSide = Math.max(8, Math.round(billCount / 2));
    const outward = (at: Vector3, fallback: number) => {
      const dx = at.x - emitter.position.x;
      return Math.abs(dx) > 1e-3 ? Math.sign(dx) : fallback;
    };
    this.particles = this.makeBillJet('moneyLeft', perSide, outward(leftAt, 1), leftAt);
    this.particlesRight = this.makeBillJet('moneyRight', perSide, outward(rightAt, -1), rightAt);
    this.smoke = [this.makeSmoke('smokeLeft', leftAt), this.makeSmoke('smokeRight', rightAt)];

    const confetti = new ParticleSystem('moneyConfetti', confettiCount, this.scene);
    confetti.particleTexture = this.makeBillTexture();
    confetti.emitter = emitter.position.clone().add(new Vector3(0, 1.6, 0.4));
    confetti.color1 = new Color4(1, 0.2, 0.6, 1);
    confetti.color2 = new Color4(0.2, 0.9, 1, 1);
    confetti.colorDead = new Color4(1, 0.8, 0.2, 0);
    confetti.minSize = 0.05;
    confetti.maxSize = 0.14;
    confetti.minLifeTime = 0.7;
    confetti.maxLifeTime = 1.6;
    confetti.emitRate = Math.min(40, confettiCount);
    confetti.gravity = new Vector3(0, -2.2, 0);
    confetti.direction1 = new Vector3(-1.6, 1.8, -0.3);
    confetti.direction2 = new Vector3(1.6, 2.6, 0.3);
    confetti.minEmitPower = 1.5;
    confetti.maxEmitPower = 4;
    confetti.updateSpeed = 0.02;
    confetti.start();
    this.confetti = confetti;

    // Keep emitter near actor
    const sync = () => {
      if (!this.particles || !this.actor) return;
      if (this.muzzleL) this.particles.emitter = this.muzzleL.getAbsolutePosition();
      if (this.muzzle && this.particlesRight) this.particlesRight.emitter = this.muzzle.getAbsolutePosition();
      if (this.confetti && this.muzzle) this.confetti.emitter = this.muzzle.getAbsolutePosition();
      if (this.smoke[0] && this.muzzleL) this.smoke[0].emitter = this.muzzleL.getAbsolutePosition();
      if (this.smoke[1] && this.muzzle) this.smoke[1].emitter = this.muzzle.getAbsolutePosition();
      if (this.state === 'fire') requestAnimationFrame(sync);
    };
    sync();
  }

  /** Soft grey puffs at a muzzle: they swell, rise and fade while the gun fires. */
  private makeSmoke(name: string, at: Vector3): ParticleSystem {
    const ps = new ParticleSystem(name, 60, this.scene);
    ps.particleTexture = this.smokeTexture();
    ps.emitter = at.clone();
    ps.createSphereEmitter(0.08);
    ps.color1 = new Color4(0.92, 0.9, 0.95, 0.42);
    ps.color2 = new Color4(0.75, 0.72, 0.8, 0.32);
    ps.colorDead = new Color4(0.6, 0.58, 0.65, 0);
    ps.addSizeGradient(0, 0.25);
    ps.addSizeGradient(1, 1.1);
    ps.minLifeTime = 0.9;
    ps.maxLifeTime = 1.6;
    ps.emitRate = 26;
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    ps.gravity = new Vector3(0, 0.6, 0);
    ps.direction1 = new Vector3(-0.3, 0.4, -0.2);
    ps.direction2 = new Vector3(0.3, 0.9, 0.2);
    ps.minEmitPower = 0.2;
    ps.maxEmitPower = 0.6;
    ps.minAngularSpeed = -0.8;
    ps.maxAngularSpeed = 0.8;
    ps.updateSpeed = 0.02;
    ps.start();
    return ps;
  }

  private smokeTex: Texture | null = null;

  private smokeTexture(): Texture {
    if (this.smokeTex) return this.smokeTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    for (let i = 0; i < 5; i++) {
      const x = 22 + Math.random() * 20;
      const y = 22 + Math.random() * 20;
      const g = ctx.createRadialGradient(x, y, 2, x, y, 22);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    this.smokeTex = new Texture('data:gunSmoke', this.scene, false, true, Texture.BILINEAR_SAMPLINGMODE, undefined, undefined, c.toDataURL());
    return this.smokeTex;
  }

  /** One stream of bills, 45 degrees up, travelling along world X by `side` (+1 or -1). */
  private makeBillJet(name: string, count: number, side: number, at: Vector3): ParticleSystem {
    const ps = new ParticleSystem(name, count, this.scene);
    ps.particleTexture = this.makeBillTexture();
    ps.emitter = at.clone();
    ps.createPointEmitter(
      new Vector3(side * 0.78, 1.0, -0.18),
      new Vector3(side * 1.22, 1.0, 0.18),
    );
    ps.color1 = new Color4(1, 1, 1, 1);
    ps.color2 = new Color4(0.9, 1, 0.9, 1);
    ps.colorDead = new Color4(1, 1, 1, 0);
    ps.minSize = 0.2;
    ps.maxSize = 0.34;
    ps.minScaleX = 1.6;
    ps.maxScaleX = 1.9;
    ps.minAngularSpeed = -4;
    ps.maxAngularSpeed = 4;
    ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    ps.minLifeTime = 1.1;
    ps.maxLifeTime = 1.8;
    ps.emitRate = Math.min(45, count);
    ps.gravity = new Vector3(0, -2.6, 0);
    ps.minEmitPower = 3.2;
    ps.maxEmitPower = 5;
    ps.updateSpeed = 0.02;
    ps.start();
    return ps;
  }

  private stopParticles(): void {
    for (const ps of [this.particles, this.particlesRight]) {
      if (!ps) continue;
      ps.stop();
      ps.dispose();
    }
    this.particles = null;
    this.particlesRight = null;
    // Let the last puffs drift away instead of vanishing.
    for (const puff of this.smoke) {
      puff.stop();
      puff.disposeOnStop = true;
    }
    this.smoke = [];
    if (this.confetti) {
      this.confetti.stop();
      this.confetti.dispose();
      this.confetti = null;
    }
  }

  private makeBillTexture(): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#dfe9d2';
    ctx.fillRect(2, 4, 124, 56);
    ctx.strokeStyle = '#2f5a35';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 8, 116, 48);
    ctx.fillStyle = '#2f5a35';
    ctx.beginPath();
    ctx.ellipse(64, 32, 16, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfe9d2';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 64, 33);
    ctx.fillStyle = '#2f5a35';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('100', 24, 32);
    ctx.fillText('100', 104, 32);
    const tex = new Texture('data:money', this.scene, false, true, Texture.BILINEAR_SAMPLINGMODE, undefined, undefined, canvas.toDataURL());
    return tex;
  }
}
