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
} from "@babylonjs/core";
import { DEFAULT_GIFT_TIERS, type GiftTierConfig } from "@neon/contracts";

export type GiftTier = GiftTierConfig;

let giftTiers: GiftTier[] = DEFAULT_GIFT_TIERS.map((t) => ({ ...t }));
let wingsVisible = true;

export function setGiftTiers(tiers: GiftTier[]): void {
  giftTiers = tiers.length ? tiers.map((t) => ({ ...t })) : DEFAULT_GIFT_TIERS.map((t) => ({ ...t }));
}

export function setWingsVisible(visible: boolean): void {
  wingsVisible = visible;
}

export function areWingsVisible(): boolean {
  return wingsVisible;
}

export function tierFor(sessionTotal: number): GiftTier | null {
  let tier: GiftTier | null = null;
  for (const t of giftTiers) if (sessionTotal >= t.min) tier = t;
  return tier;
}

/** Own texture per mesh so disposing one character cannot blank everyone else's wings. */
function wingTexture(scene: Scene, name: string): Texture {
  const tex = new Texture(
    `/decor/${name}.png`,
    scene,
    false,
    true,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  tex.hasAlpha = true;
  return tex;
}

function noGlow(scene: Scene, mesh: Mesh): void {
  (scene.metadata as { glow?: GlowLayer } | null)?.glow?.addExcludedMesh(mesh);
}

/** Wings behind the sprite plus a title plate over the head, swapped as the viewer climbs tiers. */
export class GiftDecor {
  private wings: Mesh | null = null;
  private title: Mesh | null = null;
  private current: GiftTier | null = null;
  private gen = 0;

  constructor(
    private scene: Scene,
    private id: string,
    private body: Mesh,
    private root: TransformNode,
    private spriteWidth: number,
  ) {}

  get tier(): GiftTier | null {
    return this.current;
  }

  /** Show or hide wing meshes after the admin toggle, without rebuilding. */
  refreshVisibility(): void {
    this.wings?.setEnabled(wingsVisible);
  }

  /** Returns true when the tier went up, so the caller can celebrate. */
  apply(sessionTotal: number, force = false): boolean {
    const next = tierFor(sessionTotal);
    if (!next) {
      this.clear();
      return false;
    }
    const same = this.current?.min === next.min && this.current?.wings === next.wings && this.wings;
    if (same && !force) {
      this.refreshVisibility();
      return false;
    }
    const climbed = !this.current || next.min > this.current.min;
    this.current = next;
    this.setWings(next);
    this.setTitle(next);
    this.root.scaling.setAll(next.scale);
    this.refreshVisibility();
    return climbed;
  }

  private clear(): void {
    this.wings?.dispose(false, true);
    this.title?.dispose(false, true);
    this.wings = null;
    this.title = null;
    this.current = null;
    this.root.scaling.setAll(1);
  }

  private setWings(tier: GiftTier): void {
    this.wings?.dispose(false, true);
    const width = this.spriteWidth * 2.1;
    const aspect = tier.wings === "energy-wings-v2" ? 0.5 : 0.455;
    const tag = `${this.id}-${++this.gen}`;
    const wings = MeshBuilder.CreatePlane(
      `wings-${tag}`,
      { width, height: width * aspect },
      this.scene,
    );
    wings.parent = this.body;
    // Behind the sprite (the billboard faces the camera with its +Z side), level with the shoulders.
    wings.position.set(0, 0.28, -0.08);
    // Transparent meshes draw low alphaIndex first, so the character always lands on top.
    wings.alphaIndex = 0;
    const mat = new StandardMaterial(`wingsMat-${tag}`, this.scene);
    const tex = wingTexture(this.scene, tier.wings);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = Color3.White();
    mat.diffuseColor = Color3.Black();
    mat.useAlphaFromDiffuseTexture = true;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    mat.alpha = 0.92;
    wings.material = mat;
    noGlow(this.scene, wings);
    this.wings = wings;
  }

  private setTitle(tier: GiftTier): void {
    this.title?.dispose(false, true);
    const tag = `${this.id}-${this.gen}`;
    const plate = MeshBuilder.CreatePlane(
      `title-${tag}`,
      { width: 1.25, height: 0.24 },
      this.scene,
    );
    plate.parent = this.root;
    plate.position.y = 2.58;
    plate.billboardMode = Mesh.BILLBOARDMODE_ALL;
    const tex = new DynamicTexture(
      `titleTex-${tag}`,
      { width: 320, height: 64 },
      this.scene,
      false,
    );
    tex.hasAlpha = true;
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 320, 64);
    ctx.fillStyle = "rgba(14, 4, 24, 0.82)";
    ctx.beginPath();
    ctx.moveTo(24, 6);
    ctx.lineTo(296, 6);
    ctx.lineTo(314, 32);
    ctx.lineTo(296, 58);
    ctx.lineTo(24, 58);
    ctx.lineTo(6, 32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tier.color;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = tier.color;
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tier.title, 160, 34);
    tex.update(true);
    const mat = new StandardMaterial(`titleMat-${tag}`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = Color3.White();
    mat.diffuseColor = Color3.Black();
    mat.useAlphaFromDiffuseTexture = true;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    plate.material = mat;
    noGlow(this.scene, plate);
    this.title = plate;
  }
}
