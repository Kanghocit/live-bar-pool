import { ArcRotateCamera, Scene, Vector3, Camera } from '@babylonjs/core';

export type CameraName = 'main' | 'action' | 'special' | 'peek';
export type ActionFocus = 'slide' | 'dive' | 'podium';

interface Shot {
  alpha: number;
  beta: number;
  radius: number;
  target: Vector3;
}

/** Camera sits on +Z (behind the podium) looking toward the pool and skyline. */
const SHOTS: Record<'main' | 'slide' | 'dive' | 'special', Shot> = {
  main: {
    alpha: Math.PI / 2,
    beta: 1.14,
    radius: 22.5,
    target: new Vector3(0, 1.3, 3.4),
  },
  slide: {
    alpha: Math.PI / 2 - 0.36,
    beta: 1.14,
    radius: 14.5,
    target: new Vector3(-2.6, 1.5, 4.4),
  },
  dive: {
    alpha: Math.PI / 2 + 0.36,
    beta: 1.12,
    radius: 14.5,
    target: new Vector3(2.8, 1.5, 4.4),
  },
  special: {
    alpha: Math.PI / 2,
    beta: 1.2,
    radius: 12.5,
    target: new Vector3(0, 2.1, -4),
  },
};

function shortest(delta: number): number {
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/** Portrait-friendly main camera looking down the club toward the pool. */
export function createMainCamera(scene: Scene, canvas: HTMLCanvasElement): ArcRotateCamera {
  const shot = SHOTS.main;
  const camera = new ArcRotateCamera('main', shot.alpha, shot.beta, shot.radius, shot.target.clone(), scene);
  camera.lowerRadiusLimit = 6;
  camera.upperRadiusLimit = 40;
  camera.lowerBetaLimit = 0.55;
  camera.upperBetaLimit = 1.45;
  camera.attachControl(canvas, false);
  camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
  camera.fov = 1.02;
  camera.minZ = 0.08;
  return camera;
}

export function createActionCamera(scene: Scene): ArcRotateCamera {
  const cam = new ArcRotateCamera('action', SHOTS.slide.alpha, SHOTS.slide.beta, SHOTS.slide.radius, SHOTS.slide.target.clone(), scene);
  cam.setEnabled(false);
  return cam;
}

export function createSpecialCamera(scene: Scene): ArcRotateCamera {
  const cam = new ArcRotateCamera('special', SHOTS.special.alpha, SHOTS.special.beta, SHOTS.special.radius, SHOTS.special.target.clone(), scene);
  cam.setEnabled(false);
  return cam;
}

export type CameraRig = {
  main: ArcRotateCamera;
  action: ArcRotateCamera;
  special: ArcRotateCamera;
  activate: (name: CameraName) => void;
  focusAction: (kind: ActionFocus) => void;
  /** Drift in on a spot for `ms`, then back to the wide shot. Ignored while an action shot is up. */
  peek: (at: Vector3, ms?: number) => void;
  /** True while the wide shot (or a peek) is on screen. */
  readonly idle: boolean;
  update: (dt: number, now: number) => void;
};

export function createCameraRig(scene: Scene, canvas: HTMLCanvasElement): CameraRig {
  const main = createMainCamera(scene, canvas);
  const action = createActionCamera(scene);
  const special = createSpecialCamera(scene);
  scene.activeCamera = main;

  let mode: CameraName = 'main';
  let desired = SHOTS.main;
  const cur = {
    alpha: SHOTS.main.alpha,
    beta: SHOTS.main.beta,
    radius: SHOTS.main.radius,
    target: SHOTS.main.target.clone(),
  };

  const aim = (shot: Shot, next: CameraName) => {
    desired = shot;
    mode = next;
    action.setEnabled(false);
    special.setEnabled(false);
    main.setEnabled(true);
    scene.activeCamera = main as Camera;
  };

  let peekUntil = 0;

  return {
    main,
    action,
    special,
    get idle() {
      return mode === 'main' || mode === 'peek';
    },
    peek(at, ms = 3500) {
      if (mode !== 'main') return;
      // A soft close-up: wider and slower than the money-gun shot.
      aim({ alpha: SHOTS.main.alpha, beta: 1.12, radius: 10.5, target: new Vector3(at.x * 0.85, at.y + 1.1, at.z) }, 'peek');
      peekUntil = performance.now() + ms;
    },
    activate(name) {
      if (name === 'main') aim(SHOTS.main, 'main');
      else if (name === 'special') aim(SHOTS.special, 'special');
      else aim(SHOTS.slide, 'action');
    },
    focusAction(kind) {
      if (kind === 'slide') aim(SHOTS.slide, 'action');
      else if (kind === 'dive') aim(SHOTS.dive, 'action');
      else aim(SHOTS.special, 'special');
    },
    update(dt, now) {
      if (mode === 'peek' && now > peekUntil) aim(SHOTS.main, 'main');
      const k = 1 - Math.exp(-dt * (mode === 'peek' ? 1.4 : 2.8));
      cur.alpha += shortest(desired.alpha - cur.alpha) * k;
      cur.beta += (desired.beta - cur.beta) * k;
      cur.radius += (desired.radius - cur.radius) * k;
      cur.target.x += (desired.target.x - cur.target.x) * k;
      cur.target.y += (desired.target.y - cur.target.y) * k;
      cur.target.z += (desired.target.z - cur.target.z) * k;

      const sway = mode === 'main' ? Math.sin(now / 1000 * 0.55) : 0;
      main.alpha = cur.alpha + sway * 0.012;
      main.beta = cur.beta;
      main.radius = cur.radius;
      main.target.set(cur.target.x, cur.target.y + sway * 0.06, cur.target.z);
      // Portrait frames are narrow; the wide shot needs a wider lens to fit the slide and the dive board.
      const wantFov = mode === 'special' ? 0.72 : mode === 'main' ? 1.0 : mode === 'peek' ? 0.9 : 0.86;
      main.fov += (wantFov - main.fov) * k;
    },
  };
}

/** Safe viewport margins matching TikTok UI edges (normalized 0-1). */
export const SAFE_VIEWPORT = {
  left: 0.06,
  right: 0.06,
  top: 0.1,
  bottom: 0.14,
};
