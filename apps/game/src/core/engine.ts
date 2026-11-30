import {
  Engine,
  Scene,
  Color4,
  Color3,
  Vector3,
  HemisphericLight,
  DirectionalLight,
  GlowLayer,
  Camera,
  DefaultRenderingPipeline,
  ImageProcessingConfiguration,
} from '@babylonjs/core';

const RENDER_WIDTH = 1080;

export function createEngine(canvas: HTMLCanvasElement): Engine {
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    stencil: true,
    adaptToDeviceRatio: true,
  });
  // Render at TikTok portrait width (1080) whatever the CSS size, so sprites stay sharp.
  const fit = () => {
    const cssWidth = canvas.clientWidth || 1080;
    engine.setHardwareScalingLevel(Math.min(1, cssWidth / RENDER_WIDTH));
    engine.resize();
  };
  new ResizeObserver(fit).observe(canvas);
  window.addEventListener('resize', fit);
  fit();
  return engine;
}

export function createScene(engine: Engine): Scene {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.012, 0.01, 0.04, 1);

  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0045;
  scene.fogColor = new Color3(0.03, 0.018, 0.07);

  const hemi = new HemisphericLight('hemi', new Vector3(0.15, 1, 0.2), scene);
  hemi.intensity = 0.38;
  hemi.diffuse = new Color3(0.45, 0.52, 0.85);
  hemi.groundColor = new Color3(0.07, 0.02, 0.12);
  hemi.specular = Color3.Black();

  const moon = new DirectionalLight('moon', new Vector3(0.25, -0.82, 0.45), scene);
  moon.position = new Vector3(-4, 14, 12);
  moon.intensity = 0.28;
  moon.diffuse = new Color3(0.55, 0.68, 1);

  // A tight kernel keeps neon edges crisp; a wide one hazes the whole frame.
  const glow = new GlowLayer('clubGlow', scene, { blurKernelSize: 16, mainTextureRatio: 0.75 });
  glow.intensity = 0.38;

  scene.metadata = { glow };
  return scene;
}

/** Filmic grade: ACES tone mapping, contrast, sharpen and a light vignette. No FXAA: it softens sprites. */
export function addFilmLook(scene: Scene, camera: Camera): DefaultRenderingPipeline {
  const pipeline = new DefaultRenderingPipeline('filmLook', true, scene, [camera]);
  pipeline.fxaaEnabled = false;
  pipeline.samples = 4;
  pipeline.sharpenEnabled = true;
  pipeline.sharpen.edgeAmount = 0.35;
  pipeline.imageProcessingEnabled = true;
  const ip = pipeline.imageProcessing;
  // No ACES: it rolls saturated colors toward pastel, and the meme characters lost their punch.
  ip.toneMappingEnabled = false;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_STANDARD;
  ip.exposure = 1.0;
  ip.contrast = 1.12;
  ip.vignetteEnabled = true;
  ip.vignetteWeight = 0.5;
  ip.vignetteColor = new Color4(0.02, 0, 0.06, 0);
  return pipeline;
}
