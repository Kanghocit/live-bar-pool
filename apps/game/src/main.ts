import type { ChatLine, GameCommand, ServerConfig } from '@neon/contracts';
import { addFilmLook, createEngine, createScene } from './core/engine';
import { createCameraRig } from './camera/main-camera';
import { buildBlockout } from './scene/blockout';
import { SpawnManager } from './characters/spawn-manager';
import { MoneyGunAction } from './actions/money-gun/money-gun';
import { WaterSlideAction } from './actions/water-slide/water-slide';
import { DivingAction } from './actions/diving/diving';
import { GiftCheerAction } from './actions/gift-cheer/gift-cheer';
import { GameWsClient, resolveWsUrl } from './net/ws-client';
import { preloadMemeSkins } from './characters/meme-skins';
import { setGiftTiers, setWingsVisible } from './characters/gift-decor';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const donorBanner = document.getElementById('donor-banner')!;

const engine = createEngine(canvas);
const scene = createScene(engine);
const cameras = createCameraRig(scene, canvas);
const world = buildBlockout(scene);
addFilmLook(scene, cameras.main);
const spawns = new SpawnManager(scene, 5, 10);
await preloadMemeSkins();
spawns.ensureAmbient(6);
spawns.spawnResidentDj(world.djAnchor);
const party = (level: number) => world.setPartyBoost(level);
if (import.meta.env.DEV) (window as unknown as { __neon: unknown }).__neon = { spawns, world };

function showBanner(name: string | null): void {
  if (!name) {
    donorBanner.classList.remove('show');
    donorBanner.textContent = '';
    return;
  }
  donorBanner.textContent = `★ ${name} ★`;
  donorBanner.classList.add('show');
}

let noticeTimer = 0;
spawns.onNotice = (text) => {
  showBanner(text);
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => showBanner(null), 2600);
};

let particleLimit = 200;
const moneyGun = new MoneyGunAction({
  scene,
  spawns,
  cameras,
  podium: world.podium,
  particleLimit,
  onBanner: showBanner,
  onParty: party,
});
const waterSlide = new WaterSlideAction(
  scene,
  spawns,
  cameras,
  world.slideStart,
  world.slideEnd,
  world.poolCenter,
  showBanner,
  world.slidePath,
  party,
);
const cheer = new GiftCheerAction(spawns, showBanner);
const diving = new DivingAction(
  scene,
  spawns,
  cameras,
  world.diveBoard,
  world.poolCenter,
  showBanner,
  party,
);

const actionQueue: GameCommand[] = [];
let draining = false;

async function drainQueue(): Promise<void> {
  if (draining) return;
  draining = true;
  while (actionQueue.length) {
    const cmd = actionQueue.shift()!;
    if (cmd.action === 'money_gun') {
      moneyGun.setParticleLimit(particleLimit);
      await moneyGun.play(cmd.donorName, viewerKey(cmd), cmd.durationMs, cmd.avatar);
    } else if (cmd.action === 'water_slide') {
      await waterSlide.play(cmd.donorName, cmd.durationMs, viewerKey(cmd), cmd.avatar);
    } else if (cmd.action === 'diving') {
      await diving.play(cmd.donorName, cmd.durationMs, viewerKey(cmd), cmd.avatar);
    } else if (cmd.action === 'gift_cheer') {
      await cheer.play(cmd.donorName, cmd.giftName, cmd.progress, cmd.progressMax, cmd.avatar, cmd.userId);
    }
  }
  draining = false;
}

/** Every command from the same viewer drives the same character. */
function viewerKey(cmd: GameCommand): string {
  return cmd.userId || cmd.donorName;
}

function handleCommand(cmd: GameCommand): void {
  console.log('[game] command', cmd);
  if (cmd.action === 'gift_tier') {
    spawns.applyGift(viewerKey(cmd), cmd.donorName, cmd.sessionTotal || 0, cmd.avatar);
    return;
  }
  if (cmd.action === 'dj_leave') {
    spawns.leaveDj(viewerKey(cmd));
    return;
  }
  if (cmd.action === 'dj_takeover') {
    showBanner(`DJ ${cmd.donorName}`);
    party(1);
    window.setTimeout(() => {
      showBanner(null);
      party(0);
    }, 3500);
    void spawns.takeDj(viewerKey(cmd), cmd.donorName, world.djAnchor, cmd.avatar);
    return;
  }
  if (cmd.action === 'swap_skin') {
    spawns.cycleSkin(viewerKey(cmd), cmd.donorName, cmd.avatar);
    return;
  }
  if (cmd.action === 'join_bar' || cmd.action === 'join_pool' || cmd.action === 'join_rest') {
    spawns.placeViewer(
      viewerKey(cmd),
      cmd.donorName,
      cmd.action === 'join_bar' ? 'bar' : cmd.action === 'join_pool' ? 'water' : 'lounge',
      cmd.avatar,
    );
    return;
  }
  actionQueue.push(cmd);
  void drainQueue();
}

function applyServerConfig(cfg: ServerConfig): void {
  particleLimit = cfg.moneyGun?.particleLimit || 200;
  if (cfg.giftTiers?.length) setGiftTiers(cfg.giftTiers);
  setWingsVisible(cfg.showWings !== false);
  spawns.reapplyDecor();
}

const ws = new GameWsClient(
  resolveWsUrl(),
  handleCommand,
  () => undefined,
  applyServerConfig,
);
/**
 * Live chat shows as a speech bubble over the speaker. Action keywords never arrive here —
 * the server only broadcasts ordinary chat. First-time talkers appear on the bar floor.
 */
function pushChat(line: ChatLine): void {
  const key = line.userId || line.nickname;
  if (!spawns.say(key, line.text)) {
    spawns.placeViewer(key, line.nickname, 'bar', line.avatar);
    spawns.say(key, line.text);
  }
}

ws.onChat = pushChat;
ws.connect();

const safeGuide = document.querySelector('#hud .safe') as HTMLElement | null;
window.addEventListener('keydown', (e) => {
  if ((e.key === 'g' || e.key === 'G') && safeGuide) {
    safeGuide.style.display = safeGuide.style.display === 'none' ? '' : 'none';
  }
});

/** Every ~10 s the wide shot drifts in on someone: viewers first, guests otherwise. */
let peekIndex = 0;
window.setInterval(() => {
  if (draining || !cameras.idle) return;
  const people = spawns.list().filter((a) => a.root.isEnabled() && a.id !== 'resident-dj');
  const viewers = people.filter((a) => a.id.startsWith('viewer-'));
  const pool = viewers.length ? viewers : people;
  if (!pool.length) return;
  const pick = pool[peekIndex++ % pool.length];
  cameras.peek(pick.root.position);
}, 10000);

let last = performance.now();
engine.runRenderLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.update(dt, now);
  cameras.update(dt, now);
  spawns.update(dt);
  const pulse = Math.sin(now / 1400) * 0.004;
  scene.clearColor.r = 0.012 + pulse;
  scene.clearColor.g = 0.01;
  scene.clearColor.b = 0.04 + pulse;
  scene.render();
});
