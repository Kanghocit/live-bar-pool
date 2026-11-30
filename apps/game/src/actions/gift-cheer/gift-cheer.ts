import { Color3, DynamicTexture, Material, Mesh, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core';
import type { SpawnManager } from '../../characters/spawn-manager';

const FLOOR = new Vector3(0, 0.445, -2.2);

/** Short pop on the light floor for a gift that has not reached the money gun yet. */
export class GiftCheerAction {
  private busy = false;

  constructor(
    private spawns: SpawnManager,
    private onBanner: (name: string | null) => void,
  ) {}

  get isBusy(): boolean {
    return this.busy;
  }

  async play(
    donorName: string,
    giftName = 'qua',
    progress = 0,
    progressMax = 10,
    avatar?: string,
    userId?: string,
  ): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.onBanner(donorName);
    const actor = this.spawns.placeViewer(userId || donorName, donorName, 'bar', avatar);
    if (!actor) {
      this.finish();
      return;
    }
    // A viewer already walking to the bar keeps walking; only the bubble shows.
    const travelling = actor.pinned;
    if (!travelling) {
      actor.pinned = true;
      actor.root.position = FLOOR.clone();
      actor.setState('jump', 1500);
    }
    const bubble = this.bubble(actor, giftName, progress, progressMax);
    await wait(1500);
    bubble?.dispose(false, true);
    if (!travelling) {
      actor.pinned = false;
      // Walk off the podium lane so the next money-gun shooter stays visible.
      actor.target = new Vector3(Math.random() < 0.5 ? -3.6 : 3.6, FLOOR.y, -2.6);
      actor.setState('walk', 2200);
    }
    this.finish();
  }

  private bubble(
    actor: ReturnType<SpawnManager['spawn']> & object,
    giftName: string,
    progress: number,
    progressMax: number,
  ): Mesh | null {
    if (!actor) return null;
    const scene = actor.root.getScene();
    const plane = MeshBuilder.CreatePlane(`cheer-${actor.id}`, { width: 1.3, height: 0.28 }, scene);
    plane.parent = actor.root;
    plane.position.y = 2.62;
    plane.billboardMode = 7;
    const tex = new DynamicTexture(`cheerTex-${actor.id}`, { width: 384, height: 80 }, scene, false);
    tex.hasAlpha = true;
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 384, 80);
    ctx.fillStyle = 'rgba(18, 6, 28, 0.88)';
    ctx.fillRect(4, 4, 376, 72);
    ctx.fillStyle = '#ff7ad1';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(giftName.slice(0, 16), 192, 26);
    ctx.fillStyle = '#9ffcff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${Math.round(progress)}/${Math.round(progressMax)} toi Money Gun`, 192, 56);
    tex.update(true);
    const mat = new StandardMaterial(`cheerMat-${actor.id}`, scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.useAlphaFromDiffuseTexture = true;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    plane.material = mat;
    return plane;
  }

  private finish(): void {
    this.busy = false;
    this.onBanner(null);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
