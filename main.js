// 全力アスレチック：横スクロールで走って、障害物をよけるゲーム。
import { settings } from './settings.js';
import { SKINS, skinById, drawRunnerSkin, skinTrail, quietFeet } from './skins.js';
import { MEDALS } from './medals.js';
import { STAGES } from './stages.js';

// ================= 画面の大きさ =================
// ゲームの中の「高さ」はいつも 360。画面に合わせて拡大する。
const H = 360;
const GROUND = 290;              // 地面の高さ（上からの位置）
const PX = 110;                  // 走る人の左はしの位置
const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
let W = 640, scale = 1, dpr = 1, offsetY = 0, viewH = H;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = window.innerWidth, ch = window.innerHeight;
  // 横長なら高さに合わせる。縦長なら、横幅に 560 は入るように縮める（上に空が広がる）
  scale = Math.min(ch / H, cw / 560);
  W = cw / scale;
  viewH = ch / scale;
  offsetY = viewH - H;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
}
window.addEventListener('resize', resize);
resize();

// ================= 小道具 =================
function makeRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const srand = makeRandom(2026); // 背景用（毎回同じ景色）
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 保存（使えない環境でも止まらないように）
function loadBest() { try { return Number(localStorage.getItem('run.best')) || 0; } catch { return 0; } }
function saveBest(v) { try { localStorage.setItem('run.best', String(v)); } catch { /* 保存できなくても遊べる */ } }
// 魔界のハイスコアと、魔界で遊んだ回数（settings.demonPlays 回で悪魔のスキン）
let bestMakai = 0, makaiPlays = 0;
try {
  bestMakai = Number(localStorage.getItem('run.bestMakai')) || 0;
  makaiPlays = Number(localStorage.getItem('run.makaiPlays')) || 0;
} catch { /* 読めなくても遊べる */ }
const saveMakai = () => {
  try { localStorage.setItem('run.bestMakai', String(bestMakai)); localStorage.setItem('run.makaiPlays', String(makaiPlays)); } catch { /* 保存できなくても遊べる */ }
};
// 貯めた星と持ち物（死んでも消えない）
// ロボットファクトリーのハイスコア（現世・魔界とは別）
let bestFactory = 0;
try { bestFactory = Number(localStorage.getItem('run.bestFactory')) || 0; } catch { /* 読めなくても遊べる */ }
const saveBestFactory = () => { try { localStorage.setItem('run.bestFactory', String(bestFactory)); } catch { /* 保存できなくても遊べる */ } };

function loadWallet() { try { return Number(localStorage.getItem('run.stars')) || 0; } catch { return 0; } }
function loadBag() {
  const bag = { rocket: 0, shield: 0, magnet: 0, slow: 0, shoes: 0, clover: 0, star: 0, bomb: 0 };
  try { Object.assign(bag, JSON.parse(localStorage.getItem('run.items') || '{}')); } catch { /* 壊れていたら空にする */ }
  return bag;
}
function saveShop() {
  try {
    localStorage.setItem('run.stars', String(wallet));
    localStorage.setItem('run.items', JSON.stringify(bag));
  } catch { /* 保存できなくても遊べる */ }
}
let wallet = loadWallet();
const bag = loadBag();

// 着替え（持っているスキンと、今着ているスキン）
function loadJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}
function saveJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } }
const wardrobe = loadJSON('run.skins', { owned: ['normal'], wear: 'normal' });
// 集めた電子機器の数（それぞれ settings.gadgetGoal 個で、そのスキンが現れる）
const gadgets = { pc: 0, tv: 0, oven: 0, ...loadJSON('run.gadgets', {}) };
const GADGETS = {
  pc: { icon: '💻', name: 'パソコン', skin: 'パソコンマン' },
  tv: { icon: '📺', name: 'テレビ', skin: 'テレビマン' },
  oven: { icon: '♨️', name: 'レンジ', skin: 'レンジマン' },
};
if (!Array.isArray(wardrobe.owned)) wardrobe.owned = ['normal'];
if (!wardrobe.owned.includes('normal')) wardrobe.owned.unshift('normal');
if (!wardrobe.owned.includes(wardrobe.wear)) wardrobe.wear = 'normal';
const saveWardrobe = () => saveJSON('run.skins', wardrobe);
// ロボットアパート：open（開いたか）と、住んでいるロボット（最大 5 体）
const apart = { open: false, rooms: [], ...loadJSON('run.apart', {}) };
const saveApart = () => saveJSON('run.apart', apart);
const APART_ROOMS = 5;
const robotLv = (id) => (apart.rooms.find((r) => r.id === id) || { lv: 0 }).lv;
// ロボットのレベルに合わせて、アイテムの効果を何倍にするか（Lv1 で 1.2 倍 … Lv5 で 2 倍）
const robotBoost = (id) => 1 + (robotLv(id) * settings.robotPower) / 100;

// 合計の回数（メダル用）：ジャンプした回数・遊んだ回数
const counts = loadJSON('run.counts', { jumps: 0, plays: 0 });
const saveCounts = () => saveJSON('run.counts', counts);

// アイテムを使った回数（合計）。settings.heroUses 回でひみつのスキンが現れる
let itemUses = 0;
try { itemUses = Math.max(0, parseInt(localStorage.getItem('run.itemUses') || '0', 10) || 0); } catch { /* 読めなくても遊べる */ }
const heroLocked = () => !wardrobe.owned.includes('hero');
const usesLeft = () => Math.max(0, settings.heroUses - itemUses);
function countItemUse(n = 1) {
  if (n <= 0) return;
  itemUses += n;
  try { localStorage.setItem('run.itemUses', String(itemUses)); } catch { /* 保存できなくても遊べる */ }
  if (itemUses >= 10) award('items10');
  if (heroLocked() && itemUses >= settings.heroUses) unlockSecret('hero', '🛡️ 盾のヒーロー、出動！');
}
// ひみつのスキンが現れる（帯・ファンファーレ・紙吹雪）
function unlockSecret(id, text) {
  if (G.stage === 'tutorial' || wardrobe.owned.includes(id)) return; // チュートリアルの走りでは現れない
  wardrobe.owned.push(id);
  saveWardrobe();
  G.kmText = text; G.kmT = 2.2;
  sfx.hero();
  confetti(innerWidth / 2, innerHeight / 3, 80);
  updateShopTexts();
}

// メダル（取った日時）と、今までに集めた星の合計
const medals = loadJSON('run.medals', {});
let totalStars = 0;
try { totalStars = Number(localStorage.getItem('run.totalStars')) || 0; } catch { /* なくてもいい */ }
const saveTotalStars = () => { try { localStorage.setItem('run.totalStars', String(totalStars)); } catch { /* 保存できなくても遊べる */ } };

// ================= 音（ファイルを使わず合成） =================
let actx = null, noiseBuf = null;
function audioStart() {
  if (actx) { actx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  const len = actx.sampleRate;
  noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}
function tone(type, f1, f2, dur, vol) {
  if (!actx) return;
  const t = actx.currentTime;
  // スロー時計の間は、音も低くなる
  if (G.slowT > 0) { f1 *= 0.7; f2 *= 0.7; dur *= 1.3; }
  const o = actx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, freq, type = 'lowpass') {
  if (!actx) return;
  const t = actx.currentTime;
  const s = actx.createBufferSource();
  s.buffer = noiseBuf;
  const f = actx.createBiquadFilter();
  f.type = type; f.frequency.value = freq;
  const g = actx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(actx.destination);
  s.start(t, Math.random() * 0.5, dur + 0.05);
}
const sfx = {
  jump: () => tone('square', 380, 760, 0.12, 0.08),
  jump2: () => tone('square', 560, 1120, 0.12, 0.08),
  slide: () => noise(0.25, 0.25, 1800, 'bandpass'),
  land: () => noise(0.06, 0.15, 500),
  ping: () => { tone('sine', 1320, 1320, 0.1, 0.15); setTimeout(() => tone('sine', 1980, 1980, 0.18, 0.15), 90); },
  bonus: () => { tone('triangle', 880, 1760, 0.15, 0.15); },
  crash: () => { noise(0.5, 0.6, 700); tone('sawtooth', 160, 40, 0.5, 0.25); },
  coin: () => { tone('square', 988, 988, 0.06, 0.06); setTimeout(() => tone('square', 1319, 1319, 0.16, 0.06), 60); },
  buy: () => { tone('triangle', 660, 660, 0.08, 0.15); setTimeout(() => tone('triangle', 880, 880, 0.08, 0.15), 80); setTimeout(() => tone('triangle', 1320, 1320, 0.2, 0.15), 160); },
  nope: () => tone('square', 200, 150, 0.2, 0.08),
  rocket: () => { noise(settings.rocketTime, 0.35, 500); tone('sawtooth', 70, 220, settings.rocketTime, 0.08); },
  shieldBreak: () => { tone('sine', 1500, 300, 0.4, 0.2); noise(0.2, 0.3, 3000, 'highpass'); },
  magnet: () => { tone('sine', 300, 900, 0.3, 0.15); },
  slow: () => { tone('sine', 900, 200, 0.6, 0.15); for (let i = 0; i < 5; i++) setTimeout(() => tone('square', 1800, 1800, 0.03, 0.04), 200 + i * 220); },
  boing: () => { tone('sine', 180, 720, 0.35, 0.22); tone('triangle', 360, 1100, 0.3, 0.08); },
  buzz: () => { noise(0.6, 0.12, 900, 'bandpass'); tone('sawtooth', 210, 230, 0.6, 0.025); },
  roll: () => { noise(0.4, 0.15, 180); },
  swoosh: () => { noise(0.25, 0.12, 1200, 'bandpass'); },
  km: () => { [784, 988, 1175].forEach((f, i) => setTimeout(() => tone('triangle', f, f, 0.12, 0.12), i * 70)); },
  medal: () => {
    // ファンファーレ
    const notes = [[523, 0], [659, 110], [784, 220], [1047, 330], [784, 480], [1047, 560]];
    for (const [f, d] of notes) setTimeout(() => { tone('square', f, f, 0.16, 0.06); tone('triangle', f / 2, f / 2, 0.18, 0.1); }, d);
  },
  // 海
  waveWarn: () => { noise(1.2, 0.18, 600); tone('sine', 220, 330, 0.5, 0.08); },
  splash: () => { noise(1.1, 0.55, 900); noise(0.5, 0.3, 3000, 'highpass'); tone('sine', 240, 60, 0.7, 0.2); },
  surface: () => { for (let i = 0; i < 8; i++) setTimeout(() => tone('sine', 400 + Math.random() * 600, 1200 + Math.random() * 800, 0.07, 0.07), i * 60); setTimeout(() => { noise(0.2, 0.35, 1500); tone('triangle', 700, 350, 0.2, 0.12); }, 500); },
  bubble: () => { tone('sine', 320, 1000, 0.08, 0.13); },
  puffUp: () => { tone('triangle', 180, 620, 0.35, 0.12); },
  gadget: () => { [880, 1320, 1760].forEach((f, i) => setTimeout(() => tone('square', f, f, 0.06, 0.06), i * 60)); setTimeout(() => tone('sine', 2200, 2200, 0.15, 0.08), 200); },
  // 魔界：低い鐘と、うなる風
  makai: () => { tone('sawtooth', 110, 55, 1.2, 0.08); tone('sine', 82, 80, 1.4, 0.12); setTimeout(() => noise(1.0, 0.06, 400), 100); },
  // 現世：明るい鳥のさえずり
  morning: () => { [2200, 2600, 2400, 3000].forEach((f, i) => setTimeout(() => tone('sine', f, f * 1.15, 0.08, 0.06), i * 90)); },
  star: () => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => setTimeout(() => tone('square', f, f, 0.08, 0.06), i * 55)); },
  bomb: () => { noise(0.8, 0.35, 300); tone('sawtooth', 120, 40, 0.6, 0.15); },
  smash: () => { noise(0.18, 0.2, 1200); tone('square', 300, 120, 0.12, 0.06); },
  chest: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone('triangle', f, f, 0.14, 0.13), i * 70)); },
  shark: () => { tone('sawtooth', 110, 104, 0.35, 0.07); setTimeout(() => tone('sawtooth', 117, 110, 0.35, 0.07), 380); },
  hero: () => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone('square', f, f, i === 6 ? 0.5 : 0.13, 0.07), i * 110)); },
  roar: () => { tone('sawtooth', 160, 70, 0.7, 0.12); tone('square', 110, 55, 0.6, 0.05); noise(0.7, 0.2, 500); },
  leaves: () => { noise(1.0, 0.12, 2500, 'highpass'); setTimeout(() => noise(0.8, 0.08, 3500, 'highpass'), 250); },
  // ロボットファクトリー：機械が起動する音／ロボットが走ってくる「ウィーン」
  factory: () => { [196, 262, 392, 523].forEach((f, i) => setTimeout(() => tone('square', f, f * 1.02, 0.12, 0.05), i * 90)); noise(0.5, 0.06, 2500, 'highpass'); },
  whir: () => { tone('sawtooth', 300, 700, 0.45, 0.04); tone('sine', 600, 1300, 0.45, 0.05); },
  wear: () => { [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => tone('sine', f, f * 1.01, 0.1, 0.12), i * 50)); },
};
// スキンごとのジャンプの音
const jumpSounds = {
  normal: (second) => (second ? sfx.jump2() : sfx.jump()),
  bubble: (second) => { tone('sine', second ? 500 : 300, second ? 1400 : 1000, 0.1, 0.18); setTimeout(() => tone('sine', 900, 1800, 0.06, 0.08), 60); },
  ninja: () => noise(0.12, 0.12, 2500, 'highpass'),
  whistle: (second) => { tone('sine', second ? 1180 : 980, second ? 1240 : 1020, 0.25, 0.09); tone('sine', second ? 1480 : 1230, second ? 1540 : 1270, 0.25, 0.06); noise(0.2, 0.08, 3000, 'highpass'); },
  synth: (second) => { tone('sawtooth', second ? 300 : 200, second ? 1600 : 1200, 0.15, 0.06); tone('sine', 2400, 600, 0.12, 0.05); },
  captain: (second) => { tone('triangle', second ? 880 : 660, second ? 1760 : 1320, 0.16, 0.1); setTimeout(() => tone('sine', second ? 2640 : 1980, second ? 2700 : 2040, 0.18, 0.06), 70); noise(0.12, 0.06, 5000, 'highpass'); },
  shield: (second) => { tone('triangle', second ? 2100 : 1800, second ? 2050 : 1750, 0.25, 0.08); tone('sine', second ? 3150 : 2700, second ? 3100 : 2650, 0.2, 0.04); noise(0.05, 0.08, 4000, 'highpass'); },
  rope: (second) => { noise(0.14, 0.1, second ? 2600 : 1800, 'bandpass'); tone('sine', second ? 520 : 380, second ? 1300 : 1000, 0.12, 0.07); },
  beep: (second) => { tone('square', second ? 1320 : 990, second ? 1320 : 990, 0.06, 0.05); setTimeout(() => tone('square', second ? 1760 : 1320, second ? 1760 : 1320, 0.06, 0.05), 60); },
  channel: (second) => { noise(0.1, 0.12, 3000, 'highpass'); tone('square', second ? 600 : 400, second ? 600 : 400, 0.04, 0.04); },
  ding: (second) => { tone('sine', second ? 2349 : 1760, second ? 2349 : 1760, 0.4, 0.1); tone('sine', second ? 4698 : 3520, second ? 4698 : 3520, 0.25, 0.03); },
  demon: (second) => { tone('sawtooth', second ? 140 : 90, second ? 70 : 45, 0.25, 0.08); noise(0.15, 0.1, 700); },
  chime: (second) => { tone('triangle', second ? 1568 : 1319, second ? 1568 : 1319, 0.18, 0.12); setTimeout(() => tone('triangle', 2093, 2093, 0.2, 0.08), 60); },
};
function jumpSound(second) { (jumpSounds[skinById(wardrobe.wear).jump] || jumpSounds.normal)(second); }

// ================= 背景（遠くほどゆっくり流れる） =================
// 山や木の形は、いくつかの波を重ねて作る
function ridge(seed, amps) {
  const r = makeRandom(seed);
  const waves = amps.map(([amp, len]) => ({ amp, f: (Math.PI * 2) / len, ph: r() * 100 }));
  return (x) => waves.reduce((s, w) => s + Math.sin(x * w.f + w.ph) * w.amp, 0);
}
const farRidge = ridge(11, [[38, 900], [18, 340], [7, 120]]);
const midRidge = ridge(22, [[30, 620], [16, 230], [6, 80]]);
const stars = Array.from({ length: 140 }, () => ({ x: srand(), y: srand() * 0.75, r: 0.4 + srand() * 1.2, tw: srand() * 6 }));
const clouds = Array.from({ length: 9 }, () => ({ x: srand() * 2400, y: 30 + srand() * 110, s: 0.6 + srand() * 0.9 }));
const trees = Array.from({ length: 40 }, (_, i) => ({ x: i * 60 + srand() * 40, h: 34 + srand() * 36, w: 18 + srand() * 10 }));

// 夕方 → 夜 の色（t：0 = 夕方、1 = 夜）。色はステージごと（stages.js）
const stage = () => STAGES[G.stage] || STAGES.normal;
// 色が 3 つの時は 朝(0) → 夕方(0.5) → 夜(1)、2 つの時は 夕方(0) → 夜(1)
function col(k, t) {
  const c = stage().pal[k];
  if (c.length === 3) return t < 0.5 ? mix(c[0], c[1], t * 2) : mix(c[1], c[2], (t - 0.5) * 2);
  return mix(c[0], c[1], t);
}

function drawBackground(scroll, night, time) {
  // 空
  const sky = ctx.createLinearGradient(0, -offsetY, 0, GROUND);
  sky.addColorStop(0, col('skyTop', night));
  sky.addColorStop(0.55, col('skyMid', night));
  sky.addColorStop(1, col('skyLow', night));
  ctx.fillStyle = sky;
  ctx.fillRect(0, -offsetY, W, viewH);

  // 星（夜になるほど見える・またたく）
  if (night > 0.15) {
    for (const s of stars) {
      const a = clamp((night - 0.15) * 1.6, 0, 1) * (0.55 + 0.45 * Math.sin(time * 2 + s.tw));
      ctx.fillStyle = `rgba(255,255,240,${a})`;
      const sx = ((s.x * W * 1.3 - scroll * 0.01) % (W * 1.3) + W * 1.3) % (W * 1.3);
      ctx.beginPath();
      ctx.arc(sx, -offsetY + s.y * (GROUND + offsetY), s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 太陽（朝はまぶしく光の筋を出し、速くなるにつれて夕日になって沈む）と月
  const morning = clamp(1 - night * 2, 0, 1); // 朝らしさ（1 = すごい朝 → 0 = 夕方）
  const sunY = 120 + night * 200 - morning * 30;
  const sunX = W * 0.72;
  if (morning > 0) {
    // 光の筋（ゆっくり回る）
    ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(time * 0.05);
    ctx.fillStyle = `rgba(255,250,210,${0.22 * morning})`;
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -W); ctx.lineTo(14, -W); ctx.fill();
    }
    ctx.restore();
  }
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 140 + morning * 60);
  glow.addColorStop(0, `rgba(255,${Math.round(230 + morning * 25)},${Math.round(160 + morning * 80)},${0.75 * (1 - night) + morning * 0.2})`);
  glow.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 210, sunY - 210, 420, 420);
  ctx.fillStyle = `rgba(255,${Math.round(236 + morning * 19)},${Math.round(180 + morning * 60)},${1 - night * 0.8})`;
  ctx.beginPath(); ctx.arc(sunX, sunY, 30 + morning * 6, 0, Math.PI * 2); ctx.fill();
  if (night > 0.4) {
    const a = clamp((night - 0.4) * 2, 0, 1);
    const mx = W * 0.5, my = 55 - offsetY * 0.5; // スコアと重ならない真ん中あたり
    const mg = ctx.createRadialGradient(mx, my, 5, mx, my, 70);
    mg.addColorStop(0, `rgba(220,230,255,${0.35 * a})`);
    mg.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(mx - 80, my - 80, 160, 160);
    ctx.fillStyle = `rgba(240,244,255,${a})`;
    ctx.beginPath(); ctx.arc(mx, my, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col('skyTop', night);
    ctx.beginPath(); ctx.arc(mx + 7, my - 4, 14, 0, Math.PI * 2); ctx.fill(); // 三日月にする
  }

  // 雲
  for (const c of clouds) {
    const span = 2400;
    const cx = ((c.x - scroll * 0.06) % span + span) % span - 200;
    if (cx > W + 200) continue;
    // 朝は真っ白な雲、夕方はピンク、夜はうす暗く
    const cm = clamp(1 - night * 2, 0, 1);
    ctx.fillStyle = `rgba(255,${Math.round(220 - night * 80 + cm * 35)},${Math.round(210 - night * 40 + cm * 45)},${0.55 - night * 0.35 + cm * 0.35})`;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * 26 * c.s, c.y + Math.sin(i * 1.7) * 6 * c.s, 30 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 朝だけ：鳥の群れ（V の字）と、キラキラする朝の光の粒
  const morningA = clamp(1 - night * 2.5, 0, 1);
  if (morningA > 0) {
    ctx.strokeStyle = `rgba(40,50,80,${0.7 * morningA})`; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let f = 0; f < 2; f++) {
      const span = W + 600;
      const fx = ((time * (40 + f * 15) + f * 500) % span) - 200;   // 左から右へ横切る
      const fy = 70 + f * 40 + Math.sin(time * 0.6 + f) * 8;
      for (let i = 0; i < 5; i++) {
        const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
        const bx = fx - row * 16, by = fy + side * row * 9;
        const wing = Math.sin(time * 10 + i) * 3;
        ctx.beginPath(); ctx.moveTo(bx - 6, by - 2 - wing); ctx.quadraticCurveTo(bx - 3, by - 4, bx, by); ctx.quadraticCurveTo(bx + 3, by - 4, bx + 6, by - 2 - wing); ctx.stroke();
      }
    }
    for (const s of stars.slice(0, 30)) {
      const a = morningA * (0.3 + 0.3 * Math.sin(time * 3 + s.tw));
      ctx.fillStyle = `rgba(255,255,220,${a})`;
      const sx = ((s.x * W * 1.3 - scroll * 0.03) % (W * 1.3) + W * 1.3) % (W * 1.3);
      ctx.beginPath(); ctx.arc(sx, 40 + s.y * 180, s.r * 1.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 遠くの山
  drawRidge(farRidge, scroll * 0.12, 200, col('far', night));
  // 山のかすみ
  const haze = ctx.createLinearGradient(0, 170, 0, GROUND);
  haze.addColorStop(0, 'rgba(255,170,140,0)');
  const hm = clamp(1 - night * 2, 0, 1); // 朝は白っぽいもや
  haze.addColorStop(1, `rgba(${Math.round(255 - night * 200)},${Math.round(170 - night * 120 + hm * 70)},${Math.round(160 - night * 60 + hm * 80)},0.35)`);
  ctx.fillStyle = haze; ctx.fillRect(0, 170, W, GROUND - 170);
  // 近くの山
  drawRidge(midRidge, scroll * 0.25, 232, col('mid', night));

  // 木の並び
  ctx.fillStyle = col('trees', night);
  const tspan = 2400, ts = scroll * 0.5;
  for (const t of trees) {
    const x = ((t.x - ts) % tspan + tspan) % tspan - 40;
    if (x > W + 40) continue;
    const base = GROUND - 4;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.lineTo(x + t.w / 2, base - t.h);
    ctx.lineTo(x + t.w, base);
    ctx.fill();
    ctx.fillRect(x + t.w / 2 - 2, base - 6, 4, 8);
  }
  ctx.fillRect(0, GROUND - 6, W, 6);
}

function drawRidge(fn, sx, baseY, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, GROUND);
  for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, baseY - fn(x + sx));
  ctx.lineTo(W, GROUND);
  ctx.closePath();
  ctx.fill();
}

// 地面（穴の所は切れている）
function drawGround(scroll, night, pits) {
  // 穴の区間を除いて描く
  const gaps = pits.map((p) => [p.x, p.x + p.w]).sort((a, b) => a[0] - b[0]);
  let x = 0;
  const segs = [];
  for (const [a, b] of gaps) { if (a > x) segs.push([x, Math.min(a, W)]); x = Math.max(x, b); }
  if (x < W) segs.push([x, W]);
  for (const [a, b] of segs) {
    if (b <= a) continue;
    const dirt = ctx.createLinearGradient(0, GROUND, 0, H);
    dirt.addColorStop(0, col('dirt', night));
    dirt.addColorStop(1, col('dirtDark', night));
    ctx.fillStyle = dirt;
    ctx.fillRect(a, GROUND, b - a, H - GROUND);
    // 土のもよう（地面と同じ速さで流れる）
    ctx.fillStyle = col('dirtDark', night);
    const step = 46;
    for (let k = Math.floor((a + scroll) / step) * step - scroll; k < b; k += step) {
      if (k < a - 10) continue;
      const kk = Math.round(k + scroll);
      ctx.fillRect(k + (kk % 13), GROUND + 22 + ((kk / step) % 3) * 14, 14, 4);
    }
    // 草
    ctx.fillStyle = col('grass', night);
    ctx.fillRect(a, GROUND, b - a, 9);
    if (G.stage === 'factory') { drawHazard(a, b, scroll, night); continue; } // 工場は鉄の床と黄色のしましま
    ctx.fillStyle = col('grassDark', night);
    for (let k = Math.floor((a + scroll) / 12) * 12 - scroll; k < b; k += 12) {
      if (k < a || k > b - 6) continue;
      ctx.beginPath(); ctx.moveTo(k, GROUND + 9); ctx.lineTo(k + 3, GROUND + 14); ctx.lineTo(k + 6, GROUND + 9); ctx.fill();
    }
  }
  // 穴の中（魔界は溶岩）
  for (const p of pits) {
    if (p.makai) { drawLava(p); continue; }
    if (p.factory) { drawHatch(p); continue; }
    const g = ctx.createLinearGradient(0, GROUND, 0, H);
    g.addColorStop(0, '#1a0f16'); g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(p.x, GROUND + 6, p.w, H - GROUND);
  }
}

// ================= 障害物 =================
// kind: hurdle（ハードル）/ board（くぐる板）/ wall（高い壁）/ pit（穴）/ plank（浮いている足場）
const BOARD_BOTTOM = GROUND - 38;   // くぐる板の下のはし（スライディングでくぐれる高さ）

function obstacleRects(o) {
  // 当たり判定（見た目より少し小さめ）
  switch (o.kind) {
    case 'hurdle': return { x: o.x + 3, y: GROUND - 38, w: o.w - 6, h: 38, top: GROUND - 40 };
    case 'wall': return { x: o.x + 3, y: GROUND - o.h + 3, w: o.w - 6, h: o.h - 3, top: GROUND - o.h };
    case 'board': return { x: o.x + 4, y: -400, w: o.w - 8, h: BOARD_BOTTOM + 400 - 2, top: null };
    case 'log': return { x: o.x + 5, y: GROUND - 28, w: 24, h: 28, top: null };
    // 森
    case 'lion': return { x: o.x + 6, y: GROUND - 32, w: o.w - 14, h: 32, top: null };
    case 'root': return { x: o.x + 8, y: GROUND - 20, w: o.w - 16, h: 20, top: GROUND - 22 };
    case 'arch': return { x: o.x + 4, y: -400, w: o.w - 8, h: BOARD_BOTTOM + 400 - 2, top: null };
    case 'boulder': return { x: o.x + 4, y: GROUND - o.h + 4, w: o.w - 8, h: o.h - 4, top: GROUND - o.h };
    case 'drone': {
      // 高いドローン：スライディングでくぐる／低いドローン：ジャンプで越える
      const by = droneY(o);
      return { x: o.x + 5, y: by - 9, w: o.w - 10, h: 20, top: null };
    }
    default: return null;
  }
}
const droneY = (o) => (o.high ? GROUND - 54 : GROUND - 22) + Math.sin(G.time * 4 + o.ph) * 3;
// 振り子ハンマーの頭の位置
const HAMMER_L = 150, HAMMER_R = 17;
function hammerHead(o) {
  const a = 0.95 * Math.sin(G.time * 2.2 + o.ph);
  const px = o.x + o.w / 2, py = GROUND - 205;
  return { px, py, x: px + Math.sin(a) * HAMMER_L, y: py + Math.cos(a) * HAMMER_L, a };
}

// 次の障害物までのすき間：ジャンプして着地して、また跳べるだけの長さを必ずあける
function nextGap(speed, o) {
  const air = (2 * settings.jumpPower) / settings.gravity;      // 普通のジャンプで空中にいる時間
  const min = speed * (air + 0.25) + 60;
  let gap = min + speed * (0.35 + Math.random() * 0.9) * settings.obstacleGap * (stage().gapMul || 1);
  if (o && o.kind === 'tramp') gap += speed * 0.8;              // トランポリンの大ジャンプの着地分
  return gap;
}

function makeObstacle(x, speed, score) {
  // 序盤は簡単なものだけ。進むほど種類が増える
  const pool = ['hurdle', 'hurdle', 'pit'];
  if (score > 60) pool.push('board', 'board');
  if (score > 150) pool.push('wall');
  if (score > 100) pool.push('plank');
  if (score > 200) pool.push('tramp');
  if (score > 250) pool.push('log', 'log');
  if (score > 350) pool.push('drone', 'drone');
  if (score > 500) pool.push('hammer', 'hammer');
  const kind = pool[Math.floor(Math.random() * pool.length)];
  switch (kind) {
    case 'hurdle': return { kind, x, w: 26 };
    case 'board': return { kind, x, w: 40 };
    case 'wall': return { kind, x, w: 34, h: 92 + Math.random() * 12 }; // 普通のジャンプ（約 87）より少し高い
    case 'pit': return { kind, x, w: clamp(speed * 0.24, 60, 170) };
    case 'plank': return { kind, x, w: 150, y: GROUND - 92, bonus: true };
    case 'tramp': return { kind, x, w: 52, squash: 0 };
    case 'log': {
      // 走る人に向かって転がってくる。来るのが早いぶん、最初は奥に置く
      const roll = 110;
      return { kind, x: x + roll * Math.max(0, x - PX) / speed, w: 34, roll, ang: 0 };
    }
    case 'drone': return { kind, x, w: 40, high: Math.random() < 0.5, ph: Math.random() * 6, heard: false };
    case 'hammer': return { kind, x, w: 250, ph: Math.random() * Math.PI * 2 }; // 振れる幅ぶん広くとる
  }
}

// ================= 魔界 =================
// 当たり判定と動きは今ある種類を使い回して、見た目だけ魔界にする（o.makai）
// 骨のハードル＝hurdle／溶岩の穴＝pit／トゲの壁＝wall／地獄の門＝board／転がるドクロ・火の玉＝log／コウモリ＝drone
function makeMakaiObstacle(x, speed, score) {
  const pool = ['bones', 'bones', 'lava'];
  if (score > 60) pool.push('gate', 'gate');
  if (score > 150) pool.push('spikes');
  if (score > 250) pool.push('skull', 'skull');
  if (score > 350) pool.push('bat', 'bat');
  if (score > 450) pool.push('fireball', 'fireball');
  const look = pool[Math.floor(Math.random() * pool.length)];
  let o;
  switch (look) {
    case 'bones': o = { kind: 'hurdle', x, w: 26 }; break;
    case 'lava': o = { kind: 'pit', x, w: clamp(speed * 0.24, 60, 170) }; break;
    case 'gate': o = { kind: 'board', x, w: 44 }; break;
    case 'spikes': o = { kind: 'wall', x, w: 34, h: 92 + Math.random() * 12 }; break;
    case 'skull': case 'fireball': {
      // 走る人に向かって転がって・飛んでくる。来るのが早いぶん、最初は奥に置く
      const roll = look === 'fireball' ? 170 : 110;
      o = { kind: 'log', x: x + roll * Math.max(0, x - PX) / speed, w: 34, roll, ang: 0, fire: look === 'fireball' };
      break;
    }
    case 'bat': o = { kind: 'drone', x, w: 40, high: Math.random() < 0.5, ph: Math.random() * 6, heard: false }; break;
  }
  o.makai = true; o.look = look;
  return o;
}

// 溶岩の穴（ぼこぼこ光る）
function drawLava(p) {
  const g = ctx.createLinearGradient(0, GROUND, 0, H);
  g.addColorStop(0, '#ffb020'); g.addColorStop(0.25, '#ff4a10'); g.addColorStop(1, '#5a0800');
  ctx.fillStyle = g;
  ctx.fillRect(p.x, GROUND + 8, p.w, H - GROUND);
  // 光
  const glow = ctx.createLinearGradient(0, GROUND - 40, 0, GROUND + 10);
  glow.addColorStop(0, 'rgba(255,90,20,0)'); glow.addColorStop(1, 'rgba(255,120,30,.45)');
  ctx.fillStyle = glow; ctx.fillRect(p.x - 10, GROUND - 40, p.w + 20, 50);
  // 泡
  ctx.fillStyle = 'rgba(255,230,140,.85)';
  for (let i = 0; i < Math.floor(p.w / 22); i++) {
    const t = (G.time * 0.8 + i * 0.37) % 1;
    const bx = p.x + 10 + ((i * 37) % Math.max(1, p.w - 20));
    ctx.beginPath(); ctx.arc(bx, GROUND + 14 - t * 6, 2 + t * 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawMakaiObstacle(o, night) {
  const bone = mix('#efe6d2', '#a89f90', night * 0.6), boneDark = mix('#b8ab90', '#6a6258', night * 0.6);
  switch (o.look) {
    case 'bones': {
      // 骨の柱 2 本と、あばら骨のバー
      ctx.fillStyle = bone;
      ctx.fillRect(o.x + 2, GROUND - 40, 5, 40); ctx.fillRect(o.x + o.w - 7, GROUND - 40, 5, 40);
      for (const bx of [o.x + 4.5, o.x + o.w - 4.5]) {
        ctx.beginPath(); ctx.arc(bx - 2, GROUND - 41, 3, 0, Math.PI * 2); ctx.arc(bx + 2, GROUND - 41, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillRect(o.x, GROUND - 40, o.w, 6);
      ctx.fillStyle = boneDark;
      for (let i = 0; i < 4; i++) ctx.fillRect(o.x + 3 + i * 6, GROUND - 34, 2, 6);
      break;
    }
    case 'gate': {
      // 地獄の門：上から下りてくる黒い門と牙
      ctx.strokeStyle = mix('#5a4a50', '#2a2026', night); ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(o.x + 8, -offsetY); ctx.lineTo(o.x + 8, GROUND - 230);
      ctx.moveTo(o.x + o.w - 8, -offsetY); ctx.lineTo(o.x + o.w - 8, GROUND - 230); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = mix('#2a1418', '#160a0c', night);
      ctx.fillRect(o.x, GROUND - 230, o.w, BOARD_BOTTOM - 10 - (GROUND - 230));
      ctx.fillStyle = mix('#4a2028', '#2a1014', night);
      for (let y = GROUND - 220; y < BOARD_BOTTOM - 14; y += 24) ctx.fillRect(o.x + 4, y, o.w - 8, 4);
      // 赤い目
      ctx.save(); ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 8; ctx.fillStyle = '#ff3030';
      ctx.beginPath(); ctx.arc(o.x + o.w / 2 - 7, BOARD_BOTTOM - 40, 3, 0, Math.PI * 2); ctx.arc(o.x + o.w / 2 + 7, BOARD_BOTTOM - 40, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 牙（下のはし）
      ctx.fillStyle = bone;
      for (let i = 0; i < o.w; i += 11) {
        ctx.beginPath(); ctx.moveTo(o.x + i, BOARD_BOTTOM - 10); ctx.lineTo(o.x + i + 5.5, BOARD_BOTTOM); ctx.lineTo(o.x + i + 11, BOARD_BOTTOM - 10); ctx.fill();
      }
      break;
    }
    case 'spikes': {
      // トゲの壁（黒い岩に赤く光るトゲ）
      ctx.fillStyle = mix('#3a2a30', '#1e1418', night);
      ctx.fillRect(o.x, GROUND - o.h, o.w, o.h);
      ctx.fillStyle = mix('#c02020', '#801010', night);
      for (let y = GROUND - o.h + 8; y < GROUND - 4; y += 16) {
        ctx.beginPath(); ctx.moveTo(o.x + o.w, y); ctx.lineTo(o.x + o.w + 9, y + 5); ctx.lineTo(o.x + o.w, y + 10); ctx.fill();
        ctx.beginPath(); ctx.moveTo(o.x, y + 4); ctx.lineTo(o.x - 9, y + 9); ctx.lineTo(o.x, y + 14); ctx.fill();
      }
      // てっぺんのトゲ
      for (let i = 0; i < o.w; i += 9) {
        ctx.beginPath(); ctx.moveTo(o.x + i, GROUND - o.h); ctx.lineTo(o.x + i + 4.5, GROUND - o.h - 9); ctx.lineTo(o.x + i + 9, GROUND - o.h); ctx.fill();
      }
      break;
    }
    case 'skull': {
      // 転がるドクロ
      const cx = o.x + 17, cy = GROUND - 16;
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, 16, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.ang);
      ctx.fillStyle = bone; ctx.beginPath(); ctx.arc(0, -2, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-8, 8, 16, 7);
      ctx.fillStyle = '#1a0a0e';
      ctx.beginPath(); ctx.arc(-6, -3, 4.5, 0, Math.PI * 2); ctx.arc(6, -3, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-2.5, 6); ctx.lineTo(2.5, 6); ctx.fill();
      for (let i = -6; i <= 6; i += 4) ctx.fillRect(i - 0.6, 9, 1.2, 6);
      ctx.restore();
      break;
    }
    case 'fireball': {
      // 火の玉（後ろに炎の尾）
      const cx = o.x + 17, cy = GROUND - 15;
      for (let i = 4; i >= 1; i--) {
        ctx.fillStyle = `rgba(255,${80 + i * 30},20,${0.18 * (5 - i)})`;
        ctx.beginPath(); ctx.arc(cx + i * 9, cy + Math.sin(G.time * 20 + i) * 2, 13 - i * 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.save(); ctx.shadowColor = '#ff6a10'; ctx.shadowBlur = 16;
      const g = ctx.createRadialGradient(cx - 3, cy - 3, 2, cx, cy, 15);
      g.addColorStop(0, '#fff6c0'); g.addColorStop(0.4, '#ffb020'); g.addColorStop(1, '#e02a08');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#3a0800';
      ctx.fillRect(cx - 7, cy - 4, 3, 3); ctx.fillRect(cx - 1, cy - 4, 3, 3); // 怒った目
      break;
    }
    case 'bat': {
      // コウモリ：赤い目＝高い（くぐる）、黄色い目＝低い（跳ぶ）
      const cx = o.x + o.w / 2, cy = droneY(o);
      ctx.fillStyle = `rgba(0,0,0,${o.high ? 0.12 : 0.22})`;
      ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, 14, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      const f = Math.sin(G.time * 22) * 7;
      ctx.fillStyle = mix('#3a1a40', '#1a0a20', night);
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx, cy - 2);
        ctx.lineTo(cx + side * 10, cy - 8 - f); ctx.lineTo(cx + side * 20, cy - 4 - f * 0.6);
        ctx.lineTo(cx + side * 15, cy + 1); ctx.lineTo(cx + side * 10, cy - 1); ctx.lineTo(cx + side * 5, cy + 3);
        ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(cx, cy, 7, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 5, cy - 6); ctx.lineTo(cx - 4, cy - 12); ctx.lineTo(cx - 1, cy - 7);
      ctx.moveTo(cx + 5, cy - 6); ctx.lineTo(cx + 4, cy - 12); ctx.lineTo(cx + 1, cy - 7); ctx.fill();
      ctx.save(); ctx.shadowColor = o.high ? '#ff3b3b' : '#ffd23f'; ctx.shadowBlur = 8;
      ctx.fillStyle = o.high ? '#ff4646' : '#ffd73c';
      ctx.fillRect(cx - 4, cy - 3, 2.5, 2.5); ctx.fillRect(cx + 1.5, cy - 3, 2.5, 2.5);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      if (o.high) { ctx.moveTo(cx, cy + 18); ctx.lineTo(cx - 5, cy + 12); ctx.lineTo(cx + 5, cy + 12); }
      else { ctx.moveTo(cx, cy - 22); ctx.lineTo(cx - 5, cy - 16); ctx.lineTo(cx + 5, cy - 16); }
      ctx.fill();
      break;
    }
  }
}

// 魔界の背景：赤黒い空・赤い月・トゲの山・枯れ木・舞い上がる火の粉
const embers = Array.from({ length: 40 }, () => ({ x: srand(), y: srand(), v: 0.04 + srand() * 0.08, r: 0.8 + srand() * 1.6, ph: srand() * 6 }));
function drawMakaiBackground(scroll, night, time) {
  const sky = ctx.createLinearGradient(0, -offsetY, 0, GROUND);
  sky.addColorStop(0, col('skyTop', night));
  sky.addColorStop(0.55, col('skyMid', night));
  sky.addColorStop(1, col('skyLow', night));
  ctx.fillStyle = sky;
  ctx.fillRect(0, -offsetY, W, viewH);
  // 赤い月
  const mx = W * 0.7, my = 80 - offsetY * 0.4;
  const mg = ctx.createRadialGradient(mx, my, 10, mx, my, 110);
  mg.addColorStop(0, 'rgba(255,60,40,.55)'); mg.addColorStop(1, 'rgba(255,40,30,0)');
  ctx.fillStyle = mg; ctx.fillRect(mx - 120, my - 120, 240, 240);
  ctx.fillStyle = '#ff5a3a'; ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(160,20,20,.45)';
  ctx.beginPath(); ctx.arc(mx - 10, my - 6, 7, 0, Math.PI * 2); ctx.arc(mx + 12, my + 8, 5, 0, Math.PI * 2); ctx.arc(mx + 4, my - 14, 4, 0, Math.PI * 2); ctx.fill();
  // 遠くのトゲの山（とがった形）
  ctx.fillStyle = col('far', night);
  ctx.beginPath(); ctx.moveTo(0, GROUND);
  const fs = scroll * 0.12;
  for (let x = -((fs) % 70) - 70; x <= W + 70; x += 70) {
    const k = Math.floor((x + fs) / 70);
    const h = 70 + ((k * 53) % 60);
    ctx.lineTo(x, 210); ctx.lineTo(x + 35, 210 - h); ctx.lineTo(x + 70, 210);
  }
  ctx.lineTo(W, GROUND); ctx.closePath(); ctx.fill();
  // 溶岩のかすみ
  const haze = ctx.createLinearGradient(0, 170, 0, GROUND);
  haze.addColorStop(0, 'rgba(255,60,20,0)'); haze.addColorStop(1, `rgba(255,70,20,${0.35 - night * 0.1})`);
  ctx.fillStyle = haze; ctx.fillRect(0, 170, W, GROUND - 170);
  drawRidge(midRidge, scroll * 0.25, 232, col('mid', night));
  // 枯れ木
  ctx.strokeStyle = col('trees', night); ctx.lineCap = 'round';
  const tspan = 2400, ts = scroll * 0.5;
  for (const t of trees) {
    const x = ((t.x - ts) % tspan + tspan) % tspan - 40;
    if (x > W + 40 || t.h < 50) continue;
    const base = GROUND - 4, top = base - t.h;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + 2, top); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 1, top + t.h * 0.35); ctx.lineTo(x - 12, top + t.h * 0.15);
    ctx.moveTo(x + 2, top + t.h * 0.2); ctx.lineTo(x + 14, top);
    ctx.moveTo(x - 8, top + t.h * 0.22); ctx.lineTo(x - 10, top + t.h * 0.05);
    ctx.stroke();
  }
  ctx.fillStyle = col('trees', night); ctx.fillRect(0, GROUND - 6, W, 6);
  // 火の粉（下から舞い上がる）
  for (const e of embers) {
    const y = GROUND - ((e.y + time * e.v) % 1) * (GROUND + offsetY);
    const x = ((e.x * W * 1.2 - scroll * 0.2 + Math.sin(time + e.ph) * 12) % (W * 1.2) + W * 1.2) % (W * 1.2);
    ctx.fillStyle = `rgba(255,${120 + Math.round(Math.sin(time * 6 + e.ph) * 60)},40,${0.5 + 0.4 * Math.sin(time * 4 + e.ph)})`;
    ctx.beginPath(); ctx.arc(x, y, e.r, 0, Math.PI * 2); ctx.fill();
  }
}

// ================= ロボットファクトリー =================
// 当たり判定と動きは今ある種類を使い回して、見た目だけ工場にする（o.factory）
// 部品の箱＝hurdle／ハッチ＝pit／鉄の材料＝wall／つるした鉄骨＝board／走るロボット・速いロボット＝log
// 見回りドローン＝drone／ロボットアーム＝hammer
function makeFactoryObstacle(x, speed, score) {
  const e = stage().early || 1;
  const pool = ['crate', 'crate', 'hatch'];
  if (score > 60 * e) pool.push('beam', 'beam');
  if (score > 150 * e) pool.push('steel');
  if (score > 250 * e) pool.push('walker', 'walker');
  if (score > 350 * e) pool.push('drone', 'drone');
  if (score > 450 * e) pool.push('roller', 'roller');
  if (score > 550 * e) pool.push('arm', 'arm');
  const look = pool[Math.floor(Math.random() * pool.length)];
  let o;
  switch (look) {
    case 'crate': o = { kind: 'hurdle', x, w: 26 }; break;
    case 'hatch': o = { kind: 'pit', x, w: clamp(speed * 0.24, 60, 170) }; break;
    case 'beam': o = { kind: 'board', x, w: 44 }; break;
    case 'steel': o = { kind: 'wall', x, w: 38, h: 92 + Math.random() * 12 }; break;
    case 'walker': case 'roller': {
      // 走る人に向かって走ってくる。来るのが早いぶん、最初は奥に置く
      const roll = look === 'roller' ? 190 : 130;
      o = { kind: 'log', x: x + roll * Math.max(0, x - PX) / speed, w: 34, roll, ang: 0 };
      break;
    }
    case 'drone': o = { kind: 'drone', x, w: 40, high: Math.random() < 0.5, ph: Math.random() * 6, heard: false }; break;
    case 'arm': o = { kind: 'hammer', x, w: 250, ph: Math.random() * Math.PI * 2 }; break;
  }
  o.factory = true; o.look = look;
  return o;
}

// 黄色と黒のしましま（床のふち・箱の帯）
function stripes(x, y, w, h, off = 0) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffd23f';
  const s = 12;
  for (let k = x - h - ((off % s) + s) % s; k < x + w; k += s) {
    ctx.beginPath(); ctx.moveTo(k, y + h); ctx.lineTo(k + h, y); ctx.lineTo(k + h + s / 2, y); ctx.lineTo(k + s / 2, y + h); ctx.fill();
  }
  ctx.restore();
}
function drawHazard(a, b, scroll, night) {
  stripes(a, GROUND, b - a, 7, scroll);
  // 鉄の床のつなぎ目
  ctx.fillStyle = col('dirtDark', night);
  for (let k = Math.floor((a + scroll) / 64) * 64 - scroll; k < b; k += 64) if (k > a) ctx.fillRect(k, GROUND + 7, 2, H - GROUND);
}
// 開いた床のハッチ（中で歯車が回る）
function drawHatch(p) {
  ctx.fillStyle = '#05080e';
  ctx.fillRect(p.x, GROUND + 4, p.w, H - GROUND);
  ctx.save();
  ctx.beginPath(); ctx.rect(p.x, GROUND + 4, p.w, H - GROUND); ctx.clip();
  for (let i = 0; i < Math.ceil(p.w / 50) + 1; i++) {
    const cx = p.x + 18 + i * 46, cy = GROUND + 44 + (i % 2) * 16;
    gear(cx, cy, 16, G.time * (i % 2 ? -2 : 2), '#3a4658');
  }
  ctx.restore();
  // 開いたふた（両はし）
  ctx.fillStyle = '#6b7a90';
  ctx.beginPath(); ctx.moveTo(p.x, GROUND); ctx.lineTo(p.x + 7, GROUND + 26); ctx.lineTo(p.x + 3, GROUND + 26); ctx.lineTo(p.x - 3, GROUND); ctx.fill();
  ctx.beginPath(); ctx.moveTo(p.x + p.w, GROUND); ctx.lineTo(p.x + p.w - 7, GROUND + 26); ctx.lineTo(p.x + p.w - 3, GROUND + 26); ctx.lineTo(p.x + p.w + 3, GROUND); ctx.fill();
  // 赤い警告ランプ
  ctx.fillStyle = Math.sin(G.time * 8) > 0 ? '#ff4040' : '#7a1010';
  ctx.beginPath(); ctx.arc(p.x + p.w / 2, GROUND + 8, 3, 0, Math.PI * 2); ctx.fill();
}
function gear(cx, cy, r, a, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const t = a + (i / 16) * Math.PI * 2, rr = i % 2 ? r : r * 0.78;
    ctx.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#05080e'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2); ctx.fill();
}
// 小さいロボット（走ってくるロボット・速いロボット）
function drawWalker(o, night) {
  const fast = o.look === 'roller';
  const cx = o.x + 17, base = GROUND;
  const body = mix(fast ? '#e85d4a' : '#9fb0c8', fast ? '#6a2a24' : '#4a5668', night * 0.6);
  const dark = mix('#3a4658', '#1a2030', night * 0.6);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(cx, base + 2, 15, 3, 0, 0, Math.PI * 2); ctx.fill();
  if (fast) {
    // 一輪のローラー
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(cx, base - 7, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(G.time * -20) * 6, base - 7 + Math.sin(G.time * -20) * 6); ctx.lineTo(cx, base - 7); ctx.stroke();
  } else {
    // ガシャガシャ動く足
    const s = Math.sin(G.time * 16) * 5;
    ctx.fillStyle = dark;
    ctx.fillRect(cx - 7 + s, base - 10, 5, 10); ctx.fillRect(cx + 2 - s, base - 10, 5, 10);
  }
  // 体と頭
  ctx.fillStyle = body;
  ctx.fillRect(cx - 12, base - 26, 24, 16);
  ctx.fillRect(cx - 9, base - 36, 18, 11);
  ctx.fillStyle = dark; ctx.fillRect(cx - 12, base - 19, 24, 3);
  // 赤い目（左を向いている）
  ctx.save(); ctx.shadowColor = '#ff2020'; ctx.shadowBlur = 8;
  ctx.fillStyle = '#ff3030'; ctx.fillRect(cx - 8, base - 33, 9, 3);
  ctx.restore();
  // アンテナ
  ctx.strokeStyle = dark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx + 3, base - 36); ctx.lineTo(cx + 5, base - 42); ctx.stroke();
  ctx.fillStyle = Math.sin(G.time * 10) > 0 ? '#7ef0ff' : '#2a6a80';
  ctx.beginPath(); ctx.arc(cx + 5, base - 43, 2, 0, Math.PI * 2); ctx.fill();
  // 速さの線
  ctx.strokeStyle = 'rgba(160,230,255,.45)'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx + 16 + i * 4, base - 30 + i * 8); ctx.lineTo(cx + (fast ? 34 : 26) + i * 6, base - 30 + i * 8); ctx.stroke(); }
}
function drawFactoryObstacle(o, night) {
  const steel = mix('#9aa8bc', '#4a5466', night * 0.6), steelDark = mix('#5e6a7e', '#262e3c', night * 0.6);
  switch (o.look) {
    case 'crate': {
      // 部品の箱（上にしましま・ボルト）
      ctx.fillStyle = steel; ctx.fillRect(o.x, GROUND - 40, o.w, 40);
      ctx.fillStyle = steelDark; ctx.fillRect(o.x, GROUND - 40, 3, 40); ctx.fillRect(o.x + o.w - 3, GROUND - 40, 3, 40);
      stripes(o.x, GROUND - 40, o.w, 6);
      ctx.fillStyle = steelDark;
      for (const [bx, by] of [[6, 14], [o.w - 6, 14], [6, 34], [o.w - 6, 34]]) { ctx.beginPath(); ctx.arc(o.x + bx, GROUND - 40 + by, 1.8, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'steel': {
      // 大きい鉄の材料（鉄骨を積んで、黄色いバンドでとめている）
      const top = GROUND - o.h;
      ctx.fillStyle = steelDark; ctx.fillRect(o.x, top, o.w, o.h);
      ctx.fillStyle = steel;
      for (let y = top + 2; y < GROUND - 4; y += 13) ctx.fillRect(o.x + 2, y, o.w - 4, 9);
      ctx.fillStyle = mix('#ffd23f', '#8a7020', night * 0.5);
      ctx.fillRect(o.x + 7, top, 4, o.h); ctx.fillRect(o.x + o.w - 11, top, 4, o.h);
      break;
    }
    case 'beam': {
      // クレーンでつるした鉄骨（上から太いワイヤー。上は通れない）
      const by = BOARD_BOTTOM - 30;
      ctx.fillStyle = mix('#2a3444', '#11161f', night * 0.6);
      ctx.fillRect(o.x + 16, -offsetY, 12, by + offsetY);
      ctx.fillStyle = mix('#ffd23f', '#8a7020', night * 0.5);
      ctx.fillRect(o.x + 12, by - 10, 20, 10);
      ctx.fillStyle = steel; ctx.fillRect(o.x, by, o.w, 30);
      ctx.fillStyle = steelDark; ctx.fillRect(o.x, by + 6, o.w, 3); ctx.fillRect(o.x, by + 21, o.w, 3);
      stripes(o.x, BOARD_BOTTOM - 5, o.w, 5, G.time * 10);
      break;
    }
    case 'walker': case 'roller': drawWalker(o, night); break;
    case 'drone': {
      const cx = o.x + o.w / 2, cy = droneY(o);
      ctx.fillStyle = `rgba(0,0,0,${o.high ? 0.12 : 0.22})`;
      ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, 14, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      // 丸い見回りドローン
      ctx.fillStyle = steelDark; ctx.fillRect(cx - 18, cy - 10, 36, 3);
      ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(200,240,255,.6)';
      const pw = 9 * Math.abs(Math.sin(G.time * 50));
      ctx.fillRect(cx - 18 - pw, cy - 12, pw * 2, 2); ctx.fillRect(cx + 18 - pw, cy - 12, pw * 2, 2);
      // ライト：赤＝高い（くぐる）、黄＝低い（跳ぶ）。いつもと同じ
      const blink = Math.sin(G.time * 10) > 0 ? 1 : 0.45;
      ctx.save(); ctx.shadowColor = o.high ? '#ff3b3b' : '#ffd23f'; ctx.shadowBlur = 10;
      ctx.fillStyle = o.high ? `rgba(255,70,70,${blink})` : `rgba(255,215,60,${blink})`;
      ctx.beginPath(); ctx.arc(cx - 3, cy, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      if (o.high) { ctx.moveTo(cx, cy + 18); ctx.lineTo(cx - 5, cy + 12); ctx.lineTo(cx + 5, cy + 12); }
      else { ctx.moveTo(cx, cy - 22); ctx.lineTo(cx - 5, cy - 16); ctx.lineTo(cx + 5, cy - 16); }
      ctx.fill();
      break;
    }
    case 'arm': {
      // 天井からふり回るロボットアーム
      const h = hammerHead(o);
      ctx.fillStyle = mix('#2a3444', '#11161f', night * 0.6);
      ctx.fillRect(h.px - 9, -offsetY, 18, h.py + offsetY);
      ctx.fillStyle = steelDark; ctx.fillRect(h.px - 22, h.py - 10, 44, 14);
      ctx.strokeStyle = steel; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(h.px, h.py); ctx.lineTo(h.x, h.y); ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = mix('#ffd23f', '#8a7020', night * 0.5);
      const mx = (h.px + h.x) / 2, my = (h.py + h.y) / 2;
      ctx.beginPath(); ctx.arc(h.px, h.py, 7, 0, Math.PI * 2); ctx.arc(mx, my, 6, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(-h.a);
      ctx.fillStyle = steel; ctx.fillRect(-26, -HAMMER_R, 52, HAMMER_R * 2);
      stripes(-26, -HAMMER_R, 52, 6, 0);
      ctx.fillStyle = steelDark; ctx.fillRect(-26, HAMMER_R - 6, 52, 6);
      ctx.save(); ctx.shadowColor = '#7ef0ff'; ctx.shadowBlur = 8;
      ctx.fillStyle = '#7ef0ff'; ctx.fillRect(-8, -2, 16, 5);
      ctx.restore();
      ctx.restore();
      break;
    }
  }
}

// 工場の背景（鉄のかべ・光るライン・ベルトコンベア・組み立て中のロボット・火花）
const factoryBots = Array.from({ length: 8 }, (_, i) => ({ x: i * 300 + srand() * 120, h: 70 + srand() * 40, ph: srand() * 6 }));
function drawFactoryBackground(scroll, night, time) {
  const wall = ctx.createLinearGradient(0, -offsetY, 0, GROUND);
  wall.addColorStop(0, col('skyTop', night));
  wall.addColorStop(0.55, col('skyMid', night));
  wall.addColorStop(1, col('skyLow', night));
  ctx.fillStyle = wall;
  ctx.fillRect(0, -offsetY, W, viewH);
  // かべのパネル
  ctx.strokeStyle = col('far', night); ctx.lineWidth = 2;
  const ps = scroll * 0.15;
  ctx.beginPath();
  for (let x = -(ps % 90); x <= W; x += 90) { ctx.moveTo(x, -offsetY); ctx.lineTo(x, 226); }
  for (const y of [40, 120, 190]) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // 光る水色のライン（ゆっくり明るさが変わる）
  ctx.fillStyle = `rgba(90,220,255,${0.35 + 0.2 * Math.sin(time * 2)})`;
  ctx.fillRect(0, 78, W, 2); ctx.fillRect(0, 160, W, 2);
  // 天井のランプ
  const ls = scroll * 0.3;
  for (let x = -(ls % 180) + 40; x <= W + 40; x += 180) {
    ctx.fillStyle = 'rgba(160,230,255,.07)';
    ctx.beginPath(); ctx.moveTo(x - 8, 14 - offsetY * 0.2); ctx.lineTo(x + 8, 14 - offsetY * 0.2); ctx.lineTo(x + 50, 226); ctx.lineTo(x - 50, 226); ctx.fill();
    ctx.fillStyle = '#cdeeff'; ctx.fillRect(x - 10, 8 - offsetY * 0.2, 20, 6);
  }
  // 組み立て中の大きいロボット（クレーンでつるされている）と、溶接の火花
  const bs = scroll * 0.25, span = 2400;
  for (const b of factoryBots) {
    const x = ((b.x - bs) % span + span) % span - 60;
    if (x > W + 60) continue;
    const top = 226 - b.h;
    ctx.fillStyle = col('mid', night);
    ctx.fillRect(x + 18, -offsetY, 4, top + offsetY);               // つり下げのワイヤー
    ctx.fillRect(x, top + 22, 40, b.h * 0.45);                      // 体
    ctx.fillRect(x + 8, top, 24, 20);                               // 頭
    ctx.fillRect(x - 10, top + 26, 8, b.h * 0.35); ctx.fillRect(x + 42, top + 26, 8, b.h * 0.35); // うで
    ctx.fillStyle = `rgba(90,220,255,${0.5 + 0.5 * Math.sin(time * 3 + b.ph)})`;
    ctx.fillRect(x + 12, top + 7, 16, 4);                           // 目
    // 火花（1 秒の中の短い間だけ、数本の線）
    const t = (time * 0.8 + b.ph) % 1;
    if (t < 0.25) {
      ctx.strokeStyle = `rgba(255,220,120,${1 - t * 4})`; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * 0.9 + i * 0.4 + b.ph, r1 = 3 + t * 40, r2 = r1 + 6;
        ctx.moveTo(x + 46 + Math.cos(a) * r1, top + 40 + Math.sin(a) * r1); ctx.lineTo(x + 46 + Math.cos(a) * r2, top + 40 + Math.sin(a) * r2);
      }
      ctx.stroke();
    }
  }
  // ベルトコンベア（自分でも少し流れて、部品を運ぶ）
  const cy = 232, cs = scroll * 0.5 + time * 30;
  ctx.fillStyle = col('trees', night); ctx.fillRect(0, cy, W, 12);
  ctx.fillStyle = col('mid', night);
  for (let x = -(cs % 24); x <= W; x += 24) { ctx.beginPath(); ctx.arc(x, cy + 6, 4, 0, Math.PI * 2); ctx.fill(); }
  for (let x = -(cs % 130); x <= W + 20; x += 130) {
    const k = Math.floor((x + cs) / 130);
    if (k % 3 === 0) gear(x + 12, cy - 9, 9, time * 2, col('far', night));
    else { ctx.fillStyle = col('far', night); ctx.fillRect(x, cy - 14, 22, 14); }
  }
  ctx.fillStyle = col('trees', night); ctx.fillRect(0, GROUND - 6, W, 6);
}

function drawObstacle(o, night) {
  if (FOREST_KINDS.has(o.kind)) { drawForestObstacle(o, night); return; }
  if (o.makai) { drawMakaiObstacle(o, night); return; }
  if (o.factory) { drawFactoryObstacle(o, night); return; }
  const wood = mix('#b07a45', '#4a3a35', night), woodDark = mix('#7a4e2a', '#2e2428', night);
  switch (o.kind) {
    case 'hurdle': {
      ctx.fillStyle = mix('#e8e8e8', '#8a8aa0', night);
      ctx.fillRect(o.x + 2, GROUND - 40, 4, 40);
      ctx.fillRect(o.x + o.w - 6, GROUND - 40, 4, 40);
      // 赤白のしま模様のバー
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? mix('#ffffff', '#9aa0c0', night) : mix('#e63946', '#7a2a3a', night);
        ctx.fillRect(o.x + (o.w / 4) * i, GROUND - 42, o.w / 4 + 0.5, 8);
      }
      break;
    }
    case 'board': {
      // 上からロープでつるした、くぐる板
      ctx.strokeStyle = mix('#d9c08a', '#6a6070', night); ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x + 8, -offsetY); ctx.lineTo(o.x + 8, GROUND - 230);
      ctx.moveTo(o.x + o.w - 8, -offsetY); ctx.lineTo(o.x + o.w - 8, GROUND - 230);
      ctx.stroke();
      ctx.fillStyle = wood;
      ctx.fillRect(o.x, GROUND - 230, o.w, 230 - 38);
      ctx.fillStyle = woodDark;
      for (let y = GROUND - 220; y < BOARD_BOTTOM; y += 22) ctx.fillRect(o.x, y, o.w, 3);
      // 黄色と黒の注意しるし
      ctx.fillStyle = mix('#ffd23f', '#8a7a40', night);
      ctx.fillRect(o.x, BOARD_BOTTOM - 12, o.w, 12);
      ctx.fillStyle = '#222';
      for (let i = 0; i < o.w; i += 10) {
        ctx.beginPath(); ctx.moveTo(o.x + i, BOARD_BOTTOM); ctx.lineTo(o.x + i + 5, BOARD_BOTTOM - 12);
        ctx.lineTo(o.x + i + 10, BOARD_BOTTOM - 12); ctx.lineTo(o.x + i + 5, BOARD_BOTTOM); ctx.fill();
      }
      break;
    }
    case 'wall': {
      // ボルダリングの壁（カラフルなホールド付き）
      ctx.fillStyle = mix('#4f6d8f', '#232a45', night);
      ctx.fillRect(o.x, GROUND - o.h, o.w, o.h);
      ctx.fillStyle = mix('#3c5574', '#1a2038', night);
      ctx.fillRect(o.x + o.w - 6, GROUND - o.h, 6, o.h);
      const holds = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#ff924c'];
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = mix(holds[i % 5], '#3a3a55', night * 0.7);
        ctx.beginPath();
        ctx.arc(o.x + 8 + ((i * 13) % (o.w - 14)), GROUND - 12 - i * (o.h / 6.5), 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'plank': {
      ctx.strokeStyle = mix('#d9c08a', '#6a6070', night); ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x + 10, -offsetY); ctx.lineTo(o.x + 10, o.y);
      ctx.moveTo(o.x + o.w - 10, -offsetY); ctx.lineTo(o.x + o.w - 10, o.y);
      ctx.stroke();
      ctx.fillStyle = wood; ctx.fillRect(o.x, o.y, o.w, 12);
      ctx.fillStyle = woodDark; ctx.fillRect(o.x, o.y + 9, o.w, 3);
      if (o.bonus) {
        // まだ乗っていない足場には、星マーク
        ctx.fillStyle = '#ffe066';
        star(o.x + o.w / 2, o.y - 18, 8);
      }
      break;
    }
    case 'tramp': {
      // トランポリン（乗ると大ジャンプ）
      const sq = o.squash > 0 ? o.squash * 10 : 0;
      ctx.fillStyle = mix('#5a5a6e', '#2a2a3a', night);
      ctx.fillRect(o.x + 4, GROUND - 14, 4, 14); ctx.fillRect(o.x + o.w - 8, GROUND - 14, 4, 14);
      ctx.fillStyle = mix('#1f8fff', '#1a4a8a', night);
      ctx.beginPath();
      ctx.moveTo(o.x, GROUND - 16); ctx.quadraticCurveTo(o.x + o.w / 2, GROUND - 16 + sq * 1.4, o.x + o.w, GROUND - 16);
      ctx.lineTo(o.x + o.w, GROUND - 12); ctx.quadraticCurveTo(o.x + o.w / 2, GROUND - 12 + sq * 1.4, o.x, GROUND - 12);
      ctx.fill();
      ctx.fillStyle = mix('#ff3d6e', '#7a2a4a', night);
      ctx.fillRect(o.x - 2, GROUND - 18, 6, 6); ctx.fillRect(o.x + o.w - 4, GROUND - 18, 6, 6);
      // 上向きの矢印（ここで跳べるよ）
      const bob = Math.sin(G.time * 6) * 3;
      ctx.fillStyle = `rgba(255,255,255,${0.75 - night * 0.3})`;
      ctx.beginPath(); ctx.moveTo(o.x + o.w / 2, GROUND - 40 + bob); ctx.lineTo(o.x + o.w / 2 - 7, GROUND - 30 + bob);
      ctx.lineTo(o.x + o.w / 2 + 7, GROUND - 30 + bob); ctx.fill();
      break;
    }
    case 'log': {
      // 転がる丸太（年輪が回る）
      const cx = o.x + 17, cy = GROUND - 16;
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, 16, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = wood; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = woodDark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(o.ang);
      ctx.strokeStyle = mix('#5a3a1e', '#221a1c', night); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.moveTo(0, -15); ctx.lineTo(0, -3); ctx.stroke();
      ctx.restore();
      // 速さの線
      ctx.strokeStyle = `rgba(255,255,255,${0.35 - night * 0.15})`; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(cx + 20 + i * 4, cy - 8 + i * 7); ctx.lineTo(cx + 30 + i * 6, cy - 8 + i * 7); ctx.stroke(); }
      break;
    }
    case 'drone': {
      const cx = o.x + o.w / 2, cy = droneY(o);
      // 影（低いほど濃い）
      ctx.fillStyle = `rgba(0,0,0,${o.high ? 0.12 : 0.22})`;
      ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, 14, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = mix('#3b4252', '#1c2030', night);
      ctx.fillRect(cx - 17, cy - 9, 34, 3);                     // うで
      ctx.beginPath(); ctx.ellipse(cx, cy, 11, 7, 0, 0, Math.PI * 2); ctx.fill(); // 体
      // プロペラ（くるくる）
      ctx.fillStyle = 'rgba(220,230,255,.6)';
      const pw = 9 * Math.abs(Math.sin(G.time * 50));
      ctx.fillRect(cx - 17 - pw, cy - 11, pw * 2, 2); ctx.fillRect(cx + 17 - pw, cy - 11, pw * 2, 2);
      // ライト：赤＝高い（くぐる）、黄＝低い（跳ぶ）
      const blink = Math.sin(G.time * 10) > 0 ? 1 : 0.45;
      ctx.save();
      ctx.shadowColor = o.high ? '#ff3b3b' : '#ffd23f'; ctx.shadowBlur = 10;
      ctx.fillStyle = o.high ? `rgba(255,70,70,${blink})` : `rgba(255,215,60,${blink})`;
      ctx.beginPath(); ctx.arc(cx - 6, cy + 1, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 向き（高いなら下向き、低いなら上向きの小さな矢印）
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      if (o.high) { ctx.moveTo(cx, cy + 18); ctx.lineTo(cx - 5, cy + 12); ctx.lineTo(cx + 5, cy + 12); }
      else { ctx.moveTo(cx, cy - 22); ctx.lineTo(cx - 5, cy - 16); ctx.lineTo(cx + 5, cy - 16); }
      ctx.fill();
      break;
    }
    case 'hammer': {
      const h = hammerHead(o);
      // 上のはり（ロープでつるしている）
      ctx.strokeStyle = mix('#d9c08a', '#6a6070', night); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(h.px - 40, -offsetY); ctx.lineTo(h.px - 40, h.py); ctx.moveTo(h.px + 40, -offsetY); ctx.lineTo(h.px + 40, h.py); ctx.stroke();
      ctx.fillStyle = woodDark; ctx.fillRect(h.px - 50, h.py - 6, 100, 10);
      // 鎖
      ctx.strokeStyle = mix('#9aa3b5', '#4a5060', night); ctx.lineWidth = 3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(h.px, h.py); ctx.lineTo(h.x, h.y); ctx.stroke();
      ctx.setLineDash([]);
      // ハンマーの頭（横向きの丸太）
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(-h.a);
      ctx.fillStyle = wood; ctx.fillRect(-26, -HAMMER_R, 52, HAMMER_R * 2);
      ctx.fillStyle = woodDark; ctx.fillRect(-26, -HAMMER_R, 6, HAMMER_R * 2); ctx.fillRect(20, -HAMMER_R, 6, HAMMER_R * 2);
      ctx.fillStyle = mix('#e63946', '#7a2a3a', night); ctx.fillRect(-6, -HAMMER_R, 12, HAMMER_R * 2);
      ctx.restore();
      break;
    }
  }
}

// 振り子ハンマーに当たったか（円と四角の当たり判定・少し甘め）
function hitHammer(o, b) {
  const h = hammerHead(o);
  const r = HAMMER_R - 3;
  const hx = h.x, hy = h.y;
  // 頭は横長なので、3 つの円で調べる
  for (const dx of [-18, 0, 18]) {
    const cx = hx + dx * Math.cos(h.a), cy = hy - dx * Math.sin(h.a);
    const nx = clamp(cx, b.x, b.x + b.w), ny = clamp(cy, b.y, b.y + b.h);
    if ((cx - nx) ** 2 + (cy - ny) ** 2 < r * r) return true;
  }
  return false;
}

// ================= 森の区間 =================
// 背景の木や葉っぱ（森の中で流れる）
const FOREST_SPAN = 2600;
const forestFar = Array.from({ length: 26 }, (_, i) => ({ x: i * 100 + srand() * 60, w: 10 + srand() * 14 }));
const forestNear = Array.from({ length: 13 }, (_, i) => ({ x: i * 200 + srand() * 120, w: 24 + srand() * 22 }));
const forestCanopy = Array.from({ length: 22 }, (_, i) => ({ x: i * 120 + srand() * 60, y: srand() * 40, rx: 60 + srand() * 40, ry: 34 + srand() * 22 }));
const forestLeaves = Array.from({ length: 16 }, () => ({ x: srand(), y: srand(), v: 0.08 + srand() * 0.1, ph: srand() * 6 }));
const fireflies = Array.from({ length: 22 }, () => ({ x: srand(), y: srand(), ph: srand() * 6 }));
const wrapX = (x, span, pad) => ((x % span) + span) % span - pad;

// 森の背景（陸の背景の上に、a の濃さで重ねる）
function drawForest(scroll, night, time, a) {
  const top = -offsetY;
  ctx.save();
  ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, top, 0, GROUND);
  g.addColorStop(0, mix('#2f6b3a', '#06140f', night));
  g.addColorStop(1, mix('#a8cf74', '#183020', night));
  ctx.fillStyle = g; ctx.fillRect(0, top, W, GROUND - top);
  // 遠くの木の幹
  ctx.fillStyle = mix('#5d8a4e', '#112218', night);
  for (const t of forestFar) {
    const x = wrapX(t.x - scroll * 0.2, FOREST_SPAN, 40);
    if (x < W + 40) ctx.fillRect(x, top, t.w, GROUND - top);
  }
  // 木もれ日
  if (night < 0.85) {
    ctx.fillStyle = `rgba(255,248,200,${0.13 * (1 - night)})`;
    for (let i = 0; i < 5; i++) {
      const x = wrapX(i * 260 + 80 - scroll * 0.1, 1300, 100);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x + 50, top); ctx.lineTo(x - 40, GROUND); ctx.lineTo(x - 120, GROUND); ctx.fill();
    }
  }
  // 近くの木の幹（根元が広がる）
  for (const t of forestNear) {
    const x = wrapX(t.x - scroll * 0.45, FOREST_SPAN, 80);
    if (x > W + 80) continue;
    ctx.fillStyle = mix('#6b4a2e', '#1b130d', night);
    ctx.fillRect(x, top, t.w, GROUND - top);
    ctx.beginPath(); ctx.moveTo(x - 14, GROUND); ctx.quadraticCurveTo(x, GROUND - 10, x, GROUND - 40);
    ctx.lineTo(x + t.w, GROUND - 40); ctx.quadraticCurveTo(x + t.w, GROUND - 10, x + t.w + 14, GROUND); ctx.fill();
    ctx.strokeStyle = mix('#553a22', '#140e09', night); ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { const bx = x + 5 + k * (t.w - 10) / 2; ctx.beginPath(); ctx.moveTo(bx, top + 40 + k * 30); ctx.lineTo(bx + 2, GROUND - 50 - k * 20); ctx.stroke(); }
  }
  // 上の葉っぱ
  ctx.fillStyle = mix('#2f8a3a', '#0b2414', night);
  for (const c of forestCanopy) {
    const x = wrapX(c.x - scroll * 0.45, FOREST_SPAN, 120);
    if (x > W + 120) continue;
    ctx.beginPath(); ctx.ellipse(x, top + 10 + c.y, c.rx, c.ry, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = mix('#3fa24a', '#0f2e1a', night);
  for (const c of forestCanopy) {
    const x = wrapX(c.x + 50 - scroll * 0.45, FOREST_SPAN, 120);
    if (x > W + 120) continue;
    ctx.beginPath(); ctx.ellipse(x, top + c.y - 4, c.rx * 0.6, c.ry * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 舞う葉っぱ
  ctx.fillStyle = mix('#7cc05a', '#2a4a2a', night);
  for (const l of forestLeaves) {
    const x = wrapX(l.x * (W + 100) - scroll * 0.6 + Math.sin(time * 2 + l.ph) * 20, W + 100, 50);
    const y = top + (((l.y + time * l.v) % 1) * (GROUND - top));
    ctx.beginPath(); ctx.ellipse(x, y, 4, 2, time * 2 + l.ph, 0, Math.PI * 2); ctx.fill();
  }
  // 夜はホタル
  if (night > 0.3) {
    for (const f of fireflies) {
      const k = clamp((night - 0.3) * 2, 0, 1) * (0.5 + 0.5 * Math.sin(time * 3 + f.ph));
      const x = wrapX(f.x * (W + 60) - scroll * 0.3 + Math.sin(time + f.ph) * 15, W + 60, 30);
      const y = 120 + f.y * (GROUND - 140) + Math.sin(time * 1.3 + f.ph) * 10;
      ctx.fillStyle = `rgba(230,255,120,${k})`;
      ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
// 森の地面（苔と落ち葉）。drawGround のあとに重ねる
function drawForestFloor(scroll, night, a, pits) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = mix('#4a8a34', '#16301a', night);
  ctx.fillRect(0, GROUND, W, 7);
  ctx.fillStyle = mix('#c07a30', '#3a2a18', night);
  for (let i = 0; i < 30; i++) {
    const x = wrapX(i * 53 - scroll, 1590, 10);
    if (x > W) continue;
    ctx.beginPath(); ctx.ellipse(x, GROUND + 3 + (i % 3), 3, 1.5, i, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // 穴は上から消さない
  for (const p of pits) { ctx.fillStyle = '#1a0f16'; ctx.fillRect(p.x, GROUND, p.w, 7); }
}

// 森の障害物
// lion：走ってくるライオン / root：低い木の根っこ / arch：アーチになった根っこ（くぐる）/ boulder：岩（h で高さ）
const FOREST_KINDS = new Set(['lion', 'root', 'arch', 'boulder']);
function makeForestObstacle(x, speed) {
  const pool = ['root', 'root', 'arch', 'arch', 'boulder', 'boulder', 'bigboulder', 'lion', 'lion'];
  const kind = pool[Math.floor(Math.random() * pool.length)];
  switch (kind) {
    case 'root': return { kind, x, w: 70 };
    case 'arch': return { kind, x, w: 44 };
    case 'boulder': return { kind, x, w: 40, h: 26 + Math.random() * 8 };
    case 'bigboulder': return { kind: 'boulder', x, w: 52, h: 92 + Math.random() * 12 }; // 壁と同じ：二段ジャンプか、上に乗る
    case 'lion': {
      // 丸太と同じように、来るのが早いぶん奥に置く（森の中は流れが settings.forestSpeed 倍なので、それに合わせる）
      const roll = 160, flow = speed * settings.forestSpeed;
      return { kind, x: x + roll * Math.max(0, x - PX) / flow, w: 56, roll, heard: false, passed: false };
    }
  }
}
function drawForestObstacle(o, night) {
  const wood = mix('#7a5232', '#2a1d14', night), woodDark = mix('#5a3a20', '#1a120c', night);
  switch (o.kind) {
    case 'root': {
      ctx.fillStyle = wood;
      ctx.beginPath(); ctx.moveTo(o.x - 4, GROUND + 2);
      ctx.quadraticCurveTo(o.x + 8, GROUND - 28, o.x + 30, GROUND - 22);
      ctx.quadraticCurveTo(o.x + 52, GROUND - 30, o.x + o.w + 4, GROUND + 2); ctx.fill();
      ctx.strokeStyle = woodDark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(o.x + 10, GROUND - 8); ctx.quadraticCurveTo(o.x + 30, GROUND - 20, o.x + 58, GROUND - 6); ctx.stroke();
      ctx.fillStyle = mix('#6cc04a', '#1e3a1e', night);
      ctx.beginPath(); ctx.ellipse(o.x + 40, GROUND - 25, 5, 2.5, -0.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'arch': {
      // 後ろで地面に下りる根（当たらない・飾り）
      ctx.strokeStyle = woodDark; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(o.x + 4, BOARD_BOTTOM - 6); ctx.quadraticCurveTo(o.x - 18, BOARD_BOTTOM, o.x - 26, GROUND);
      ctx.moveTo(o.x + o.w - 4, BOARD_BOTTOM - 6); ctx.quadraticCurveTo(o.x + o.w + 18, BOARD_BOTTOM, o.x + o.w + 26, GROUND); ctx.stroke();
      // 上から下りてくる太い幹と、からまった根（背景の木とまぎれないように、赤っぽい色とふち取り）
      ctx.fillStyle = mix('#9a5a2e', '#3a2014', night);
      ctx.strokeStyle = mix('#3a2010', '#120a06', night); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.rect(o.x + 6, -offsetY - 4, o.w - 12, BOARD_BOTTOM + offsetY - 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(o.x - 4, BOARD_BOTTOM - 18, o.w + 8, 18, 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = woodDark; ctx.lineWidth = 2;
      for (let y = BOARD_BOTTOM - 40; y > -offsetY; y -= 34) { ctx.beginPath(); ctx.moveTo(o.x + 10, y); ctx.lineTo(o.x + o.w - 12, y - 6); ctx.stroke(); }
      // つたの葉（くぐる目じるし）
      ctx.fillStyle = mix('#6cc04a', '#1e3a1e', night);
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(o.x + 2 + i * 10, BOARD_BOTTOM - 2 + (i % 2) * 3, 4, 2.4, i, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'boulder': {
      const top = GROUND - o.h;
      ctx.fillStyle = mix('#8a8a90', '#2c2c38', night);
      ctx.beginPath(); ctx.moveTo(o.x - 2, GROUND + 2);
      ctx.quadraticCurveTo(o.x - 4, top + 6, o.x + o.w * 0.35, top);
      ctx.quadraticCurveTo(o.x + o.w * 0.8, top - 2, o.x + o.w + 2, top + 10);
      ctx.lineTo(o.x + o.w + 3, GROUND + 2); ctx.fill();
      ctx.fillStyle = mix('#6e6e78', '#22222c', night);
      ctx.beginPath(); ctx.ellipse(o.x + o.w * 0.65, top + o.h * 0.55, o.w * 0.2, o.h * 0.18, 0.3, 0, Math.PI * 2); ctx.fill();
      // 上の苔
      ctx.fillStyle = mix('#5aa83a', '#1a3a1a', night);
      ctx.beginPath(); ctx.ellipse(o.x + o.w * 0.45, top + 2, o.w * 0.35, 4, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'lion': {
      const t = G.time * 16, bx = o.x + 30, by = GROUND - 20;
      const fur = mix('#e3a64a', '#5a4630', night), mane = mix('#a8582a', '#3a2418', night);
      // しっぽ
      ctx.strokeStyle = fur; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx + 20, by - 4); ctx.quadraticCurveTo(bx + 32, by - 14 + Math.sin(t) * 4, bx + 36, by - 20); ctx.stroke();
      ctx.fillStyle = mane; ctx.beginPath(); ctx.arc(bx + 36, by - 21, 3.5, 0, Math.PI * 2); ctx.fill();
      // 足（ギャロップ）
      ctx.strokeStyle = mix('#cf9038', '#4a3a28', night); ctx.lineWidth = 5;
      const legs = [[-14, 0], [-8, 1.6], [12, 3.1], [18, 4.7]];
      for (const [lx, ph] of legs) {
        const s = Math.sin(t + ph);
        ctx.beginPath(); ctx.moveTo(bx + lx, by + 4); ctx.lineTo(bx + lx + s * 7, GROUND - 1); ctx.stroke();
      }
      // 体
      ctx.fillStyle = fur;
      ctx.beginPath(); ctx.ellipse(bx + 2, by - 2 + Math.sin(t * 2) * 1, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
      // たてがみと顔（左向き）
      const hx = o.x + 8, hy = GROUND - 30 + Math.sin(t * 2) * 1;
      ctx.fillStyle = mane;
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 9, hy + Math.sin(a) * 9, 6, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = fur; ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1a10';
      ctx.beginPath(); ctx.arc(hx - 4, hy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 2, hy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx - 6, hy + 2); ctx.lineTo(hx - 2, hy + 2); ctx.lineTo(hx - 4, hy + 4); ctx.fill();
      // ガオーの口
      ctx.fillStyle = '#7a1a1a'; ctx.beginPath(); ctx.ellipse(hx - 4, hy + 6, 3, 2 + Math.abs(Math.sin(t * 0.5)) * 1.5, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
}

// 森の区間の進み方（step の中から呼ぶ）
function stepForest(dt) {
  const ahead = (m) => G.obs.some((o) => o.x + o.w > PX - m);
  const showing = G.forest === 'entering' || G.forest === 'forest' || G.forest === 'out';
  G.forestMix = clamp(G.forestMix + (showing ? dt : -dt), 0, 1); // 1 秒かけて切りかわる
  switch (G.forest) {
    case 'land':
      if (stage().forest && G.feat.forest && G.score >= G.nextForest && G.rocketT <= 0 && G.sea === 'land') {
        G.forest = 'warn';
        G.kmText = '🌲 森に入るぞ！'; G.kmT = 1.4;
        sfx.leaves();
      }
      break;
    case 'warn':
      if (!ahead(20)) { G.forest = 'entering'; award('forest'); }
      break;
    case 'entering':
      if (G.forestMix >= 1) { G.forest = 'forest'; G.forestT = settings.forestTime; }
      break;
    case 'forest':
      G.forestT -= dt;
      if (G.forestT <= 0) G.forest = 'out';
      break;
    case 'out':
      if (!ahead(20)) {
        G.forest = 'leaving';
        G.bonus += 200; G.flash = 0.6;
        G.kmText = '🌲 森を抜けた！ +200'; G.kmT = 1.4;
        sfx.bonus();
      }
      break;
    case 'leaving':
      if (G.forestMix <= 0) {
        G.forest = 'land';
        G.nextForest = G.score + settings.forestEvery * (0.8 + Math.random() * 0.4);
        G.nextSea = Math.max(G.nextSea, G.score + 400); // 続けて海にならないように
      }
      break;
  }
}

// ================= 海 =================
// 走っていると、ときどき海の中の区間になる。大波で潜って、泡で陸に戻る
const SEA_TOP = 70;               // 水面の高さ
const SURF = SEA_TOP + 30;        // 泳いでいる時の p.y の一番上（体が水面から出ない）
const SWIM_FALL = 240;            // 沈む速さの上限
const seaFish = Array.from({ length: 14 }, () => ({ x: srand() * 2000, y: 110 + srand() * 120, s: 0.5 + srand() * 0.7, ph: srand() * 6 }));
const seaWeeds = Array.from({ length: 30 }, (_, i) => ({ x: i * 80 + srand() * 50, h: 30 + srand() * 50, ph: srand() * 6 }));
const seaBubbles = Array.from({ length: 40 }, () => ({ x: srand(), y: srand(), r: 1 + srand() * 2.5, v: 0.05 + srand() * 0.08 }));

// 海の色（t：0 = 夕方、1 = 夜）
const SEA_PAL = {
  top: ['#3fc1e0', '#0d3a66'],
  mid: ['#127bb8', '#082650'],
  deep: ['#0a3f78', '#030d26'],
  ridge: ['#0c5a8e', '#061a3a'],
  sand: ['#e3c47e', '#4a4560'],
  sandDark: ['#c9a660', '#363247'],
  weed: ['#2f9a6a', '#173d3a'],
};
const seaCol = (k, t) => mix(SEA_PAL[k][0], SEA_PAL[k][1], t);

function drawSea(scroll, night, time) {
  // 水の色
  const g = ctx.createLinearGradient(0, -offsetY, 0, GROUND);
  g.addColorStop(0, seaCol('top', night));
  g.addColorStop(0.45, seaCol('mid', night));
  g.addColorStop(1, seaCol('deep', night));
  ctx.fillStyle = g;
  ctx.fillRect(0, -offsetY, W, viewH);

  // 水面（下から見上げた、ゆらゆらした明るい帯）
  ctx.fillStyle = `rgba(200,245,255,${0.35 - night * 0.2})`;
  ctx.beginPath();
  ctx.moveTo(0, -offsetY);
  for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, SEA_TOP + Math.sin(x * 0.03 + time * 2.2) * 4 + Math.sin(x * 0.011 - time * 1.3) * 3);
  ctx.lineTo(W, -offsetY);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${0.6 - night * 0.3})`; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, SEA_TOP + Math.sin(x * 0.03 + time * 2.2) * 4 + Math.sin(x * 0.011 - time * 1.3) * 3);
  ctx.stroke();

  // 差しこむ光の筋
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 260 - scroll * 0.08 + Math.sin(time * 0.4 + i) * 30) % (W + 300) + W + 300) % (W + 300) - 150;
    const a = (0.07 + Math.sin(time * 0.9 + i * 2) * 0.03) * (1 - night * 0.7);
    const lg = ctx.createLinearGradient(0, SEA_TOP, 0, GROUND);
    lg.addColorStop(0, `rgba(210,250,255,${a})`); lg.addColorStop(1, 'rgba(210,250,255,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x, SEA_TOP); ctx.lineTo(x + 50, SEA_TOP); ctx.lineTo(x + 140, GROUND); ctx.lineTo(x + 60, GROUND); ctx.fill();
  }
  ctx.restore();

  // 遠くの岩山
  drawRidge(midRidge, scroll * 0.15, 245, seaCol('ridge', night));

  // 遠くの魚の群れ
  ctx.fillStyle = `rgba(${night > 0.5 ? '120,170,220' : '200,240,255'},0.45)`;
  for (const f of seaFish) {
    const span = 2000;
    const x = ((f.x - scroll * 0.3 - time * 30 * f.s) % span + span) % span - 100;
    if (x > W + 20) continue;
    const y = f.y + Math.sin(time * 1.5 + f.ph) * 8;
    for (let k = 0; k < 3; k++) {
      const fx = x + k * 14 * f.s, fy = y + (k % 2) * 8 * f.s;
      ctx.beginPath(); ctx.ellipse(fx, fy, 6 * f.s, 2.5 * f.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fx + 5 * f.s, fy); ctx.lineTo(fx + 9 * f.s, fy - 3 * f.s); ctx.lineTo(fx + 9 * f.s, fy + 3 * f.s); ctx.fill();
    }
  }

  // 海藻（ゆらゆら）
  ctx.strokeStyle = seaCol('weed', night); ctx.lineWidth = 4; ctx.lineCap = 'round';
  const span = 2400;
  for (const w of seaWeeds) {
    const x = ((w.x - scroll * 0.6) % span + span) % span - 40;
    if (x > W + 40) continue;
    ctx.beginPath(); ctx.moveTo(x, GROUND);
    for (let k = 1; k <= 5; k++) ctx.lineTo(x + Math.sin(time * 1.8 + w.ph + k * 0.7) * k * 2, GROUND - (w.h * k) / 5);
    ctx.stroke();
  }

  // 砂の海底
  const sg = ctx.createLinearGradient(0, GROUND, 0, H);
  sg.addColorStop(0, seaCol('sand', night)); sg.addColorStop(1, seaCol('sandDark', night));
  ctx.fillStyle = sg;
  ctx.fillRect(0, GROUND, W, H - GROUND + 40);
  ctx.fillStyle = seaCol('sandDark', night);
  for (let k = Math.floor(scroll / 38) * 38 - scroll; k < W; k += 38) {
    const kk = Math.round(k + scroll);
    ctx.beginPath(); ctx.ellipse(k + (kk % 17), GROUND + 14 + ((kk / 38) % 3) * 12, 9, 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  // 海底のゆらめく光
  ctx.fillStyle = `rgba(255,255,230,${0.12 - night * 0.08})`;
  for (let i = 0; i < 10; i++) {
    const x = ((i * 97 - scroll * 1.0 + Math.sin(time * 2 + i) * 12) % (W + 60) + W + 60) % (W + 60) - 30;
    ctx.beginPath(); ctx.ellipse(x, GROUND + 4, 16, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  }

  // のぼっていく泡
  ctx.strokeStyle = 'rgba(220,250,255,0.5)'; ctx.lineWidth = 1;
  for (const b of seaBubbles) {
    const y = GROUND - (((b.y + time * b.v) % 1) * (GROUND - SEA_TOP));
    const x = ((b.x * (W + 100) - scroll * 0.4 + Math.sin(time * 3 + b.y * 20) * 4) % (W + 100) + W + 100) % (W + 100) - 50;
    ctx.beginPath(); ctx.arc(x, y, b.r, 0, Math.PI * 2); ctx.stroke();
  }
}

// 海の障害物
// rock：海底から生えた岩とサンゴ（bottom）・上から下がった岩（top）・上下で門のようになった岩（gate）
// jelly：クラゲ / puffer：フグ / shark：サメ / chest：宝箱
const jellyY = (o) => o.baseY + Math.sin(G.time * 1.6 + o.ph) * 45;
function seaGapTime() { return 0.95; } // 上から下まで泳いで動くのにかかる時間（約）
function nextSeaGap(speed, o) {
  const flow = speed * settings.seaSpeed;
  let gap = flow * seaGapTime() + 70 + flow * (0.15 + Math.random() * 0.7) * settings.obstacleGap;
  if (o && o.kind === 'shark') gap += flow * 0.5;
  return gap;
}
function makeSeaObstacle(x, speed, score) {
  const pool = ['bottom', 'bottom', 'top', 'jelly', 'jelly', 'puffer', 'puffer'];
  if (score > 2500) pool.push('gate', 'gate');
  if (G.seaCount >= 2) pool.push('shark', 'shark');
  let kind = pool[Math.floor(Math.random() * pool.length)];
  if (G.seaChests < 2 && G.seaSpawned > 2 && Math.random() < 0.12) kind = 'chest';
  G.seaSpawned++;
  const mid = () => SEA_TOP + 60 + Math.random() * (GROUND - SEA_TOP - 120);
  switch (kind) {
    case 'bottom': return { kind: 'rock', x, w: 46, bottomH: 40 + Math.random() * 60, topY: null, seed: Math.random() * 100 };
    case 'top': return { kind: 'rock', x, w: 46, bottomH: 0, topY: SEA_TOP + 60 + Math.random() * 40, seed: Math.random() * 100 };
    case 'gate': {
      // すき間 130 の門
      const c = SEA_TOP + 80 + Math.random() * (GROUND - SEA_TOP - 160);
      return { kind: 'rock', x, w: 46, bottomH: GROUND - (c + 65), topY: c - 65, seed: Math.random() * 100 };
    }
    case 'jelly': return { kind: 'jelly', x, w: 30, baseY: SEA_TOP + 75 + Math.random() * (GROUND - SEA_TOP - 150), ph: Math.random() * 6 };
    case 'puffer': return { kind: 'puffer', x, w: 36, y: mid(), r: 10, ph: Math.random() * 6, puffed: false };
    case 'shark': {
      // 向かってくる。来るのが早いぶん、最初は奥に置く
      const roll = 170, flow = speed * settings.seaSpeed;
      return { kind: 'shark', x: x + roll * Math.max(0, x - PX) / flow, w: 84, y: mid(), roll, warned: false };
    }
    case 'chest': G.seaChests++; return { kind: 'chest', x, w: 34, open: false };
  }
}
// 当たり判定。四角は { x, y, w, h }、丸は { cx, cy, r }
function seaHitShapes(o) {
  switch (o.kind) {
    case 'rock': {
      const out = [];
      if (o.bottomH > 0) out.push({ x: o.x + 5, y: GROUND - o.bottomH + 4, w: o.w - 10, h: o.bottomH });
      if (o.topY !== null) out.push({ x: o.x + 5, y: -400, w: o.w - 10, h: o.topY + 400 - 4 });
      return out;
    }
    case 'jelly': return [{ cx: o.x + 15, cy: jellyY(o), r: 12 }];
    case 'puffer': return [{ cx: o.x + 18, cy: o.y + Math.sin(G.time * 2 + o.ph) * 6, r: o.r * 0.85 }];
    case 'shark': return [{ x: o.x + 8, y: o.y - 8, w: 60, h: 16 }];
    default: return [];
  }
}
function boxHit(b, s) {
  if (s.r !== undefined) {
    const nx = clamp(s.cx, b.x, b.x + b.w), ny = clamp(s.cy, b.y, b.y + b.h);
    return (s.cx - nx) ** 2 + (s.cy - ny) ** 2 < s.r * s.r;
  }
  return b.x < s.x + s.w && b.x + b.w > s.x && b.y < s.y + s.h && b.y + b.h > s.y;
}
// 星を、泡と一緒に波の形に並べる
function placeSeaStars(from, gap) {
  if (!G.feat.stars) return;
  const n = 5, space = 30;
  const start = from + gap / 2 - ((n - 1) * space) / 2;
  if (start < from + 20) return;
  const cy = SEA_TOP + 70 + Math.random() * (GROUND - SEA_TOP - 130);
  const ph = Math.random() * 6;
  for (let i = 0; i < n; i++) G.stars.push({ x: start + i * space, y: cy + Math.sin(ph + i * 0.9) * 25, taken: false, t: 0 });
}

function drawSeaObstacle(o, night) {
  const dark = (a, b) => mix(a, b, night);
  switch (o.kind) {
    case 'rock': {
      const r = makeRandom(Math.floor(o.seed * 1000));
      if (o.bottomH > 0) {
        const top = GROUND - o.bottomH;
        ctx.fillStyle = dark('#5d5478', '#262238');
        ctx.beginPath(); ctx.moveTo(o.x - 4, GROUND + 4);
        ctx.lineTo(o.x, top + 14); ctx.quadraticCurveTo(o.x + 4, top, o.x + 18, top + 2);
        ctx.quadraticCurveTo(o.x + 34, top - 3, o.x + o.w - 2, top + 12); ctx.lineTo(o.x + o.w + 4, GROUND + 4); ctx.fill();
        ctx.fillStyle = dark('#443c5c', '#1b1829');
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(o.x + 8 + r() * 30, top + 18 + r() * (o.bottomH - 22), 3 + r() * 3, 0, Math.PI * 2); ctx.fill(); }
        // 上に生えたサンゴ
        ctx.strokeStyle = dark('#ff6f91', '#6a2a48'); ctx.lineWidth = 3.5; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const bx = o.x + 8 + i * 14, by = top + 4;
          const sway = Math.sin(G.time * 2 + i + o.seed) * 1.5;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + sway, by - 14);
          ctx.moveTo(bx + sway * 0.5, by - 7); ctx.lineTo(bx - 5 + sway, by - 13);
          ctx.moveTo(bx + sway * 0.7, by - 10); ctx.lineTo(bx + 5 + sway, by - 18);
          ctx.stroke();
        }
      }
      if (o.topY !== null) {
        // 上から下がった岩（水面の上から）
        ctx.fillStyle = dark('#4e4668', '#211d31');
        ctx.beginPath(); ctx.moveTo(o.x - 4, -offsetY);
        ctx.lineTo(o.x, o.topY - 16);
        for (let i = 0; i <= 4; i++) ctx.lineTo(o.x + (o.w / 4) * i, o.topY - (i % 2 ? 0 : 10) - r() * 4);
        ctx.lineTo(o.x + o.w + 4, -offsetY); ctx.fill();
        // 下がった海藻
        ctx.strokeStyle = dark('#3fae78', '#1a4a3c'); ctx.lineWidth = 2.5;
        for (let i = 0; i < 3; i++) {
          const bx = o.x + 8 + i * 15;
          ctx.beginPath(); ctx.moveTo(bx, o.topY - 8);
          for (let k = 1; k <= 4; k++) ctx.lineTo(bx + Math.sin(G.time * 2.2 + k + i) * 3, o.topY - 8 + k * 6);
          ctx.stroke();
        }
      }
      break;
    }
    case 'jelly': {
      const cx = o.x + 15, cy = jellyY(o);
      const pulse = 1 + Math.sin(G.time * 5 + o.ph) * 0.08;
      ctx.save();
      ctx.shadowColor = '#ff9be0'; ctx.shadowBlur = 12;
      ctx.fillStyle = `rgba(255,${night > 0.5 ? 140 : 170},230,0.78)`;
      ctx.beginPath(); ctx.ellipse(cx, cy, 15 * pulse, 12 / pulse, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.ellipse(cx - 5, cy - 6, 4, 2.5, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,240,.75)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const tx = cx - 9 + i * 6;
        ctx.beginPath(); ctx.moveTo(tx, cy);
        for (let k = 1; k <= 4; k++) ctx.lineTo(tx + Math.sin(G.time * 4 + k + i) * 2.5, cy + k * 6);
        ctx.stroke();
      }
      break;
    }
    case 'puffer': {
      const cx = o.x + 18, cy = o.y + Math.sin(G.time * 2 + o.ph) * 6, r = o.r;
      // とげ（ふくらむと出る）
      if (r > 13) {
        ctx.strokeStyle = dark('#d9a030', '#6a5020'); ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.lineTo(cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5)); ctx.stroke();
        }
      }
      ctx.fillStyle = dark('#ffc94a', '#7a6230');
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = dark('#fff1c0', '#9a8a60');
      ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.35, r * 0.75, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      // しっぽ（右を向いて泳いでくる＝しっぽは右）
      ctx.fillStyle = dark('#f0a830', '#6a5020');
      ctx.beginPath(); ctx.moveTo(cx + r - 2, cy); ctx.lineTo(cx + r + 9, cy - 6 + Math.sin(G.time * 12) * 2); ctx.lineTo(cx + r + 9, cy + 6 - Math.sin(G.time * 12) * 2); ctx.fill();
      // 目と口
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - r * 0.45, cy - r * 0.25, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(cx - r * 0.5, cy - r * 0.25, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a3a20'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx - r + 3, cy + 2, 2.5, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'shark': {
      const x = o.x, y = o.y;
      const tail = Math.sin(G.time * 10) * 4;
      ctx.fillStyle = dark('#8a9bb0', '#3a4458');
      // しっぽ
      ctx.beginPath(); ctx.moveTo(x + 66, y); ctx.lineTo(x + 84, y - 14 + tail); ctx.lineTo(x + 78, y + tail * 0.3); ctx.lineTo(x + 84, y + 12 + tail); ctx.fill();
      // せびれ・むなびれ
      ctx.beginPath(); ctx.moveTo(x + 30, y - 9); ctx.lineTo(x + 42, y - 26); ctx.lineTo(x + 48, y - 8); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 26, y + 6); ctx.lineTo(x + 34, y + 18); ctx.lineTo(x + 40, y + 6); ctx.fill();
      // 体
      ctx.beginPath(); ctx.ellipse(x + 38, y, 34, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = dark('#e8eef5', '#7a8496');
      ctx.beginPath(); ctx.ellipse(x + 36, y + 4, 28, 6, 0, 0, Math.PI); ctx.fill();
      // 目と歯
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + 14, y - 3, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); for (let i = 0; i < 4; i++) { ctx.moveTo(x + 8 + i * 4, y + 4); ctx.lineTo(x + 10 + i * 4, y + 7); ctx.lineTo(x + 12 + i * 4, y + 4); } ctx.stroke();
      // えら
      ctx.strokeStyle = dark('#6a7a90', '#2a3242');
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + 22 + i * 3, y - 5); ctx.lineTo(x + 21 + i * 3, y + 3); ctx.stroke(); }
      break;
    }
    case 'chest': {
      const x = o.x, y = GROUND;
      if (o.open) {
        // 開いた宝箱から光
        const lg = ctx.createRadialGradient(x + 17, y - 22, 2, x + 17, y - 22, 40);
        lg.addColorStop(0, 'rgba(255,240,150,.8)'); lg.addColorStop(1, 'rgba(255,240,150,0)');
        ctx.fillStyle = lg; ctx.fillRect(x - 25, y - 65, 85, 70);
      }
      ctx.fillStyle = dark('#9a5a2a', '#4a3020');
      ctx.fillRect(x, y - 20, 34, 20);
      ctx.fillStyle = dark('#ffd23f', '#8a7030');
      ctx.fillRect(x, y - 20, 34, 3); ctx.fillRect(x + 14, y - 14, 6, 8);
      ctx.fillRect(x, y - 20, 3, 20); ctx.fillRect(x + 31, y - 20, 3, 20);
      ctx.fillStyle = dark('#b06a32', '#553828');
      if (o.open) {
        ctx.save(); ctx.translate(x, y - 20); ctx.rotate(-1.9);
        ctx.fillRect(0, 0, 34, 10); ctx.restore();
      } else {
        ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.quadraticCurveTo(x + 17, y - 34, x + 34, y - 20); ctx.fill();
        ctx.fillStyle = dark('#ffd23f', '#8a7030'); ctx.fillRect(x + 15, y - 30, 4, 10);
        // キラッ
        const tw = Math.max(0, Math.sin(G.time * 4 + x * 0.01));
        ctx.fillStyle = `rgba(255,255,220,${tw})`; star(x + 28, y - 30, 5 * tw + 1);
      }
      break;
    }
  }
}

// 海に入る・出る時の、画面を覆う大波と泡
function drawWipe() {
  if (G.sea !== 'diving' && G.sea !== 'surfacing') return;
  const t = G.wipe;
  const top = -offsetY;
  if (G.sea === 'diving') {
    // 右から左へ、大きな波が通りすぎる
    const L = W - t * W * 2.6, band = W * 1.6;
    const g = ctx.createLinearGradient(L, 0, L + band, 0);
    g.addColorStop(0, '#1e88c8'); g.addColorStop(0.2, '#0f5f9e'); g.addColorStop(1, '#0a3f78');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(L + band, top);
    for (let y = top; y <= H + 20; y += 12) ctx.lineTo(L + Math.sin(y * 0.05 + G.time * 8) * 14, y);
    ctx.lineTo(L + band, H + 20);
    ctx.fill();
    // 先っぽのしぶき
    ctx.fillStyle = 'rgba(240,252,255,.9)';
    // 大きさは段の番号 i から決める（y は画面の形によってマイナスになり、半径がマイナスだとエラーで止まる）
    for (let i = 0, y = top; y <= H + 20; i++, y += 16) {
      const x = L + Math.sin(y * 0.05 + G.time * 8) * 14;
      ctx.beginPath(); ctx.arc(x - 2 - ((i * 7) % 10), y, 6 + ((i * 13) % 7), 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // 下から上へ、泡がわき上がる
    const span = viewH;
    const T = top + span - t * span * 2.6, band = span * 1.6;
    const g = ctx.createLinearGradient(0, T, 0, T + band);
    g.addColorStop(0, 'rgba(190,240,255,1)'); g.addColorStop(0.25, '#5cc0e8'); g.addColorStop(1, '#1e88c8');
    ctx.fillStyle = g;
    ctx.fillRect(0, T, W, band);
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W + Math.sin(G.time * 5 + i) * 6;
      const y = T - 10 + ((i * 53) % 60) - 20, r = 4 + (i * 7) % 12;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, T + band + 10 - ((i * 31) % 40), r * 0.6, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

// 海の区間の進み方（step の中から呼ぶ）
function stepSea(dt) {
  const ahead = (m) => G.obs.some((o) => o.x + o.w > PX - m);
  switch (G.sea) {
    case 'land':
      if (stage().sea && G.feat.sea && G.score >= G.nextSea && G.rocketT <= 0 && G.forest === 'land') {
        G.sea = 'warn';
        G.kmText = '🌊 海だ！もぐるぞ！'; G.kmT = 1.4;
        sfx.waveWarn();
        updateHud();
      }
      break;
    case 'warn':
      if (!ahead(20)) { G.sea = 'diving'; G.wipe = 0; sfx.splash(); }
      break;
    case 'diving':
      G.wipe += dt / 0.9;
      if (!G.inWater && G.wipe >= 0.5) {
        // 波で隠れている間に、海の中へ
        G.inWater = true; G.seaCount++; G.seaChests = 0; G.seaSpawned = 0;
        G.obs = []; G.stars = []; G.gadgets = [];
        G.spawnX = W + G.speed * settings.seaSpeed * 1.5;
        Object.assign(p, { y: 200, vy: 0, onGround: false, jumps: 0, holding: false, slideT: 0, stroke: 0 });
        award('sea');
      }
      if (G.wipe >= 1) { G.sea = 'sea'; G.seaT = settings.seaTime; }
      break;
    case 'sea':
      G.seaT -= dt;
      if (G.seaT <= 0) G.sea = 'out';
      break;
    case 'out':
      if (!ahead(30)) { G.sea = 'surfacing'; G.wipe = 0; sfx.surface(); }
      break;
    case 'surfacing':
      G.wipe += dt / 0.9;
      if (G.inWater && G.wipe >= 0.5) {
        G.inWater = false;
        G.obs = []; G.stars = []; G.gadgets = [];
        G.spawnX = W + G.speed * 1.0 + 150;
        Object.assign(p, { y: GROUND, vy: 0, onGround: true, jumps: 0, holding: false, slideT: 0 });
        G.bonus += 200; G.flash = 0.6;
        G.kmText = '🐟 海を泳ぎきった！ +200'; G.kmT = 1.4;
        sfx.bonus();
        G.seaDone++; if (G.seaDone >= 3) award('sea3');
      }
      if (G.wipe >= 1) {
        G.sea = 'land';
        G.nextSea = G.score + settings.seaEvery * (0.8 + Math.random() * 0.4);
        G.nextForest = Math.max(G.nextForest, G.score + 400); // 続けて森にならないように
        updateHud();
      }
      break;
  }
}

// 泳ぐ（step の中から呼ぶ）
function stepSwim(dt) {
  if (p.stroke > 0) p.stroke = Math.max(0, p.stroke - dt * 3);
  p.vy = Math.min(p.vy + settings.waterGravity * dt, SWIM_FALL);
  if (p.vy > SWIM_FALL) p.vy = SWIM_FALL;
  p.y += p.vy * dt;
  if (p.y < SURF) { p.y = SURF; p.vy = Math.max(p.vy, 0); }
  if (p.y >= GROUND) {
    if (!p.onGround) { puff(PX + 13, GROUND, 4); }
    p.y = GROUND; p.vy = 0; p.onGround = true;
  } else p.onGround = false;
  // 半魚人は泡が多い
  const fish = wardrobe.wear === 'fish';
  if (Math.random() < dt * (fish ? 10 : 3)) emit({ x: PX + 30, y: p.y - 14, vx: -20, vy: -40, life: 1.0, r: 1.2 + Math.random() * 1.5, color: '220,250,255', g: -60, grow: 0.3 });
}
// 泳いで、ぶつかったか・宝箱に触ったかを調べる
function stepSwimHits(dt) {
  stepSwim(dt);
  const b = playerBox();
  for (const o of G.obs) {
    if (o.kind === 'chest') {
      if (!o.open && b.x < o.x + o.w && b.x + b.w > o.x && b.y + b.h > GROUND - 26) {
        o.open = true;
        G.bonus += 100; G.flash = 0.5;
        addStars(5);
        sfx.chest();
        award('treasure');
        for (let i = 0; i < 14; i++) emit({ x: o.x + 17, y: GROUND - 22, vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 120, life: 0.9, r: 1.6, color: '255,230,120', g: 120, sparkle: true });
      }
      continue;
    }
    if (G.safeT > 0 && G.starT <= 0) continue;
    if (seaHitShapes(o).some((sh) => boxHit(b, sh))) { hit(o); if (G.state !== 'run') return; }
  }
}
function swimStroke() {
  p.vy = -settings.swimPower; p.stroke = 1; p.onGround = false;
  const fish = wardrobe.wear === 'fish';
  if (fish) jumpSounds.bubble(false); else sfx.bubble();
  for (let i = 0; i < (fish ? 6 : 3); i++) {
    emit({ x: PX + 4 + Math.random() * 10, y: p.y - 8 - Math.random() * 10, vx: -50 - Math.random() * 40, vy: -30 - Math.random() * 40, life: 0.9, r: 1.5 + Math.random() * 2, color: '220,250,255', g: -80, grow: 0.3 });
  }
}

function star(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.fill();
}

// ================= 集める星 =================
// 障害物と障害物のすき間に、ジャンプの弧のように並べる（真ん中はジャンプしないと取れない）
function placeStars(from, gap) {
  if (!G.feat.stars) return; // 1 回遊ぶまでは星を出さない
  const n = 3 + Math.floor(Math.random() * 3);
  const space = 30;
  const start = from + gap / 2 - ((n - 1) * space) / 2;
  if (start < from + 20) return; // すき間がせまい時は出さない
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    G.stars.push({ x: start + i * space, y: GROUND - 42 - 48 * Math.sin(Math.PI * t), taken: false, t: 0 });
  }
}

function drawStars(time) {
  for (const s of G.stars) {
    if (s.x < -20 || s.x > W + 20) continue;
    if (s.taken) {
      // 取った星は、上にふわっと消える
      const a = 1 - s.t / 0.35;
      if (a <= 0) continue;
      ctx.fillStyle = `rgba(255,240,150,${a})`;
      star(s.x, s.y - s.t * 60, 9 + s.t * 20);
      continue;
    }
    const bob = Math.sin(time * 5 + s.x * 0.05) * 2;
    const glow = ctx.createRadialGradient(s.x, s.y + bob, 2, s.x, s.y + bob, 18);
    glow.addColorStop(0, 'rgba(255,230,120,0.55)');
    glow.addColorStop(1, 'rgba(255,230,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(s.x - 18, s.y + bob - 18, 36, 36);
    ctx.fillStyle = '#ffd23f';
    star(s.x, s.y + bob, 10);
    ctx.fillStyle = '#fff6c2';
    star(s.x - 1, s.y + bob - 1, 5);
  }
}

// トランポリンの上の、高い所に並ぶ星
function placeHighStars(cx) {
  if (!G.feat.stars) return;
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    G.stars.push({ x: cx + 40 + i * 34, y: GROUND - 150 - 60 * Math.sin(Math.PI * t), taken: false, t: 0 });
  }
}

// ================= 落ちている電子機器 =================
// 決めた点数を過ぎたら、次のすき間の真ん中に 1 個置く。置いたら true（そのすき間には星を並べない）
function placeGadget(from, gap) {
  if (!stage().gadgets || !G.feat.gadgets || G.score < G.nextGadget || gap < 90) return false;
  const left = Object.keys(GADGETS).filter((k) => gadgets[k] < settings.gadgetGoal);
  let pool = left.length ? left : Object.keys(GADGETS); // 全部そろったら、おまけ
  if (pool.length > 1) pool = pool.filter((k) => k !== G.lastGadget); // 同じ種類が続かないように
  const type = pool[Math.floor(Math.random() * pool.length)];
  // 高さも 3 段からランダム（走ったまま／小ジャンプ／大ジャンプ）
  const y = [GROUND - 30, GROUND - 62, GROUND - 92][Math.floor(Math.random() * 3)] + (Math.random() - 0.5) * 10;
  G.gadgets.push({ x: from + gap / 2, y, type, taken: false, t: 0 });
  G.lastGadget = type;
  rememberGadgetSpot(G.score);
  G.nextGadget = pickGadgetSpot(G.score + settings.gadgetEvery * 0.5, G.score + settings.gadgetEvery * 1.5);
  return true;
}
// 落ちている場所（点数）を最近の 12 か所まで覚えておき、なるべく同じ所に置かない
const gadgetSpots = loadJSON('run.gadgetSpots', []);
function rememberGadgetSpot(score) {
  gadgetSpots.push(Math.round(score));
  while (gadgetSpots.length > 12) gadgetSpots.shift();
  saveJSON('run.gadgetSpots', gadgetSpots);
}
// from〜to の中からランダムに選ぶ。前に置いた所から一番はなれた候補にする
function pickGadgetSpot(from, to) {
  let best = from, bestFar = -1;
  for (let i = 0; i < 12; i++) {
    const c = from + Math.random() * (to - from);
    const far = gadgetSpots.reduce((m, sp) => Math.min(m, Math.abs(sp - c)), Infinity);
    if (far > bestFar) { best = c; bestFar = far; }
    if (far >= 150) break; // 十分はなれていれば決める
  }
  return best;
}
function takeGadget(g) {
  g.taken = true; g.t = 0;
  const info = GADGETS[g.type];
  const goal = settings.gadgetGoal;
  gadgets[g.type] = (gadgets[g.type] || 0) + 1;
  saveJSON('run.gadgets', gadgets);
  sfx.gadget();
  for (let i = 0; i < 10; i++) emit({ x: g.x, y: g.y, vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 100, life: 0.7, r: 1.5, color: '140,230,255', g: 120, sparkle: true });
  if (gadgets[g.type] >= goal && !wardrobe.owned.includes(g.type)) {
    unlockSecret(g.type, `${info.icon} ${info.skin}、起動！`);
  } else {
    G.kmText = `${info.icon} ${info.name} ${Math.min(gadgets[g.type], goal)}/${goal}`; G.kmT = 1.4;
    updateShopTexts();
  }
}
// 小さな家電の絵（x, y が真ん中）
function drawGadgetIcon(type, x, y) {
  ctx.lineJoin = 'round';
  if (type === 'pc') {
    ctx.fillStyle = '#3a4150'; ctx.fillRect(x - 14, y - 12, 28, 19);
    ctx.fillStyle = '#4fc3ff'; ctx.fillRect(x - 11, y - 9, 22, 13);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 7, y - 5, 3, 3); ctx.fillRect(x + 4, y - 5, 3, 3);
    ctx.fillStyle = '#3a4150'; ctx.fillRect(x - 3, y + 7, 6, 4); ctx.fillRect(x - 10, y + 11, 20, 3);
  } else if (type === 'tv') {
    ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 2, y - 11); ctx.lineTo(x - 8, y - 19); ctx.moveTo(x + 2, y - 11); ctx.lineTo(x + 8, y - 19); ctx.stroke();
    ctx.fillStyle = '#8a5a2e'; ctx.beginPath(); ctx.roundRect(x - 15, y - 11, 30, 22, 4); ctx.fill();
    ctx.fillStyle = '#9fd8c8'; ctx.beginPath(); ctx.roundRect(x - 12, y - 8, 19, 16, 3); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x + 11, y - 4, 1.8, 0, Math.PI * 2); ctx.arc(x + 11, y + 3, 1.8, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.roundRect(x - 16, y - 11, 32, 22, 3); ctx.fill();
    ctx.fillStyle = '#2c3440'; ctx.fillRect(x - 13, y - 8, 19, 16);
    ctx.fillStyle = 'rgba(255,200,90,.7)'; ctx.fillRect(x - 11, y - 6, 15, 12);
    ctx.fillStyle = '#2c3440'; ctx.fillRect(x + 8, y - 8, 6, 4);
    ctx.fillStyle = '#7ef0a0'; ctx.fillRect(x + 9, y - 7, 4, 2);
    ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(x + 11, y + 2, 1.6, 0, Math.PI * 2); ctx.arc(x + 11, y + 7, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}
function drawGadgets(time) {
  for (const g of G.gadgets) {
    if (g.x < -30 || g.x > W + 30) continue;
    if (g.taken) {
      // 取ったら、くるっと回りながら上へ消える
      const a = 1 - g.t / 0.6;
      if (a <= 0) continue;
      ctx.save(); ctx.globalAlpha = a;
      ctx.translate(g.x, g.y - g.t * 80); ctx.scale(1 + g.t, 1 + g.t);
      drawGadgetIcon(g.type, 0, 0);
      ctx.restore();
      continue;
    }
    const bob = Math.sin(time * 4 + g.x * 0.03) * 3;
    // 星と見分けやすいように、水色に光らせる
    const glow = ctx.createRadialGradient(g.x, g.y + bob, 3, g.x, g.y + bob, 30);
    glow.addColorStop(0, 'rgba(120,220,255,0.6)');
    glow.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(g.x - 30, g.y + bob - 30, 60, 60);
    drawGadgetIcon(g.type, g.x, g.y + bob);
  }
}

function addStars(n) {
  if (G.state === 'run' && !G.feat.stars) return;
  n *= G.starMul || 1; // 幸運の四つ葉で 2 倍
  wallet += n;
  G.runStars += n;
  totalStars += n;
  saveShop(); saveTotalStars();
  updateHud(true);
  if (totalStars >= 100) award('stars100');
  if (totalStars >= 1000) award('stars1000');
  if (G.runStars >= 30) award('run30');
}

// ================= 走る人 =================
const STAND_H = 56, SLIDE_H = 26;
const p = { y: GROUND, vy: 0, onGround: true, jumps: 0, holding: false, holdT: 0, slideT: 0, phase: 0, jumpedAt: -1 };

function playerBox() {
  // 泳いでいる時は横長
  if (G.inWater && !p.onGround) return { x: PX - 6, y: p.y - 18, w: 42, h: 14 };
  const sliding = p.slideT > 0;
  const w = sliding ? 44 : 26, h = sliding ? SLIDE_H : STAND_H;
  // 当たり判定は少し小さめ
  return { x: PX + 3, y: p.y - h + 3, w: w - 6, h: h - 5 };
}

// 今の走る人の様子（スキンの描き方に渡す）
const runnerState = (time) => ({
  cx: PX + 13, y: p.y, sliding: p.slideT > 0, air: !p.onGround, phase: p.phase, time, wings: G.maxJumps > 2 && !G.inWater,
});

function drawRunner(night, time) {
  const cx = PX + 13, y = p.y;
  if (G.inWater && !p.onGround) {
    // 泳ぐ：体ごと横に回す（上に泳ぐ時は頭が上を向く）
    const ang = 1.3 - clamp(-p.vy / 700, -0.3, 0.4);
    ctx.save();
    ctx.translate(PX + 12, p.y - 11);
    ctx.rotate(ang);
    drawRunnerSkin(ctx, wardrobe.wear, { ...runnerState(time), cx: 0, y: 24, air: true, swim: true, stroke: p.stroke || 0 });
    ctx.restore();
    return;
  }
  // 影
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  const shadowW = p.onGround ? 16 : clamp(16 - (GROUND - y) / 12, 6, 16);
  ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, shadowW, 3, 0, 0, Math.PI * 2); ctx.fill();
  drawRunnerSkin(ctx, wardrobe.wear, runnerState(time));
}

// ロケット（背中にしょって、火をふく）
function drawRocketPack(time) {
  const x = PX + 13 - 12, y = p.y - 50;
  // 炎
  const len = 26 + Math.sin(time * 40) * 6 + Math.random() * 8;
  const fl = ctx.createLinearGradient(x, 0, x - len, 0);
  fl.addColorStop(0, '#fff3b0'); fl.addColorStop(0.4, '#ffae00'); fl.addColorStop(1, 'rgba(255,60,0,0)');
  ctx.fillStyle = fl;
  ctx.beginPath(); ctx.moveTo(x + 2, y + 22); ctx.lineTo(x - len, y + 28); ctx.lineTo(x + 2, y + 34); ctx.fill();
  // 本体
  ctx.fillStyle = '#d9dde8'; ctx.fillRect(x, y + 4, 9, 28);
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 4.5, y - 4); ctx.lineTo(x + 9, y + 4); ctx.fill();
  ctx.fillRect(x - 2, y + 26, 13, 6);
}

// バリア（体のまわりの光の玉）
// 無敵スター：虹色の光の輪（残り 1 秒で点滅）
function drawStarPower(time) {
  const cx = PX + 13, cy = p.y - (G.inWater && !p.onGround ? 11 : p.slideT > 0 ? 14 : 28);
  if (G.starT < 1 && Math.sin(time * 30) < 0) return;
  const r = 36 + Math.sin(time * 10) * 3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const hue = (time * 360 + i * 60) % 360;
    ctx.strokeStyle = `hsla(${hue},100%,60%,.55)`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r - i * 2.5, i, i + Math.PI * 1.4); ctx.stroke();
  }
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  g.addColorStop(0, `hsla(${(time * 360) % 360},100%,70%,.35)`); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (Math.random() < 0.5) emit({ x: cx - 10 + Math.random() * 20, y: cy - 20 + Math.random() * 40, vx: -80, vy: -20, life: 0.5, r: 1.6, color: '255,240,160', g: 0, sparkle: true });
}
function drawShield(time) {
  const cx = PX + 13, cy = p.y - (G.inWater && !p.onGround ? 11 : p.slideT > 0 ? 14 : 28);
  const r = 40 + Math.sin(time * 6) * 2;
  const blink = G.safeT > 0 ? (Math.sin(time * 40) > 0 ? 1 : 0.3) : 1;
  const g = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r);
  g.addColorStop(0, 'rgba(120,220,255,0)');
  g.addColorStop(1, `rgba(120,220,255,${0.45 * blink})`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(200,245,255,${0.8 * blink})`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
}

// ================= 土ぼこり・スピード線 =================
const dust = [];
function puff(x, y, n, spread = 1) {
  if (quietFeet(wardrobe.wear) && spread <= 1 && G.state === 'run') return; // 忍者とセンチネルは土ぼこりを立てない
  for (let i = 0; i < n; i++) {
    dust.push({ x, y, vx: -40 - Math.random() * 80 * spread, vy: -20 - Math.random() * 50 * spread, life: 0.4 + Math.random() * 0.3, t: 0, r: 2 + Math.random() * 3 });
  }
}
// スキンの走った跡などの、色つきの粒
function emit(d) { dust.push({ t: 0, ...d }); }

// ================= ゲームの状態 =================
const G = {
  state: 'title',  // title / run / dead
  stage: 'normal', // 今のステージ（stages.js の名前）
  home: 'normal',  // 今のホーム画面（normal＝現世 / makai＝魔界）。終わったらここに戻る
  speed: settings.startSpeed,
  dist: 0,
  bonus: 0,
  score: 0,
  best: loadBest(),
  last: null,
  obs: [],
  spawnX: 0,
  scroll: 0,
  time: 0,
  deadT: 0,
  shake: 0,
  flash: 0,
  nextPing: 100,
  titleLock: 0,
  stars: [],       // 画面の中の星
  gadgets: [],     // 画面の中の電子機器（パソコン・テレビ・レンジ）
  nextGadget: settings.gadgetFirst, // 次に電子機器を置く点数
  runStars: 0,     // 今回取った星
  missedStars: 0,  // 今回取りのがした星（画面の左へ流れていった数）
  nightChecked: false, // 夜になった時の判定をもう済ませたか
  rocketT: 0,      // ロケットの残り時間
  boost: 1,        // 今の速さの倍率（ロケット中は大きくなる）
  magnetT: 0,      // 磁石の残り時間
  starT: 0,        // 無敵スターの残り時間
  shield: false,   // バリアを着けているか
  safeT: 0,        // ぶつかっても平気な残り時間（バリアがこわれた直後・ロケットの着地直後）
  slowT: 0,        // スロー時計の残り時間
  slowMul: 1,      // 今の流れる速さの倍率（スロー時計で小さくなる）
  maxJumps: 2,     // 空中で何回まで跳べるか（ジャンプ靴で 3）
  starMul: 1,      // 星の倍率（幸運の四つ葉で 2）
  nextKm: 1000,    // 次に「○ キロ！」を出す点数
  kmT: 0, kmText: '',
  sea: 'land',     // 海の区間の段階：land（陸）/ warn（予告）/ diving（潜る途中）/ sea（海の中）/ out（出る前）/ surfacing（上がる途中）
  inWater: false,  // 今、海の中か
  seaT: 0,         // 海の中の残り時間
  nextSea: settings.seaFirst, // 次に海が来る点数
  seaCount: 0,     // この回で何回目の海か
  seaChests: 0, seaSpawned: 0,
  wipe: 0,         // 大波・泡の演出の進み（0 → 1）
  waterMul: 1,     // 海の中で流れる速さの倍率
  forest: 'land',  // 森の区間の段階：land / warn（予告）/ entering（入る途中）/ forest（森の中）/ out（出る前）/ leaving（出る途中）
  forestT: 0,      // 森の中の残り時間
  forestMix: 0,    // 森の背景の濃さ（0 → 1）
  nextForest: settings.forestFirst, // 次に森が来る点数
  // メダル用に、この回で数えるもの
  lions: 0, slides: 0, planks: 0, seaDone: 0,
  pressedItem: false, // この回でロケット・磁石・スロー時計を押したか（星のキャプテン用）
  // チュートリアルの段階：null（していない）/ tap / practice（ジャンプとスライディングの練習）/ free（自由に走る）
  //   / shop / items / skins / back / best / makai（ここからはホーム画面とお店の案内）
  feat: {},       // この回で出ている物（星・海・森・電子機器）。startRun で決める
  tut: null,
  tutQueue: [],    // 練習でこれから来る障害物の種類
  tutObs: null,    // 今来ている練習の障害物
  tutWait: 0,      // 次の練習の障害物を出すまでの間
  tutDone: { hurdle: 0, board: 0 }, // できた回数
  tutText: '', tutTextT: 0, tutGood: true, // 「オーケー！」「おしい！」の文字
};

function resetRun() {
  G.speed = settings.startSpeed;
  G.dist = 0; G.bonus = 0; G.score = 0;
  G.obs = []; G.stars = []; G.runStars = 0; G.missedStars = 0; G.nightChecked = false;
  // 1 個目の場所も毎回変える（gadgetFirst の半分〜2.5 倍）
  G.gadgets = []; G.lastGadget = null; G.nextGadget = pickGadgetSpot(settings.gadgetFirst * 0.5, settings.gadgetFirst * 2.5);
  G.rocketT = 0; G.boost = 1; G.magnetT = 0; G.shield = false; G.safeT = 0; G.starT = 0;
  G.slowT = 0; G.slowMul = 1; G.maxJumps = 2; G.starMul = 1; G.nextKm = 1000; G.kmT = 0;
  G.sea = 'land'; G.inWater = false; G.seaT = 0; G.nextSea = settings.seaFirst; G.seaCount = 0; G.wipe = 0; G.waterMul = 1;
  G.forest = 'land'; G.forestT = 0; G.forestMix = 0; G.nextForest = settings.forestFirst;
  G.lions = 0; G.slides = 0; G.planks = 0; G.seaDone = 0;
  G.pressedItem = false; // この回でロケット・磁石・スロー時計を押したか
  G.shield2 = false; G.magnetR = 260;
  G.spawnX = W + 300; // 最初の障害物まで少し余裕を持たせる
  G.nextPing = 100;
  Object.assign(p, { y: GROUND, vy: 0, onGround: true, jumps: 0, holding: false, holdT: 0, slideT: 0, jumpedAt: -1 });
  dust.length = 0;
}

function startRun(stageId = G.home) {
  audioStart();
  G.stage = STAGES[stageId] ? stageId : 'normal';
  resetRun();
  G.state = 'run';
  titleEl.classList.add('hidden');
  G.feat = { stars: unlocked('stars'), sea: unlocked('sea'), forest: unlocked('forest'), gadgets: unlocked('items3') };
  if (G.stage === 'tutorial') return; // 遊んだ回数に数えない・アイテムも使わない・ボタンも出さない
  counts.plays++; saveCounts();
  if (counts.plays >= 50) award('play50');
  if (stage().speedMul) G.speed = settings.startSpeed * stage().speedMul;
  if (G.stage === 'factory') { G.kmText = '🤖 ロボットファクトリー、起動！'; G.kmT = 1.6; sfx.factory(); }
  if (G.stage === 'makai') {
    makaiPlays++; saveMakai();
    G.kmText = '👹 魔界へようこそ…'; G.kmT = 1.6;
    sfx.makai();
    if (makaiPlays >= settings.demonPlays) unlockSecret('demon', '😈 悪魔が目覚めた…');
  }
  // バリアを持っていたら、自動で着ける
  let used = 0;
  if (bag.shield > 0) { bag.shield--; G.shield = true; G.shield2 = robotLv('guard') >= 5; used++; } // ガードン Lv5 は 2 回守る
  // ジャンプ靴と幸運の四つ葉も、持っていればその回だけ自動で使う
  if (bag.shoes > 0) { bag.shoes--; G.maxJumps = 3; used++; }
  if (bag.clover > 0) { bag.clover--; G.starMul = 2; used++; }
  saveShop();
  countItemUse(used);
  updateHud();
  hudEl.classList.remove('hidden');
}

// ================= アイテムを使う =================
function useRocket() {
  if (G.state !== 'run' || bag.rocket <= 0 || G.rocketT > 0 || G.sea !== 'land') return; // 海の中と切りかわり中は使えない
  bag.rocket--; saveShop(); countItemUse(); G.pressedItem = true;
  G.rocketT = settings.rocketTime * robotBoost('jet');
  p.slideT = 0; p.onGround = false; p.vy = 0; p.jumps = 2; p.holding = false;
  sfx.rocket();
  award('rocket');
  puff(PX + 13, p.y, 10, 1.5);
  updateHud();
}
function endRocket() {
  G.rocketT = 0;
  // 降りる所の近くの障害物を片付けて、安全に着地させる
  const clearTo = PX + G.speed * 1.2 + 150;
  G.obs = G.obs.filter((o) => o.x > clearTo);
  G.spawnX = Math.max(G.spawnX, clearTo + 40);
  p.vy = 0; p.jumps = 1;
  G.safeT = 0.6;
}
function useMagnet() {
  if (G.state !== 'run' || bag.magnet <= 0 || G.magnetT > 0) return;
  bag.magnet--; saveShop(); countItemUse(); G.pressedItem = true;
  G.magnetT = settings.magnetTime * robotBoost('mag');
  G.magnetR = 260 * robotBoost('mag'); // 吸い寄せる範囲も広がる
  sfx.magnet();
  updateHud();
}
function useSlow() {
  if (G.state !== 'run' || bag.slow <= 0 || G.slowT > 0) return;
  bag.slow--; saveShop(); countItemUse(); G.pressedItem = true;
  G.slowT = settings.slowTime * robotBoost('tick');
  sfx.slow();
  updateHud();
}
function useStar() {
  if (G.state !== 'run' || bag.star <= 0 || G.starT > 0) return;
  bag.star--; saveShop(); countItemUse(); G.pressedItem = true;
  G.starT = settings.starTime * robotBoost('kira');
  sfx.star();
  updateHud();
}
function useBomb() {
  if (G.state !== 'run' || bag.bomb <= 0) return;
  bag.bomb--; saveShop(); countItemUse(); G.pressedItem = true;
  let n = 0;
  for (const o of G.obs) {
    if (o.kind === 'chest' || o.x > W || o.x + o.w < 0) continue;
    smash(o, false); n++;
  }
  G.shake = 0.5; G.flash = 0.4;
  sfx.bomb();
  puff(W * 0.6, GROUND - 60, 30, 3);
  G.kmText = n ? `💣 ドカーン！ ${n} 個ふき飛ばした` : '💣 ドカーン！'; G.kmT = 1.2;
  updateHud();
}
// 障害物をこわして、けむりを出す（無敵スター・ばくだん）
function smash(o, sound = true) {
  o.broken = true;
  const cx = o.x + Math.min(o.w, 60) / 2, cy = o.kind === 'drone' ? droneY(o) : GROUND - 20;
  puff(cx, cy, 10, 2);
  for (let i = 0; i < 8; i++) emit({ x: cx, y: cy, vx: 60 + Math.random() * 160, vy: -120 - Math.random() * 160, life: 0.8, r: 2, color: '255,220,120', g: 400, sparkle: true });
  if (sound) sfx.smash();
}

// ぶつかった時：バリアがあれば助かる
function hit(o) {
  if (G.tut === 'practice') { tutMiss(o); return; } // 練習中は倒れずにやり直し
  if (G.starT > 0) { if (o) smash(o); return; } // 無敵スター：こわして走りぬける
  if (G.shield) {
    if (G.shield2) G.shield2 = false; // ガードン Lv5：1 回目はバリアが残る
    else G.shield = false;
    G.safeT = 1.0 * robotBoost('guard'); G.shake = 0.2;
    if (o) o.broken = true;
    sfx.shieldBreak();
    puff(PX + 30, p.y - 20, 14, 1.5);
    award('shield');
    return;
  }
  die();
}

function die() {
  if (G.state !== 'run') return;
  G.state = 'dead';
  G.deadT = 0;
  if (G.score < 100) award('oops');
  G.shake = 0.45;
  sfx.crash();
  puff(PX + 13, p.y - 20, 18, 2);
}

function backToTitle() {
  G.state = 'title';
  hudEl.classList.add('hidden');
  G.last = G.score;
  G.lastStage = G.stage;
  if (G.stage === 'tutorial') {
    // チュートリアルの走りは記録しない
  } else if (G.stage === 'factory') {
    // 工場のハイスコアも別。ランキングには入れない
    if (G.score > bestFactory) { bestFactory = G.score; saveBestFactory(); }
  } else if (G.stage === 'makai') {
    // 魔界のハイスコアは別。ランキングには入れない
    if (G.score > bestMakai) { bestMakai = G.score; saveMakai(); }
  } else if (G.score > G.best) { G.best = G.score; saveBest(G.best); }
  G.titleLock = 0.6; // 死んだ直後のタップで、すぐ始まらないように
  G.lastRankId = null;
  const ranked = stage().ranking;
  G.stage = G.home; // タイトルに戻ったら、元のホーム画面（魔界から始めたら魔界）
  showTitle();
  const place = ranked ? rankPlace(G.score) : 0;
  if (place) openRankIn(place, G.score);
  if (G.tut === 'free') setTutStep(unlocked('shop') ? 'shop' : 'best'); // 次はお店の案内（お店がまだなら締めへ）
}

// ================= 操作 =================
function jump() {
  if (G.state !== 'run' || G.rocketT > 0) return;
  if (G.tut === 'tap') { G.tut = 'practice'; G.tutWait = 0.5; } // 「画面をタップしよう！」ができた
  if (G.inWater) { swimStroke(); return; }
  if (p.onGround) {
    p.vy = -settings.jumpPower;
    p.onGround = false; p.jumps = 1; p.holding = true; p.holdT = 0;
    p.slideT = 0; p.jumpedAt = G.time;
    countJump();
    jumpSound(false);
    puff(PX + 13, GROUND, 5);
  } else if (p.jumps < G.maxJumps) {
    p.vy = -settings.doubleJumpPower;
    p.jumps++; p.holding = true; p.holdT = 0;
    countJump();
    jumpSound(true);
    puff(PX + 13, p.y, 6);
  }
}
function countJump() {
  if (G.stage === 'tutorial') return;
  counts.jumps++; saveCounts();
  if (counts.jumps >= 1000) award('jump1000');
}
function release() { p.holding = false; }
function slide() {
  if (G.state !== 'run' || G.rocketT > 0 || G.tut === 'tap') return;
  if (G.inWater) { if (!p.onGround) { p.vy = Math.max(p.vy, 420); p.stroke = 0; } return; } // 海の中ではすっと潜る
  // ジャンプした直後（0.2 秒以内）に下へスワイプしたら、ジャンプを取り消してスライディング
  if (!p.onGround && G.time - p.jumpedAt < 0.2 && p.jumps === 1 && GROUND - p.y < 40) {
    p.y = GROUND; p.vy = 0; p.onGround = true; p.jumps = 0;
  }
  if (p.onGround) {
    if (p.slideT <= 0) { sfx.slide(); G.slides++; if (G.slides >= 30) award('slide30'); }
    p.slideT = 0.6;
    puff(PX + 20, GROUND, 6);
  } else {
    p.vy = Math.max(p.vy, 900); // 空中なら急降下
  }
}

let touchStart = null;
window.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  if (G.state === 'title') { if (G.titleLock <= 0 && !panelOpen()) startRun(); return; }
  touchStart = { id: t.identifier, x: t.clientX, y: t.clientY, swiped: false };
  jump();
}, { passive: false });
window.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (!touchStart) return;
  for (const t of e.changedTouches) {
    if (t.identifier !== touchStart.id || touchStart.swiped) continue;
    if (t.clientY - touchStart.y > 30) { touchStart.swiped = true; release(); slide(); }
  }
}, { passive: false });
const endTouch = (e) => {
  for (const t of e.changedTouches) if (touchStart && t.identifier === touchStart.id) touchStart = null;
  if (!touchStart) release();
};
window.addEventListener('touchend', endTouch);
window.addEventListener('touchcancel', endTouch);
document.addEventListener('gesturestart', (e) => e.preventDefault());

// パソコン用
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (G.state === 'title' && ['Space', 'Enter', 'ArrowUp'].includes(e.code)) { if (G.titleLock <= 0 && !panelOpen()) startRun(); return; }
  if (e.code === 'Space' || e.code === 'ArrowUp') jump();
  if (e.code === 'ArrowDown') slide();
  if (G.stage === 'tutorial') return; // チュートリアルの走りでは、持っているアイテムを使わない
  if (e.code === 'KeyR') useRocket();
  if (e.code === 'KeyM') useMagnet();
  if (e.code === 'KeyS') useSlow();
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'ArrowUp') release(); });
window.addEventListener('mousedown', (e) => {
  if (G.state === 'title') { if (G.titleLock <= 0 && !panelOpen()) startRun(); return; }
  if (e.button === 0) jump(); // マウスのクリックでもジャンプ（スマホのタップは touchstart の方で動く）
});
window.addEventListener('mouseup', release);

// お店のボタンやアイテムのボタンを押した時は、ジャンプやスタートにしない
function guard(el) {
  el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  el.addEventListener('mousedown', (e) => e.stopPropagation());
}
function itemButton(el, use) {
  const fire = (e) => { e.stopPropagation(); e.preventDefault(); use(); };
  el.addEventListener('touchstart', fire, { passive: false });
  el.addEventListener('mousedown', fire);
}

// ================= 1 コマ分の処理 =================
function step(dt) {
  G.time += dt;
  if (G.titleLock > 0) G.titleLock -= dt;
  if (G.shake > 0) G.shake -= dt;
  if (G.flash > 0) G.flash -= dt;

  for (const d of dust) { d.t += dt; d.x += (d.vx - (G.state === 'run' ? G.speed * 0.3 : 0)) * dt; d.y += d.vy * dt; d.vy += (d.g ?? 200) * dt; }
  stepFx(dt);
  for (let i = dust.length - 1; i >= 0; i--) if (dust[i].t > dust[i].life) dust.splice(i, 1);

  if (G.state === 'dead') {
    G.deadT += dt;
    p.vy += settings.gravity * dt; p.y = Math.min(p.y + p.vy * dt, H + 80);
    if (G.deadT > 1.0) backToTitle();
    return;
  }
  if (G.state !== 'run') { G.scroll += 60 * dt; return; } // タイトル画面では背景だけゆっくり流す
  if (G.tutTextT > 0) G.tutTextT -= dt;
  if (G.tut === 'tap') return; // 「画面をタップしよう！」の間は止まって待つ

  // 速くなる（チュートリアルの練習中は最初の速さのまま）
  if (G.tut !== 'practice') G.speed = Math.min(settings.maxSpeed, G.speed + settings.speedUp * dt);
  const boostTo = G.rocketT > 0 ? settings.rocketBoost : 1;
  G.boost += (boostTo - G.boost) * Math.min(1, dt * 4);
  // スロー時計：流れる速さが半分になる（なめらかに変わる）
  const slowTo = G.slowT > 0 ? 0.5 : 1;
  G.slowMul += (slowTo - G.slowMul) * Math.min(1, dt * 5);
  if (G.slowT > 0) { G.slowT -= dt; if (G.slowT <= 0) updateHud(); }
  // 海の中は水の抵抗で、森の中は木の根や岩で、少し遅くなる
  const inForest = G.forest === 'entering' || G.forest === 'forest' || G.forest === 'out';
  const areaTo = G.inWater ? settings.seaSpeed : inForest ? settings.forestSpeed : 1;
  G.waterMul += (areaTo - G.waterMul) * Math.min(1, dt * 3);
  const flow = G.boost * G.slowMul * G.waterMul;
  const dx = G.speed * flow * dt;
  G.dist += dx;
  G.scroll += dx;
  G.score = Math.floor(G.dist / 10) + G.bonus;
  if (G.score >= G.nextPing) { sfx.ping(); G.flash = 0.6; G.nextPing += 100; }
  if (G.score >= G.nextKm) {
    // 1000 点ごとに「○ キロ！」
    const km = Math.floor(G.score / 1000);
    G.kmText = `${km} キロ！`; G.kmT = 1.4; G.nextKm = (km + 1) * 1000;
    sfx.km();
  }
  if (G.kmT > 0) G.kmT -= dt;
  for (const m of MEDALS) if (m.score && G.score >= m.score) award(m.id);
  if (G.speed >= settings.maxSpeed) {
    award('night');
    // 夜になるまでに、星をひとつも取りのがさなかった
    if (!G.nightChecked) {
      G.nightChecked = true;
      if (G.missedStars === 0 && G.runStars > 0) unlockSecret('athlete', '🧗 アスレチックマン、登場！');
    }
  }
  if (G.stage === 'factory' && !apart.open && G.score >= settings.apartScore) {
    apart.open = true; saveApart();
    G.kmText = '🏢 ロボットアパートが開いた！'; G.kmT = 2.6;
    sfx.hero(); confetti(innerWidth / 2, innerHeight / 3, 80);
  }
  if (G.score >= settings.captainScore && !G.pressedItem) unlockSecret('captain', '⭐ 星のキャプテン、参上！');
  if (G.safeT > 0) G.safeT -= dt;
  if (G.magnetT > 0) { G.magnetT -= dt; if (G.magnetT <= 0) updateHud(); }
  if (G.starT > 0) { G.starT -= dt; if (G.starT <= 0) { G.safeT = Math.max(G.safeT, 0.5); updateHud(); } } // 切れた直後は少しだけ守る

  // 障害物と星を流す・作る
  for (const o of G.obs) {
    o.x -= dx;
    if (o.kind === 'log') {
      // 丸太は自分でも転がってくる
      o.x -= o.roll * G.slowMul * dt;
      o.ang -= ((G.speed * flow + o.roll * G.slowMul) / 16) * dt;
      if (!o.heard && o.x < W) { o.heard = true; if (o.factory) sfx.whir(); else sfx.roll(); }
    } else if (o.kind === 'lion') {
      // ライオンも自分で走ってくる。来る前に「ガオー！」
      o.x -= o.roll * G.slowMul * dt;
      if (!o.heard && o.x < W + 250) { o.heard = true; sfx.roar(); }
      if (!o.passed && o.x + o.w < PX - 10 && G.state === 'run') { o.passed = true; G.lions++; if (G.lions >= 10) award('lion10'); }
    } else if (o.kind === 'drone') {
      if (!o.heard && o.x < W) { o.heard = true; sfx.buzz(); }
    } else if (o.kind === 'hammer') {
      // 一番下を通る時に「ブン」
      const a = 0.95 * Math.sin(G.time * 2.2 + o.ph);
      if (o.lastA !== undefined && Math.sign(a) !== Math.sign(o.lastA) && o.x < W && o.x + o.w > 0) sfx.swoosh();
      o.lastA = a;
    } else if (o.kind === 'tramp' && o.squash > 0) {
      o.squash = Math.max(0, o.squash - dt * 4);
    } else if (o.kind === 'shark') {
      // サメも自分で泳いでくる。画面に入る前に「❗」と音
      o.x -= o.roll * G.slowMul * dt;
      if (!o.warned && o.x < W + 420) { o.warned = true; sfx.shark(); }
    } else if (o.kind === 'puffer') {
      // 近づくと「プクーッ」
      if (!o.puffed && o.x - PX < 230) { o.puffed = true; sfx.puffUp(); }
      o.r += ((o.puffed ? 19 : 10) - o.r) * Math.min(1, dt * 6);
    }
  }
  for (const s of G.stars) { s.x -= dx; if (s.taken) s.t += dt; }
  for (const g of G.gadgets) { g.x -= dx; if (g.taken) g.t += dt; }
  G.gadgets = G.gadgets.filter((g) => g.x > -40 && !(g.taken && g.t > 0.6));
  G.spawnX -= dx;
  G.obs = G.obs.filter((o) => o.x + o.w > -60 && !o.broken);
  for (const s of G.stars) if (!s.taken && s.x <= -30) G.missedStars++; // 取りのがした星（アスレチックマンの条件）
  G.stars = G.stars.filter((s) => s.x > -30 && !(s.taken && s.t > 0.35));
  stepSea(dt);
  stepForest(dt);
  if (G.state !== 'run') return;
  // 予告や切りかわりの間は、新しい障害物を出さない
  if ((G.sea !== 'land' && G.sea !== 'sea') || (G.forest !== 'land' && G.forest !== 'forest')) G.spawnX = Math.max(G.spawnX, W + 80);
  if (G.tut === 'practice') stepTutPractice(dt);
  else while (G.spawnX < W + 80) {
    if (G.inWater) {
      const o = makeSeaObstacle(G.spawnX, G.speed, G.score);
      G.obs.push(o);
      const gap = nextSeaGap(G.speed, o);
      if (o.kind !== 'shark' && Math.random() < settings.starChance + 0.2) placeSeaStars(G.spawnX + o.w, gap);
      G.spawnX += o.w + gap;
      continue;
    }
    if (G.forest === 'forest') {
      const o = makeForestObstacle(G.spawnX, G.speed);
      G.obs.push(o);
      const gap = nextGap(G.speed, o);
      if (o.kind !== 'lion' && !placeGadget(G.spawnX + o.w, gap) && Math.random() < settings.starChance) placeStars(G.spawnX + o.w, gap);
      G.spawnX += o.w + gap;
      continue;
    }
    const o = G.stage === 'makai' ? makeMakaiObstacle(G.spawnX, G.speed, G.score)
      : G.stage === 'factory' ? makeFactoryObstacle(G.spawnX, G.speed, G.score) : makeObstacle(G.spawnX, G.speed, G.score);
    G.obs.push(o);
    const gap = nextGap(G.speed, o);
    if (o.kind === 'tramp') placeHighStars(G.spawnX + o.w / 2);
    else if (o.kind !== 'plank' && o.kind !== 'hammer' && !placeGadget(G.spawnX + o.w, gap) && Math.random() < settings.starChance) placeStars(G.spawnX + o.w, gap);
    G.spawnX += o.w + gap;
  }

  // ---- 走る人 ----
  if (p.slideT > 0) p.slideT -= dt;
  p.phase += dt * (8 + (G.speed * G.slowMul) / 45);
  skinTrail(wardrobe.wear, runnerState(G.time), dt, G.speed * flow, emit);
  const body = () => (G.inWater && !p.onGround ? { x: PX + 16, y: p.y - 11 } : { x: PX + 13, y: p.y - (p.slideT > 0 ? 13 : 28) });

  // 星を取る（磁石が効いていたら吸い寄せる）
  {
    const c = body();
    for (const s of G.stars) {
      if (s.taken) continue;
      const dxs = c.x - s.x, dys = c.y - s.y, d = Math.hypot(dxs, dys);
      if (G.magnetT > 0 && d < G.magnetR && s.x > c.x - 20) {
        const pull = Math.min(d, 700 * dt);
        s.x += (dxs / d) * pull; s.y += (dys / d) * pull;
      }
      const reachY = p.slideT > 0 ? 18 : 32;
      if (Math.abs(s.x - c.x) < 22 && Math.abs(s.y - c.y) < reachY) {
        s.taken = true; s.t = 0;
        addStars(Math.random() * 100 < robotLv('lucky') * settings.luckyChance ? 2 : 1); sfx.coin(); // 🍀 ラッキーがいると、たまに 2 個
      }
    }
    // 電子機器（磁石では吸い寄せない。絵が大きいぶん、少し広めに取れる）
    for (const g of G.gadgets) {
      if (!g.taken && Math.abs(g.x - c.x) < 26 && Math.abs(g.y - c.y) < (p.slideT > 0 ? 22 : 36)) takeGadget(g);
    }
  }

  // ロケットで飛んでいる間は、空の高い所をまっすぐ進む（ぶつからない）
  if (G.rocketT > 0) {
    G.rocketT -= dt;
    const target = GROUND - 150;
    p.y += (target - p.y) * Math.min(1, dt * 6);
    p.vy = 0;
    if (Math.random() < dt * 30) puff(PX, p.y - 26, 1, 1.5);
    if (G.rocketT <= 0) { endRocket(); updateHud(); }
    return;
  }
  if (G.inWater) { stepSwimHits(dt); return; }
  const prevY = p.y;
  let g = settings.gravity;
  if (p.holding && p.vy < 0 && p.holdT < 0.25) { g *= 0.4; p.holdT += dt; } // 長押しで高く
  p.vy += g * dt;
  p.y += p.vy * dt;

  // 足元の支え：地面（穴でなければ）・足場・ハードルや壁の上
  const fx1 = PX + 6, fx2 = PX + 20;
  let support = null;
  const overPit = G.obs.some((o) => o.kind === 'pit' && o.x <= fx1 && o.x + o.w >= fx2);
  if (!overPit) support = GROUND;
  for (const o of G.obs) {
    let top = null;
    if (o.kind === 'plank') top = o.y;
    else if (o.kind === 'hurdle' || o.kind === 'wall' || o.kind === 'root' || o.kind === 'boulder') top = obstacleRects(o).top;
    if (top === null) continue;
    if (o.x <= fx2 && o.x + o.w >= fx1 && prevY <= top + 2 && (support === null || top < support)) support = top;
  }
  const wasGround = p.onGround;
  if (support !== null && p.vy >= 0 && prevY <= support + 2 && p.y >= support) {
    p.y = support; p.vy = 0; p.onGround = true; p.jumps = 0;
    if (!wasGround) { sfx.land(); puff(PX + 13, support, 4); }
    // ボーナスの足場
    for (const o of G.obs) if (o.kind === 'plank' && o.bonus && support === o.y && o.x <= fx2 && o.x + o.w >= fx1) {
      o.bonus = false; G.bonus += settings.platformBonus; sfx.bonus(); G.flash = 0.4;
      G.planks++; if (G.planks >= 10) award('plank10');
      addStars(settings.platformStars);
    }
  } else if (support === null || p.y < support - 1) {
    if (p.onGround && p.vy >= 0) { p.onGround = false; p.jumps = 1; } // 足場から落ちた
  }

  // トランポリン：足が乗ったら大ジャンプ
  if (p.vy >= 0 && p.y >= GROUND - 18 && p.y <= GROUND + 4) {
    for (const o of G.obs) {
      if (o.kind !== 'tramp' || o.x > fx2 || o.x + o.w < fx1) continue;
      p.vy = -settings.jumpPower * 1.6; p.onGround = false; p.jumps = 1; p.holding = false; p.slideT = 0;
      o.squash = 1;
      sfx.boing();
      puff(PX + 13, GROUND - 12, 8, 1.2);
      award('tramp');
      break;
    }
  }

  // 走っている時の土ぼこり
  if (p.onGround && Math.random() < dt * 12) puff(PX + 6, p.y, 1, 0.5);

  // ぶつかったか
  const b = playerBox();
  for (const o of G.obs) {
    if (o.kind === 'hammer') {
      if ((G.safeT <= 0 || G.starT > 0) && hitHammer(o, b)) { hit(o); if (G.state !== 'run') return; }
      continue;
    }
    const r = obstacleRects(o);
    if (!r) continue;
    const onTop = r.top !== null && p.onGround && Math.abs(p.y - r.top) < 1;
    if (onTop) continue;
    if (b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y) {
      if (G.starT > 0) { smash(o); continue; }
      if (G.safeT > 0) continue;
      hit(o);
      if (G.state !== 'run') return;
    }
  }
  // 穴に落ちた：バリアがあれば（こわれた直後も）跳ね上がって助かる
  if (p.y > GROUND + 40 && (G.shield || G.safeT > 0 || G.starT > 0)) {
    if (G.shield && G.starT <= 0) hit(null);
    p.vy = -settings.jumpPower * 1.25; p.jumps = 1; p.onGround = false;
    sfx.jump2();
  }
  if (p.y > H + 30) die();
}

// ================= 描く =================
function draw() {
  const night = clamp((G.speed - settings.startSpeed) / (settings.maxSpeed - settings.startSpeed), 0, 1);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, dpr * scale * offsetY);
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * 14 * G.shake, (Math.random() - 0.5) * 14 * G.shake);

  if (G.inWater) {
    drawSea(G.scroll, night, G.time);
    for (const o of G.obs) if (o.x < W + 40) drawSeaObstacle(o, night);
  } else {
    if (G.stage === 'makai') drawMakaiBackground(G.scroll, night, G.time);
    else if (G.stage === 'factory') drawFactoryBackground(G.scroll, night, G.time);
    else drawBackground(G.scroll, night, G.time);
    if (G.forestMix > 0) drawForest(G.scroll, night, G.time, G.forestMix);
    const pits = G.obs.filter((o) => o.kind === 'pit');
    drawGround(G.scroll, night, pits);
    if (G.forestMix > 0) drawForestFloor(G.scroll, night, G.forestMix, pits);
    for (const o of G.obs) if (o.kind !== 'pit' && o.x < W + 40) drawObstacle(o, night);
  }
  drawStars(G.time);
  drawGadgets(G.time);
  if (G.state !== 'title') {
    if (G.rocketT > 0) drawRocketPack(G.time);
    drawRunner(night, G.time);
    if (G.starT > 0 && G.state === 'run') drawStarPower(G.time);
    else if (G.shield || (G.safeT > 0 && G.state === 'run' && G.rocketT <= 0)) drawShield(G.time);
  }

  for (const d of dust) {
    const a = 1 - d.t / d.life;
    if (d.sparkle) {
      ctx.fillStyle = `rgba(${d.color},${a})`;
      star(d.x, d.y, d.r * 2.2 * (0.6 + 0.4 * Math.sin(d.t * 30)));
      continue;
    }
    const col = d.color || (night > 0.5 ? '180,180,210' : '230,200,160');
    ctx.fillStyle = `rgba(${col},${(d.color ? 0.8 : 0.6) * a})`;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (1 + d.t * (d.grow ?? 2)), 0, Math.PI * 2); ctx.fill();
  }

  // サメが来る前の「❗」
  if (G.inWater && G.state === 'run') {
    for (const o of G.obs) {
      if (o.kind !== 'shark' || o.x < W - 30 || o.x > W + 420) continue;
      const blink = Math.sin(G.time * 16) > 0 ? 1 : 0.4;
      ctx.fillStyle = `rgba(255,60,60,${0.85 * blink})`;
      ctx.beginPath(); ctx.arc(W - 26, o.y, 15, 0, Math.PI * 2); ctx.fill();
      ctx.font = '900 20px "Hiragino Sans", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; ctx.fillText('!', W - 26, o.y + 1);
      ctx.textAlign = 'left';
    }
  }
  // ライオンが来る前の「❗」
  if (!G.inWater && G.state === 'run') {
    for (const o of G.obs) {
      if (o.kind !== 'lion' || o.x < W - 30 || o.x > W + 250) continue;
      const blink = Math.sin(G.time * 16) > 0 ? 1 : 0.4;
      ctx.fillStyle = `rgba(255,60,60,${0.85 * blink})`;
      ctx.beginPath(); ctx.arc(W - 26, GROUND - 40, 15, 0, Math.PI * 2); ctx.fill();
      ctx.font = '900 20px "Hiragino Sans", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; ctx.fillText('!', W - 26, GROUND - 39);
      ctx.textAlign = 'left';
    }
  }
  drawWipe();

  // スロー時計の間は、画面が少し青くなる
  if (G.slowMul < 0.98) {
    const k = (1 - G.slowMul) * 2; // 0〜1
    ctx.fillStyle = `rgba(80,150,255,${0.16 * k})`;
    ctx.fillRect(0, -offsetY, W, viewH);
    // 端に時計の針の模様
    ctx.strokeStyle = `rgba(200,230,255,${0.35 * k})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W / 2, 170, 150, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (G.slowT / settings.slowTime)); ctx.stroke();
  }

  // スピード線（速くなると出る）
  const lines = Math.max(night - 0.25, (G.boost - 1) * 0.6);
  if (G.state === 'run' && lines > 0 && !G.inWater) {
    ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.6, lines * 0.35)})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const y = 40 + ((i * 97 + Math.floor(G.time * 30) * 31) % 230);
      const x = ((i * 211 - G.time * G.speed * 1.5) % (W + 200) + W + 200) % (W + 200) - 100;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40 + night * 60, y); ctx.stroke();
    }
  }

  // スコア
  if (G.state !== 'title') {
    const big = 1 + Math.max(0, G.flash) * 0.6;
    ctx.save();
    ctx.translate(16, 18 - offsetY + Math.min(offsetY, 30));
    ctx.scale(big, big);
    ctx.font = '900 26px "Hiragino Sans", sans-serif';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.45)';
    ctx.strokeText(String(G.score), 0, 0);
    ctx.fillStyle = G.flash > 0 ? '#ffe066' : '#fff';
    ctx.fillText(String(G.score), 0, 0);
    ctx.restore();
    ctx.font = '700 12px "Hiragino Sans", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.textBaseline = 'top';
    const best = G.stage === 'makai' ? bestMakai : G.stage === 'factory' ? bestFactory : G.best;
    ctx.fillText(`${G.stage === 'makai' ? '魔界の' : G.stage === 'factory' ? '工場の' : ''}ハイスコア ${Math.max(best, G.score)}`, 18, 50 - offsetY + Math.min(offsetY, 30));
  }

  // 「○ キロ！」
  if (G.kmT > 0 && G.state === 'run') {
    const t = 1.4 - G.kmT;
    ctx.save();
    ctx.globalAlpha = Math.min(1, G.kmT * 2);
    ctx.translate(W / 2, 96 - t * 14);
    const s = t < 0.15 ? 0.6 + t * 2.7 : 1;
    ctx.scale(s, s);
    ctx.font = '900 30px "Hiragino Sans", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(30,20,60,.6)';
    ctx.strokeText(G.kmText, 0, 0);
    ctx.fillStyle = '#7ef0ff'; ctx.fillText(G.kmText, 0, 0);
    ctx.restore();
  }

  if (G.tut && G.state === 'run') drawTutorial();

  // 死んだ時の文字
  if (G.state === 'dead') {
    ctx.save();
    ctx.translate(W / 2, 140);
    const s = 1 + Math.max(0, 0.3 - G.deadT) * 2;
    ctx.scale(s, s);
    ctx.font = '900 54px "Hiragino Sans", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = '#7a1020';
    ctx.strokeText(settings.deadText, 0, 0);
    ctx.fillStyle = '#ffe066';
    ctx.fillText(settings.deadText, 0, 0);
    ctx.restore();
  }
}

// ================= タイトル画面 =================
const titleEl = document.getElementById('title');
document.getElementById('titleText').textContent = settings.title;
document.getElementById('subText').textContent = settings.subtitle;

// ================= だんだん出てくる物 =================
// 最初は走るだけ。遊んだ回数・現世のハイスコア・メダルで、ボタンやステージの物が少しずつ出てくる
const UNLOCKS = [
  { id: 'ranking', icon: '🏆', name: 'ランキング', plays: 1 },
  { id: 'stars', icon: '⭐', name: '星', plays: 1 },
  { id: 'shop', icon: '🛒', name: 'お店', plays: settings.unlockShop },
  { id: 'medals', icon: '🏅', name: 'メダル', best: settings.unlockMedals },
  { id: 'sea', icon: '🌊', name: '海', best: settings.unlockSea },
  { id: 'items2', icon: '⏱️', name: 'スロー時計とジャンプ靴', best: settings.unlockItems2 },
  { id: 'skins', icon: '👕', name: '着替え', best: settings.unlockSkins },
  { id: 'forest', icon: '🌲', name: '森', best: settings.unlockForest },
  { id: 'items3', icon: '🍀', name: '四つ葉・無敵スター・電子機器', best: settings.unlockItems3 },
  { id: 'makai', icon: '👹', name: '魔界・ばくだん・ふしぎな箱', best: settings.unlockMakai },
  { id: 'factory', icon: '🤖', name: 'ロボット工場', medals: settings.factoryMedals, after: 'makai' },
  { id: 'apart', icon: '🏢', name: 'ロボットアパート', apart: true, after: 'factory' },
];
// アイテムがどの段階で出てくるか
const ITEM_UNLOCK = { rocket: 'shop', shield: 'shop', magnet: 'shop', slow: 'items2', shoes: 'items2', clover: 'items3', star: 'items3', bomb: 'makai', box: 'makai' };
function unlocked(id) {
  const u = UNLOCKS.find((x) => x.id === id);
  if (!u) return true;
  if (u.plays && counts.plays < u.plays) return false;
  if (u.best && G.best < u.best) return false;
  if (u.medals && MEDALS.filter((m) => medals[m.id]).length < u.medals) return false;
  if (u.apart && !apart.open) return false;
  return true;
}
const seenUnlocks = new Set(loadJSON('run.seen', []));
const freshBtns = new Set(); // 「NEW」の印を付けているボタン（押すと消える）
const UNLOCK_BTN = { ranking: 'rankBtn', shop: 'shopBtn', medals: 'medalBtn', makai: 'makaiBtn', factory: 'factoryBtn', apart: 'apartBtn' };
// ホームに戻った時：新しく出た物を帯で知らせて、次の目標を出す
function checkUnlocks() {
  const fresh = UNLOCKS.filter((u) => unlocked(u.id) && !seenUnlocks.has(u.id));
  if (fresh.length) {
    if (fresh.length >= 3) {
      // 今までの記録で一度にたくさん出た時は、帯は 1 回にまとめる
      toastQueue.push({ icon: '🔓', tier: 'gold', small: '🔓 NEW！', name: `${fresh.length} 個出てきた！` });
    } else {
      for (const u of fresh) toastQueue.push({ icon: u.icon, tier: 'gold', small: '🔓 NEW！', name: `${u.name}が出てきた！` });
    }
    if (!toastBusy) nextToast();
    for (const u of fresh) { seenUnlocks.add(u.id); if (UNLOCK_BTN[u.id]) freshBtns.add(UNLOCK_BTN[u.id]); }
    saveJSON('run.seen', [...seenUnlocks]);
  }
  // 次の目標（まだ出ていない一番前のもの。工場とアパートは、前の段階が出てから）
  const next = UNLOCKS.find((u) => !unlocked(u.id) && (!u.after || unlocked(u.after)));
  const goal = document.getElementById('nextGoal');
  if (!next) { goal.textContent = ''; return; }
  const what = `${next.icon} ${next.name}`;
  goal.textContent = next.plays ? `🔓 あと ${next.plays - counts.plays} 回遊ぶと ${what} が出るよ`
    : next.best ? `🔓 ハイスコア ${next.best} で ${what} が出るよ`
    : next.medals ? `🔓 メダルを ${next.medals} 個集めると ${what} が出るよ`
    : `🔓 工場で ${settings.apartScore} 点を取ると ${what} が出るよ`;
}
// ホームのボタンを、今いるホームと出ている物に合わせて出し入れする
function updateHomeButtons() {
  const normal = G.home === 'normal', makai = G.home === 'makai';
  const show = (id, on) => {
    const b = document.getElementById(id);
    b.classList.toggle('hidden', !on);
    b.classList.toggle('fresh', on && freshBtns.has(id));
  };
  show('rankBtn', normal && unlocked('ranking'));
  show('shopBtn', unlocked('shop'));
  show('medalBtn', unlocked('medals'));
  show('makaiBtn', normal && unlocked('makai'));
  show('factoryBtn', normal && unlocked('makai')); // 魔界が出たら、🔒 付きで見せる
  show('apartBtn', !makai && (unlocked('factory') || apart.open));
  show('homeBtn', !normal);
  document.getElementById('howText').classList.toggle('hidden', counts.plays >= settings.unlockShop);
  document.getElementById('tabSkins').parentElement.classList.toggle('hidden', !unlocked('skins'));
}
// ボタンを押したら NEW の印を消す
for (const id of Object.values(UNLOCK_BTN)) document.getElementById(id).addEventListener('click', () => { freshBtns.delete(id); document.getElementById(id).classList.remove('fresh'); });

// ================= ホーム画面（現世 / 魔界） =================
const makaiBtn = document.getElementById('makaiBtn');
const homeBtn = document.getElementById('homeBtn');
function demonLeft() { return Math.max(0, settings.demonPlays - makaiPlays); }
const factoryBtn = document.getElementById('factoryBtn');
const apartBtn = document.getElementById('apartBtn');
const medalCount = () => MEDALS.filter((m) => medals[m.id]).length;
const factoryOpen = () => medalCount() >= settings.factoryMedals;
function updateHomeTexts() {
  const fo = factoryOpen();
  factoryBtn.classList.toggle('locked', !fo);
  document.getElementById('factoryInfo').textContent = fo ? '' : `（🔒 メダル ${settings.factoryMedals} 個で・今 ${medalCount()} 個）`;
  apartBtn.classList.toggle('locked', !apart.open);
  document.getElementById('apartInfo').textContent = apart.open ? `（${apart.rooms.length}/${APART_ROOMS}）` : `（🔒 工場で ${settings.apartScore} 点）`;
  const owned = wardrobe.owned.includes('demon');
  document.getElementById('makaiInfo').textContent = owned ? '😈' : `（悪魔まで あと ${demonLeft()} 回）`;
  if (G.home === 'makai') {
    document.getElementById('subText').textContent = owned
      ? `悪魔たちの障害物をこえて、生きて帰れるか…（魔界で遊んだ回数 ${makaiPlays}）`
      : `悪魔たちの障害物をこえて、生きて帰れるか…（悪魔まで あと ${demonLeft()} 回）`;
  }
}
function setHome(home) {
  G.home = home; G.stage = home; G.last = null;
  // 前のランの障害物・星・家電が、別のホーム画面の後ろに残って描かれないように片付ける
  G.obs = []; G.stars = []; G.gadgets = [];
  const makai = home === 'makai', factory = home === 'factory', normal = !makai && !factory;
  titleEl.classList.toggle('makai', makai);
  titleEl.classList.toggle('factory', factory);
  document.getElementById('titleText').textContent = makai ? '魔界アスレチック' : factory ? 'ロボットファクトリー' : settings.title;
  document.getElementById('subText').textContent = factory ? '未来のロボット工場。向かってくるロボットや材料をよけて走りぬけろ！' : settings.subtitle; // 魔界の時は updateHomeTexts で書きかえる
  rankBtn.classList.toggle('hidden', !normal);   // ランキングは現世だけ
  makaiBtn.classList.toggle('hidden', !normal);
  factoryBtn.classList.toggle('hidden', !normal);
  apartBtn.classList.toggle('hidden', makai);    // アパートは現世と工場のホームにある
  homeBtn.classList.toggle('hidden', normal);
  G.titleLock = 0.3;
  showTitle();
}
guard(makaiBtn); guard(homeBtn); guard(factoryBtn); guard(apartBtn);
// まだ行けない時は、ボタンがぶるっとふるえる
function nopeShake(btn) { sfx.nope(); btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); }
factoryBtn.addEventListener('click', () => {
  audioStart();
  if (!factoryOpen()) { nopeShake(factoryBtn); return; }
  sfx.factory(); setHome('factory');
});
apartBtn.addEventListener('click', () => {
  audioStart();
  if (!apart.open) { nopeShake(apartBtn); return; }
  openApart();
});
makaiBtn.addEventListener('click', () => { audioStart(); sfx.makai(); setHome('makai'); });
homeBtn.addEventListener('click', () => { audioStart(); sfx.morning(); setHome('normal'); });
document.getElementById('startText').textContent = settings.startText;
document.getElementById('howText').textContent = settings.howTo;
document.title = settings.title;
function showTitle() {
  const got = G.last !== null && G.runStars > 0 ? `（★ ${G.runStars} 個ゲット）` : '';
  document.getElementById('lastScore').textContent = G.last === null ? '' : `今回 ${G.last}${got}`;
  document.getElementById('bestScore').textContent = String(G.home === 'makai' ? bestMakai : G.home === 'factory' ? bestFactory : G.best);
  document.getElementById('bestLabel').textContent = G.home === 'makai' ? '魔界のハイスコア' : G.home === 'factory' ? '工場のハイスコア' : 'ハイスコア';
  updateHomeTexts();
  updateShopTexts();
  checkUnlocks();
  updateHomeButtons();
  titleEl.classList.remove('hidden');
}

// ================= お店 =================
const ITEMS = [
  { id: 'rocket', icon: '🚀', name: 'ロケット', price: settings.rocketPrice, text: '空を飛んで、すごく先まで進む。走っている時にボタンで使う' },
  { id: 'shield', icon: '🛡️', name: 'バリア', price: settings.shieldPrice, text: '1 回だけぶつかっても平気。スタートした時に自動で着ける' },
  { id: 'magnet', icon: '🧲', name: '磁石', price: settings.magnetPrice, text: '近くの星を吸い寄せる。走っている時にボタンで使う' },
  { id: 'slow', icon: '⏱️', name: 'スロー時計', price: settings.slowPrice, text: `${settings.slowTime} 秒間、流れる速さが半分になる。ボタンで使う` },
  { id: 'shoes', icon: '👟', name: 'ジャンプ靴', price: settings.shoesPrice, text: 'その回だけ三段ジャンプができる。スタートで自動' },
  { id: 'clover', icon: '🍀', name: '幸運の四つ葉', price: settings.cloverPrice, text: 'その回だけ、取った星が 2 倍。スタートで自動' },
  { id: 'star', icon: '⭐', name: '無敵スター', price: settings.starPrice, text: `${settings.starTime} 秒間無敵！ぶつかった障害物はこわれる。ボタンで使う` },
  { id: 'bomb', icon: '💣', name: 'ばくだん', price: settings.bombPrice, text: '画面の中の障害物を全部ふき飛ばす。ボタンで使う' },
  { id: 'box', icon: '🎁', name: 'ふしぎな箱', price: settings.boxPrice, text: '買うとその場で開く。何かのアイテムがランダムに入っている', instant: true },
];
const shopEl = document.getElementById('shop');
const cardsEl = document.getElementById('cards');
const skinCardsEl = document.getElementById('skinCards');
const shopMsg = document.getElementById('shopMsg');
let shopOpen = false;

// お店のタブ（アイテム／着替え）
let shopTab = 'items';
function setTab(tab) {
  if (tab === 'skins' && !unlocked('skins')) tab = 'items';
  shopTab = tab;
  document.getElementById('tabItems').classList.toggle('on', tab === 'items');
  document.getElementById('tabSkins').classList.toggle('on', tab === 'skins');
  cardsEl.classList.toggle('hidden', tab !== 'items');
  skinCardsEl.classList.toggle('hidden', tab !== 'skins');
  shopMsg.textContent = '';
}
document.getElementById('tabItems').addEventListener('click', () => setTab('items'));
document.getElementById('tabSkins').addEventListener('click', () => setTab('skins'));

// スキンのカード（小さな画面で、そのスキンが走って見える）
const previews = [];
// 「ノーマルスキン」（★で買う）と「特別スキン」（ひみつ）の 2 段に分ける
function skinSection(title, cls) {
  const sec = document.createElement('section');
  sec.className = `skinSection ${cls}`;
  const h = document.createElement('h3'); h.textContent = title; sec.appendChild(h);
  const row = document.createElement('div'); row.className = 'skinRow'; sec.appendChild(row);
  skinCardsEl.appendChild(sec);
  return row;
}
const normalRow = skinSection('ノーマルスキン', 'normal');
const specialRow = skinSection('✨ 特別スキン ✨', 'special');
const gadgetRow = skinSection('🔌 電子機器スキン', 'gadget');
const makaiRow = skinSection('👹 魔界', 'makai');
for (const sk of SKINS) {
  const card = document.createElement('button');
  card.className = 'card skin';
  const cv = document.createElement('canvas');
  cv.className = 'preview'; cv.width = 160; cv.height = 120;
  card.appendChild(cv);
  for (const cls of ['name', 'text', 'price', 'have']) {
    const d = document.createElement('div'); d.className = cls; card.appendChild(d);
  }
  card.querySelector('.name').textContent = sk.name;
  card.querySelector('.text').textContent = sk.text;
  card.addEventListener('click', () => pickSkin(sk, card));
  sk.card = card;
  previews.push({ cv, id: sk.id, seed: Math.random() * 10 });
  (sk.group === 'gadget' ? gadgetRow : sk.group === 'makai' ? makaiRow : sk.secret ? specialRow : normalRow).appendChild(card);
}

// ひみつのスキンのヒント（お店で押した時 / カードの説明）
const SECRET_HINTS = {
  hero: { tap: () => `ひみつのスキン。アイテムをあと ${usesLeft()} 回使うと現れるよ`, card: () => `ひみつのスキン。アイテムをたくさん使うと…（あと ${usesLeft()} 回）` },
  captain: { tap: () => 'ひみつのスキン。アイテムを押さずに、ずっと遠くまで走ると現れるよ', card: () => 'ひみつのスキン。アイテムを使わずに、ずっと遠くまで走ると…' },
  ...Object.fromEntries(Object.entries(GADGETS).map(([id, g]) => [id, {
    tap: () => `ステージに落ちている${g.name}を ${settings.gadgetGoal} 個集めると現れるよ（今 ${Math.min(gadgets[id], settings.gadgetGoal)} 個）`,
    card: () => `ステージに落ちている${g.name}を集めると…`,
  }])),
  demon: {
    tap: () => `魔界のスキン。魔界をあと ${demonLeft()} 回遊ぶと現れるよ（スタート画面の「👹 魔界」から行ける）`,
    card: () => '魔界のスキン。魔界でたくさん遊ぶと…',
  },
  athlete: { tap: () => 'ひみつのスキン。夜になるまでに、星をひとつも取りのがさずに走ると現れるよ', card: () => 'ひみつのスキン。夜になるまでに、星をひとつも取りのがさずに走ると…' },
};

function pickSkin(sk, card) {
  audioStart();
  if (sk.secret && !wardrobe.owned.includes(sk.id)) {
    sfx.nope();
    shopMsg.textContent = SECRET_HINTS[sk.id].tap();
    return;
  }
  if (!wardrobe.owned.includes(sk.id)) {
    if (wallet < sk.price) {
      sfx.nope();
      shopMsg.textContent = `星があと ${sk.price - wallet} 個足りないよ`;
      return;
    }
    wallet -= sk.price;
    wardrobe.owned.push(sk.id);
    saveShop();
    shopMsg.textContent = `${sk.name}を手に入れた！`;
    if (SKINS.every((s) => s.secret || wardrobe.owned.includes(s.id))) award('allskins'); // ひみつのスキンは数に入れない
  } else {
    shopMsg.textContent = `${sk.name}に着替えた！`;
  }
  wardrobe.wear = sk.id;
  saveWardrobe();
  sfx.wear();
  if (sk.id !== 'normal') award('dress');
  const r = card.getBoundingClientRect();
  confetti(r.left + r.width / 2, r.top + r.height / 3, 40);
  card.classList.remove('bought'); void card.offsetWidth; card.classList.add('bought');
  updateShopTexts();
}

// プレビューを描く（お店とタイトルで使う）
function drawPreview(cv, id, time) {
  const c = cv.getContext('2d');
  const s = cv.height / 96;            // 縦 96 の中に、帽子やアンテナまで収める
  const gx = cv.width / s / 2, gy = 84; // 足元の位置
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cv.width, cv.height);
  c.setTransform(s, 0, 0, s, 0, 0);
  // 走ったり跳んだりを繰り返す
  const cyc = time % 3;
  const air = cyc > 2.2;
  const lift = air ? Math.sin(((cyc - 2.2) / 0.8) * Math.PI) * 10 : 0;
  drawRunnerSkin(c, id, { cx: gx - 2, y: gy - lift, sliding: false, air, phase: time * 13, time, wings: false });
  if (skinById(id).secret && !wardrobe.owned.includes(id)) {
    // まだ現れていないひみつのスキンは、黒いシルエット
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#0d0b1c'; c.fillRect(0, 0, cv.width, cv.height);
    c.restore();
  }
  // 足元の地面
  c.globalCompositeOperation = 'destination-over';
  c.fillStyle = 'rgba(255,255,255,.12)';
  c.beginPath(); c.ellipse(gx, gy + 1, 18, 3, 0, 0, Math.PI * 2); c.fill();
  c.globalCompositeOperation = 'source-over';
}

for (const it of ITEMS) {
  const card = document.createElement('button');
  card.className = 'card';
  card.innerHTML = `<div class="icon">${it.icon}</div><div class="name"></div><div class="text"></div>` +
    `<div class="price">★ ${it.price}</div><div class="have"></div>`;
  card.querySelector('.name').textContent = it.name;
  card.querySelector('.text').textContent = it.text;
  card.addEventListener('click', () => buy(it, card));
  it.card = card;
  cardsEl.appendChild(card);
}

function buy(it, card) {
  audioStart();
  if (wallet < it.price) {
    sfx.nope();
    shopMsg.textContent = `星があと ${it.price - wallet} 個足りないよ`;
    return;
  }
  wallet -= it.price;
  if (it.instant) {
    // ふしぎな箱：ほかのアイテムがランダムに 1 つ（高いものほど出にくい）
    const pool = ITEMS.filter((x) => !x.instant);
    const weights = pool.map((x) => 1 / x.price);
    let r = Math.random() * weights.reduce((a, b) => a + b, 0), got = pool[0];
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { got = pool[i]; break; } }
    bag[got.id]++;
    saveShop();
    sfx.chest();
    shopMsg.textContent = `🎁 中身は ${got.icon} ${got.name}！`;
  } else {
    bag[it.id]++;
    saveShop();
    sfx.buy();
    shopMsg.textContent = `${it.icon} ${it.name}を買った！`;
  }
  if (card) {
    card.classList.remove('bought'); void card.offsetWidth; card.classList.add('bought');
    const r = card.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 3, 18);
  }
  updateShopTexts();
}

function updateShopTexts() {
  document.getElementById('titleStars').textContent = String(wallet);
  document.getElementById('shopStars').textContent = String(wallet);
  for (const it of ITEMS) {
    it.card.style.display = unlocked(ITEM_UNLOCK[it.id]) ? '' : 'none'; // まだ出ていないアイテムは並べない
    it.card.classList.toggle('cant', wallet < it.price);
    it.card.querySelector('.have').textContent = it.instant ? 'すぐに開ける' : `持っている：${bag[it.id]} 個`;
  }
  for (const sk of SKINS) {
    const owned = wardrobe.owned.includes(sk.id);
    if (sk.secret) {
      // ひみつのスキン：現れるまでは名前も説明も「？？？」
      // 電子機器スキンは、名前と集めた数を見せる（集める楽しみ）
      const gadget = GADGETS[sk.id], demon = sk.id === 'demon';
      sk.card.querySelector('.name').textContent = owned || gadget || demon ? sk.name : '？？？';
      const hint = SECRET_HINTS[sk.id].card();
      sk.card.querySelector('.text').textContent = owned ? sk.text : hint;
      sk.card.classList.toggle('cant', false);
      sk.card.classList.toggle('wearing', wardrobe.wear === sk.id);
      sk.card.querySelector('.price').textContent = owned ? (wardrobe.wear === sk.id ? '✅ 着ている' : '👕 着替える')
        : gadget ? `${gadget.icon} ${Math.min(gadgets[sk.id], settings.gadgetGoal)}/${settings.gadgetGoal}`
        : demon ? `👹 ${Math.min(makaiPlays, settings.demonPlays)}/${settings.demonPlays}` : '🔒 ひみつ';
      sk.card.querySelector('.have').textContent = owned ? '持っている' : '';
      continue;
    }
    sk.card.classList.toggle('cant', !owned && wallet < sk.price);
    sk.card.classList.toggle('wearing', wardrobe.wear === sk.id);
    sk.card.querySelector('.price').textContent = owned ? (wardrobe.wear === sk.id ? '✅ 着ている' : '👕 着替える') : `★ ${sk.price}`;
    sk.card.querySelector('.have').textContent = owned ? '持っている' : '';
  }
  const list = ITEMS.filter((it) => bag[it.id] > 0).map((it) => `${it.icon}×${bag[it.id]}`);
  document.getElementById('bagText').textContent = list.length ? `持ち物　${list.join('　')}` : '';
  document.getElementById('wearName').textContent = skinById(wardrobe.wear).name;
  const got = MEDALS.filter((m) => medals[m.id]).length;
  document.getElementById('medalCount').textContent = `${got}/${MEDALS.length}`;
}

function openShop() {
  audioStart(); shopOpen = true; setTab(shopTab); updateShopTexts(); shopEl.classList.remove('hidden');
  if (G.tut === 'shop') { setTab('items'); setTutStep('items'); }
}
function closeShop() {
  shopOpen = false; shopEl.classList.add('hidden'); G.titleLock = 0.3; updateShopTexts();
  if (G.tut === 'back') setTutStep('best');
}
const shopBtn = document.getElementById('shopBtn');
guard(shopBtn); guard(shopEl);
shopBtn.addEventListener('click', openShop);
document.getElementById('shopBack').addEventListener('click', closeShop);

// ================= ランキング（この端末のブラウザの中だけ・トップ 10） =================
const RANK_MAX = 10;
function loadRanking() {
  try {
    const list = JSON.parse(localStorage.getItem('run.ranking') || '[]');
    return Array.isArray(list) ? list.filter((r) => r && Number.isFinite(r.score)) : [];
  } catch { return []; }
}
function saveRanking() { try { localStorage.setItem('run.ranking', JSON.stringify(ranking)); } catch { /* 保存できなくても遊べる */ } }
function loadName() { try { return localStorage.getItem('run.name') || ''; } catch { return ''; } }
function saveName(v) { try { localStorage.setItem('run.name', v); } catch { /* 保存できなくても遊べる */ } }
const ranking = loadRanking();

// その点数が何位に入るか（入らなければ 0）。同じ点数なら先に出した人が上
function rankPlace(score) {
  if (score <= 0) return 0;
  const place = ranking.filter((r) => r.score >= score).length + 1;
  return place <= RANK_MAX ? place : 0;
}

const rankInEl = document.getElementById('rankIn');
const rankingEl = document.getElementById('ranking');
const rankName = document.getElementById('rankName');
let pendingScore = 0;

function panelOpen() {
  return shopOpen || tutGuiding() || ['rankIn', 'ranking', 'medals', 'apart'].some((id) => !document.getElementById(id).classList.contains('hidden'));
}

function openRankIn(place, score) {
  pendingScore = score;
  document.getElementById('rankInPlace').textContent = String(place);
  document.getElementById('rankInScore').textContent = String(score);
  rankName.value = loadName();
  rankInEl.classList.remove('hidden');
}

function registerRank() {
  if (!pendingScore) return;
  const name = rankName.value.trim().slice(0, 10);
  saveName(name);
  const now = Date.now();
  const id = `${now}-${Math.random().toString(36).slice(2, 8)}`; // 同じ時刻でも重ならない印
  ranking.push({ score: pendingScore, name, date: now, id });
  ranking.sort((a, b) => b.score - a.score || a.date - b.date);
  ranking.length = Math.min(ranking.length, RANK_MAX);
  saveRanking();
  pendingScore = 0;
  G.lastRankId = id;
  rankName.blur();
  rankInEl.classList.add('hidden');
  sfx.buy();
  openRanking();
}

function fmtDate(ms) {
  const d = new Date(ms);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

function openRanking() {
  const table = document.getElementById('rankTable');
  table.replaceChildren();
  ranking.forEach((r, i) => {
    const tr = document.createElement('tr');
    if (r.id === G.lastRankId) tr.className = 'me';
    const cells = [['no', `${i + 1}位`], ['sc', String(r.score)], ['nm', r.name || 'ななし'], ['dt', fmtDate(r.date)]];
    for (const [cls, text] of cells) {
      const td = document.createElement('td');
      td.className = cls; td.textContent = text; // 名前は文字として出す（HTML にしない）
      tr.appendChild(td);
    }
    table.appendChild(tr);
  });
  document.getElementById('rankEmpty').style.display = ranking.length ? 'none' : '';
  rankingEl.classList.remove('hidden');
}
function closeRanking() { rankingEl.classList.add('hidden'); G.titleLock = 0.3; }

const rankBtn = document.getElementById('rankBtn');
guard(rankBtn); guard(rankInEl); guard(rankingEl);
rankBtn.addEventListener('click', () => { audioStart(); G.lastRankId = null; openRanking(); });
document.getElementById('rankOk').addEventListener('click', registerRank);
document.getElementById('rankBack').addEventListener('click', closeRanking);
rankName.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) registerRank(); });

// ================= メダル =================
const medalsEl = document.getElementById('medals');
const toastEl = document.getElementById('medalToast');
const toastQueue = [];
let toastBusy = false;

// メダルを取る（もう持っていたら何もしない）
function award(id) {
  if (medals[id] || G.stage === 'tutorial') return; // チュートリアルの走りではメダルを取らない
  const m = MEDALS.find((x) => x.id === id);
  if (!m) return;
  medals[id] = Date.now();
  saveJSON('run.medals', medals);
  toastQueue.push(m);
  if (!toastBusy) nextToast();
}
function nextToast() {
  const m = toastQueue.shift();
  if (!m) { toastBusy = false; return; }
  toastBusy = true;
  toastEl.className = `toast ${m.tier}`;
  toastEl.replaceChildren();
  const ic = document.createElement('span'); ic.className = 'medal ' + m.tier; ic.textContent = m.icon;
  const tx = document.createElement('span'); tx.className = 'tt';
  const small = document.createElement('small'); small.textContent = m.small || 'メダル獲得！';
  const big = document.createElement('b'); big.textContent = m.name;
  tx.append(small, big);
  toastEl.append(ic, tx);
  void toastEl.offsetWidth;
  toastEl.classList.add('show');
  sfx.medal();
  confetti(window.innerWidth / 2, 40, 60);
  setTimeout(() => { toastEl.classList.remove('show'); setTimeout(nextToast, 400); }, 2600);
}

function openMedals() {
  audioStart();
  const grid = document.getElementById('medalGrid');
  grid.replaceChildren();
  for (const m of MEDALS) {
    const got = !!medals[m.id];
    const cell = document.createElement('div');
    cell.className = 'mcell' + (got ? '' : ' locked');
    const ic = document.createElement('div'); ic.className = 'medal ' + (got ? m.tier : 'none'); ic.textContent = got ? m.icon : '？';
    const nm = document.createElement('div'); nm.className = 'mname'; nm.textContent = m.name;
    const ht = document.createElement('div'); ht.className = 'mhint';
    ht.textContent = got ? `${fmtDate(medals[m.id])} に獲得` : m.hint;
    cell.append(ic, nm, ht);
    grid.appendChild(cell);
  }
  const got = MEDALS.filter((m) => medals[m.id]).length;
  document.getElementById('medalTotal').textContent = `${got} / ${MEDALS.length} 個　・　今までに集めた星 ★ ${totalStars}`;
  medalsEl.classList.remove('hidden');
}
function closeMedals() { medalsEl.classList.add('hidden'); G.titleLock = 0.3; }
const medalBtn = document.getElementById('medalBtn');
guard(medalBtn); guard(medalsEl);
medalsEl.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true }); // メダルの一覧は指でスクロールできる
medalBtn.addEventListener('click', openMedals);
document.getElementById('medalBack').addEventListener('click', closeMedals);

// ================= ロボットアパート =================
// 工場で 15000 点を取ると開く。星でロボットを買って住ませる（最大 5 体）。住んでいるロボットがアイテムを強くする
const ROBOTS = [
  { id: 'jet', icon: '🚀', name: 'ジェットくん', color: '#ff7b54', text: 'ロケットで飛ぶ時間がのびる' },
  { id: 'mag', icon: '🧲', name: 'マグボ', color: '#e63946', text: '磁石の時間がのびて、吸い寄せる範囲も広がる' },
  { id: 'tick', icon: '⏱️', name: 'チクタク', color: '#4cc9f0', text: 'スロー時計の時間がのびる' },
  { id: 'kira', icon: '⭐', name: 'キラリン', color: '#ffd23f', text: '無敵スターの時間がのびる' },
  { id: 'guard', icon: '🛡️', name: 'ガードン', color: '#7ef08a', text: 'バリアが割れた後に守られる時間がのびる。Lv5 でバリアが 2 回守る' },
  { id: 'lucky', icon: '🍀', name: 'ラッキー', color: '#a0e060', text: '星を取った時、たまに 2 個になる' },
];
const apartEl = document.getElementById('apart');
const apartView = document.getElementById('apartView');
const apartCtx = apartView.getContext('2d');
const robotCardsEl = document.getElementById('robotCards');
const apartMsg = document.getElementById('apartMsg');
let apartOpen = false;
const robotEffect = (r, lv) => (r.id === 'lucky' ? `星 2 個の確率 ${lv * settings.luckyChance}%` : `効果 +${lv * settings.robotPower}%`);
for (const r of ROBOTS) {
  const card = document.createElement('div');
  card.className = 'rcard';
  card.innerHTML = '<div class="icon"></div><div class="rname"></div><div class="rlv"></div><div class="rtext"></div><div class="rbtns"><button class="main"></button><button class="move">引っこし</button></div>';
  card.querySelector('.icon').textContent = r.icon;
  card.querySelector('.rname').textContent = r.name;
  card.querySelector('.rtext').textContent = r.text;
  card.querySelector('.main').addEventListener('click', () => robotMain(r));
  card.querySelector('.move').addEventListener('click', (e) => robotMove(r, e.currentTarget));
  r.card = card;
  robotCardsEl.appendChild(card);
}
function robotPriceFor(lv) { return lv === 0 ? settings.robotPrice : settings.upgradePrices[lv - 1]; }
function robotMain(r) {
  const lv = robotLv(r.id);
  if (lv >= 5) return;
  if (lv === 0 && apart.rooms.length >= APART_ROOMS) { apartMsg.textContent = '部屋がいっぱい！だれかに引っこしてもらおう'; sfx.nope(); return; }
  const price = robotPriceFor(lv);
  if (wallet < price) { apartMsg.textContent = `星が ${price - wallet} 個たりないよ`; sfx.nope(); return; }
  wallet -= price; saveShop();
  if (lv === 0) { apart.rooms.push({ id: r.id, lv: 1 }); apartMsg.textContent = `${r.name} が引っこしてきた！`; sfx.buy(); }
  else { apart.rooms.find((x) => x.id === r.id).lv++; apartMsg.textContent = `${r.name} が Lv${lv + 1} になった！`; sfx.km(); }
  saveApart();
  updateApart(); updateShopTexts();
}
// 引っこし：まちがえて押さないように、2 回押す
function robotMove(r, btn) {
  if (btn.dataset.sure !== '1') {
    btn.dataset.sure = '1'; btn.textContent = '本当に？（星は戻らない）';
    setTimeout(() => { btn.dataset.sure = ''; btn.textContent = '引っこし'; }, 2500);
    return;
  }
  apart.rooms = apart.rooms.filter((x) => x.id !== r.id);
  saveApart();
  btn.dataset.sure = ''; btn.textContent = '引っこし';
  apartMsg.textContent = `${r.name} が引っこしていった。またね！`;
  sfx.swoosh();
  updateApart();
}
function updateApart() {
  document.getElementById('apartStars').textContent = String(wallet);
  document.getElementById('apartRooms').textContent = String(apart.rooms.length);
  for (const r of ROBOTS) {
    const lv = robotLv(r.id), main = r.card.querySelector('.main');
    r.card.classList.toggle('home', lv > 0);
    r.card.querySelector('.rlv').textContent = lv ? `Lv${lv} ${'★'.repeat(lv)}　${robotEffect(r, lv)}` : '';
    main.textContent = lv >= 5 ? '最大 Lv5' : lv ? `⬆ Lv${lv + 1}へ ★${robotPriceFor(lv)}` : `★${settings.robotPrice} で住ませる`;
    main.classList.toggle('off', lv >= 5 || wallet < robotPriceFor(lv) || (lv === 0 && apart.rooms.length >= APART_ROOMS));
    r.card.querySelector('.move').style.display = lv ? '' : 'none';
  }
}
function openApart() { apartOpen = true; apartMsg.textContent = ''; updateApart(); apartEl.classList.remove('hidden'); }
function closeApart() { apartOpen = false; apartEl.classList.add('hidden'); G.titleLock = 0.3; updateHomeTexts(); updateShopTexts(); }
guard(apartEl);
apartEl.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true }); // カードの一覧は指でスクロールできる
document.getElementById('apartBack').addEventListener('click', closeApart);

// アパートの絵（パネルを開いている時だけ描く）
function drawApart(time) {
  const c = apartCtx;
  c.setTransform(2, 0, 0, 2, 0, 0); // 600×200 の大きさで描く
  const sky = c.createLinearGradient(0, 0, 0, 200);
  sky.addColorStop(0, '#0b1a33'); sky.addColorStop(1, '#2a3f66');
  c.fillStyle = sky; c.fillRect(0, 0, 600, 200);
  // 建物と看板
  c.fillStyle = '#3a4a6a'; c.fillRect(14, 34, 572, 160);
  c.fillStyle = '#26324a'; c.fillRect(8, 28, 584, 10);
  c.fillStyle = '#7ef0ff'; c.font = '900 15px "Hiragino Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('🏢 ロボットアパート', 300, 15);
  const rw = 104, gap = 8, x0 = (600 - (rw * 5 + gap * 4)) / 2;
  for (let i = 0; i < APART_ROOMS; i++) {
    const x = x0 + i * (rw + gap), y = 48, h = 136;
    const room = apart.rooms[i];
    c.fillStyle = room ? '#fff3cf' : '#1c2438'; c.fillRect(x, y, rw, h);   // 明かりのついた部屋 / 暗いあき部屋
    c.fillStyle = room ? '#e0c98f' : '#141a2a'; c.fillRect(x, y + h - 20, rw, 20); // 床
    c.strokeStyle = '#5a6a8a'; c.lineWidth = 4; c.strokeRect(x, y, rw, h);
    c.fillStyle = '#ffffff'; c.font = '700 10px "Hiragino Sans", sans-serif';
    c.fillStyle = room ? '#8a7040' : '#5a6a8a'; c.fillText(`${i + 1} 号室`, x + rw / 2, y + 10);
    if (!room) { c.fillStyle = '#5a6a8a'; c.font = '700 13px "Hiragino Sans", sans-serif'; c.fillText('あき部屋', x + rw / 2, y + h / 2); continue; }
    const r = ROBOTS.find((q) => q.id === room.id);
    if (r) miniRobot(c, x + rw / 2, y + h - 22, r, room.lv, time + i * 1.3);
  }
}
function miniRobot(c, cx, floor, r, lv, t) {
  const bob = Math.sin(t * 2.4) * 4, y = floor - 8 + bob;
  c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(cx, floor, 18 - bob, 4, 0, 0, Math.PI * 2); c.fill();
  // 体と頭
  c.fillStyle = r.color;
  c.beginPath(); c.roundRect(cx - 18, y - 40, 36, 30, 8); c.fill();
  c.beginPath(); c.roundRect(cx - 14, y - 66, 28, 24, 7); c.fill();
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(cx - 18, y - 20, 36, 4);
  // 顔：まばたき
  c.fillStyle = '#1b2440'; c.beginPath(); c.roundRect(cx - 11, y - 62, 22, 14, 5); c.fill();
  const blink = (t % 3.2) < 0.12;
  c.fillStyle = '#7ef0ff';
  if (blink) { c.fillRect(cx - 8, y - 55, 6, 2); c.fillRect(cx + 2, y - 55, 6, 2); }
  else { c.beginPath(); c.arc(cx - 5, y - 55, 3, 0, Math.PI * 2); c.arc(cx + 5, y - 55, 3, 0, Math.PI * 2); c.fill(); }
  // アンテナ
  c.strokeStyle = '#5a6a8a'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, y - 66); c.lineTo(cx, y - 74); c.stroke();
  c.fillStyle = Math.sin(t * 5) > 0 ? '#ff5a5a' : '#ffd23f'; c.beginPath(); c.arc(cx, y - 76, 3, 0, Math.PI * 2); c.fill();
  // 足と胸のマーク
  c.fillStyle = '#5a6a8a'; c.fillRect(cx - 12, y - 10, 8, 10); c.fillRect(cx + 4, y - 10, 8, 10);
  c.font = '15px sans-serif'; c.fillText(r.icon, cx, y - 26);
  // レベルの星
  c.fillStyle = '#b06a00'; c.font = '900 12px "Hiragino Sans", sans-serif';
  c.fillText('★'.repeat(lv), cx, floor + 11);
}

// ================= チュートリアル =================
// ホームの「📖 チュートリアル」から何回でも見られる。走りの記録・メダル・持ち物には触らない
// 流れ：tap（画面をタップ）→ practice（ジャンプ 3 回・スライディング 3 回）→ free（自由に走って倒れる）
//      → shop → items → skins → back（お店の案内）→ best → makai（ホームの締め）
const TUT_PRACTICE = ['hurdle', 'hurdle', 'hurdle', 'board', 'board', 'board'];
const tutLayer = document.getElementById('tutLayer');
const tutHole = document.getElementById('tutHole');
const tutBubble = document.getElementById('tutBubble');
const tutMsg = document.getElementById('tutMsg');
const tutNext = document.getElementById('tutNext');
const tutBtn = document.getElementById('tutBtn');

function startTutorial() {
  audioStart();
  if (G.home !== 'normal') setHome('normal'); // 魔界のホームから押した時は、現世で始める
  tutLayer.classList.add('hidden');
  Object.assign(G, { tut: 'tap', tutQueue: [...TUT_PRACTICE], tutObs: null, tutWait: 0, tutDone: { hurdle: 0, board: 0 }, tutTextT: 0 });
  startRun('tutorial');
}
function tutSay(text, good, t = 1.2) {
  G.tutText = text; G.tutGood = good; G.tutTextT = t;
}

// 練習の障害物を 1 つずつ出す。越えたら「オーケー！」
function stepTutPractice(dt) {
  const o = G.tutObs;
  if (o) {
    if (!o.broken && o.x + o.w < PX - 4) {
      G.tutDone[o.kind]++;
      G.tutObs = null; G.tutWait = 0.8;
      tutSay('オーケー！', true);
      sfx.km();
    }
    return;
  }
  if (G.tutWait > 0) { G.tutWait -= dt; return; }
  if (!G.tutQueue.length) {
    // 練習おわり → ここからは普通の障害物で、自由に走る
    G.tut = 'free';
    G.dist = 0; G.bonus = 0; G.score = 0; G.nextPing = 100; G.nextKm = 1000;
    G.spawnX = W + 260;
    tutSay('オーケー！じゆうに走ってみよう！', true, 2.4);
    sfx.hero();
    confetti(innerWidth / 2, innerHeight / 3, 50);
    return;
  }
  const kind = G.tutQueue.shift();
  const no = { kind, x: W + 40, w: kind === 'hurdle' ? 26 : 40, tut: true };
  G.obs.push(no);
  G.tutObs = no;
}
// 練習中にぶつかった：倒れずに、同じ障害物をもう一回
function tutMiss(o) {
  if (o) { o.broken = true; puff(o.x + o.w / 2, GROUND - 20, 10, 1.5); }
  if (G.tutObs) { G.tutQueue.unshift(G.tutObs.kind); G.tutObs = null; }
  G.safeT = 0.6; G.shake = 0.15; G.tutWait = 1.0;
  tutSay('おしい！もう一回！', false);
  sfx.shieldBreak();
}

// 矢印（上向き / 下向き）
function tutArrow(x, y, up, alpha, s) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, up ? s : -s);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, -15); ctx.lineTo(15, 2); ctx.lineTo(6, 2); ctx.lineTo(6, 14); ctx.lineTo(-6, 14); ctx.lineTo(-6, 2); ctx.lineTo(-15, 2);
  ctx.closePath();
  ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = '#7a3a00'; ctx.stroke();
  ctx.fillStyle = '#ffe066'; ctx.fill();
  ctx.restore();
}
function tutLabel(text, y, size, color) {
  const fit = Math.min(size, (W * 0.92) / [...text].length);
  ctx.font = `900 ${fit}px "Hiragino Sans", sans-serif`;
  ctx.lineWidth = Math.max(4, fit / 5); ctx.strokeStyle = 'rgba(30,20,60,.75)';
  ctx.strokeText(text, W / 2, y);
  ctx.fillStyle = color; ctx.fillText(text, W / 2, y);
}
function drawTutorial() {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (G.tut === 'tap') {
    tutLabel('画面をタップしよう！', 100, 34, '#ffe066');
    tutLabel('（パソコンは クリックか スペースキー）', 134, 14, '#ffffff');
    // タップの波紋と指
    const r = (G.time * 1.4) % 1;
    ctx.globalAlpha = 1 - r; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W / 2, 176, 8 + r * 30, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = '46px sans-serif';
    ctx.fillText('👆', W / 2 + 4, 206 + Math.abs(Math.sin(G.time * 4)) * 12);
  } else if (G.tut === 'practice') {
    const o = G.tutObs;
    const up = o ? o.kind === 'hurdle' : G.tutQueue[0] !== 'board';
    tutLabel(up ? `ジャンプの練習　${G.tutDone.hurdle}/3` : `スライディングの練習　${G.tutDone.board}/3`, 40, 18, '#ffffff');
    if (o && o.x - PX < 440 && o.x + o.w > PX - 10) {
      tutLabel(up ? 'タップでジャンプ！' : '下にスワイプでスライディング！', 72, 28, '#ffe066');
      tutLabel(up ? '（パソコンは クリックか スペースキー）' : '（パソコンは ↓ キー）', 100, 13, '#ffffff');
      // 矢印 3 つ。上向きは下から順に、下向きは上から順に、ぴょこっと光る
      for (let i = 0; i < 3; i++) {
        const k = up ? i : 2 - i;
        const lit = Math.max(0, 1 - Math.abs(((G.time * 3) % 3.6) - k * 1.0));
        const y = GROUND - 92 - i * 30 - (up ? lit * 6 : -lit * 6);
        tutArrow(PX + 13, y, up, 0.45 + lit * 0.55, 1 + lit * 0.25);
      }
    }
  }
  // 「オーケー！」「おしい！」
  if (G.tutTextT > 0) {
    const t = 1 - G.tutTextT;
    ctx.save();
    ctx.globalAlpha = Math.min(1, G.tutTextT * 3);
    ctx.translate(W / 2, 150);
    const sc = t < 0.12 ? 0.5 + t * 4.2 : 1;
    ctx.scale(sc, sc);
    ctx.translate(-W / 2, -150);
    tutLabel(G.tutText, 150, 44, G.tutGood ? '#7ef08a' : '#ffb347');
    ctx.restore();
  }
  ctx.restore();
}

// ---- ホーム画面とお店の案内（周りを暗くして、黄色の枠で囲む） ----
const TUT_GUIDE = {
  shop: { el: () => shopBtn, tap: true, text: 'お店を開いてみよう！' },
  items: { el: () => cardsEl, next: 'つぎへ',
    text: '🎒 <b>アイテム</b>：集めた星で買えるよ。<br>🚀 などは、走っている時に右下のボタンで使う。<br>🛡️ 👟 🍀 は、スタートした時に自動で使うよ' },
  skins: { el: () => skinCardsEl, next: 'つぎへ',
    text: '👕 <b>着替え</b>：星で服が買えるよ。見た目が変わる！<br>？？？ はひみつのスキン。探してみてね' },
  back: { el: () => document.getElementById('shopBack'), tap: true, text: 'ホームに戻ろう！' },
  best: { el: () => document.querySelector('#title .scores'), next: 'つぎへ', text: 'ハイスコアを目指そう！🏃' },
  makai: { el: () => makaiBtn, next: 'おわり', text: '魔界に挑戦してみてね！👹' },
};
function tutGuiding() { return !!TUT_GUIDE[G.tut]; }
function setTutStep(step) {
  G.tut = step;
  const g = TUT_GUIDE[step];
  tutMsg.innerHTML = g.text; // 中身はここで書いた決まった文だけ
  tutNext.textContent = step === 'best' && !unlocked('makai') ? 'おわり' : g.next || '';
  tutNext.classList.toggle('hidden', !g.next);
  tutLayer.classList.remove('hidden');
  placeTut();
  setTimeout(placeTut, 80); // お店を開いた直後などは、並びが決まってから合わせ直す
}
// 黄色の枠を囲む物に合わせて、吹き出しをその上か下に置く
function placeTut() {
  if (!tutGuiding()) return;
  const r = TUT_GUIDE[G.tut].el().getBoundingClientRect();
  const pad = 8;
  Object.assign(tutHole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  const bh = tutBubble.offsetHeight, vh = innerHeight, gap = pad + 14;
  const below = r.top + r.height / 2 < vh / 2;
  let top = below ? r.bottom + gap : r.top - gap - bh;
  if (below && top + bh > vh - 6) top = Math.max(6, r.top - gap - bh);    // 下に入らなければ上へ
  if (!below && top < 6) top = Math.min(vh - bh - 6, r.bottom + gap);      // 上に入らなければ下へ
  tutBubble.style.top = `${clamp(top, 6, Math.max(6, vh - bh - 6))}px`;
}
function endTutorial(finished) {
  G.tut = null;
  tutLayer.classList.add('hidden');
  G.titleLock = 0.4;
  if (finished) { sfx.km(); confetti(innerWidth / 2, innerHeight / 3, 60); }
}
guard(tutLayer); guard(tutBtn);
tutBtn.addEventListener('click', startTutorial);
// 案内の間は、枠の中（お店のボタン・戻るボタン）だけ押せる
tutLayer.addEventListener('click', (e) => {
  const g = TUT_GUIDE[G.tut];
  if (!g || !g.tap || tutBubble.contains(e.target)) return;
  const r = g.el().getBoundingClientRect();
  if (e.clientX >= r.left - 8 && e.clientX <= r.right + 8 && e.clientY >= r.top - 8 && e.clientY <= r.bottom + 8) g.el().click();
});
tutNext.addEventListener('click', () => {
  if (G.tut === 'items') { if (unlocked('skins')) { setTab('skins'); setTutStep('skins'); } else setTutStep('back'); }
  else if (G.tut === 'skins') setTutStep('back');
  else if (G.tut === 'best') { if (unlocked('makai')) setTutStep('makai'); else endTutorial(true); }
  else if (G.tut === 'makai') endTutorial(true);
});
document.getElementById('tutQuit').addEventListener('click', () => endTutorial(false));
window.addEventListener('resize', placeTut);

// ================= 紙吹雪（画面のいちばん上のキャンバス） =================
const fx = document.getElementById('fx');
const fxc = fx.getContext('2d');
const bits = [];
function confetti(x, y, n) {
  const cols = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 150 + Math.random() * 350;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 250, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
      w: 5 + Math.random() * 5, h: 3 + Math.random() * 4, c: cols[i % cols.length], t: 0, life: 1.6 + Math.random() * 0.8 });
  }
}
function stepFx(dt) {
  for (const b of bits) { b.t += dt; b.vy += 700 * dt; b.vx *= 1 - dt * 1.5; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
  for (let i = bits.length - 1; i >= 0; i--) if (bits[i].t > bits[i].life) bits.splice(i, 1);
}
function drawFx() {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  if (fx.width !== Math.round(window.innerWidth * d)) { fx.width = Math.round(window.innerWidth * d); fx.height = Math.round(window.innerHeight * d); }
  fxc.setTransform(d, 0, 0, d, 0, 0);
  fxc.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (const b of bits) {
    fxc.save();
    fxc.globalAlpha = Math.min(1, (b.life - b.t) * 2);
    fxc.translate(b.x, b.y); fxc.rotate(b.r);
    fxc.fillStyle = b.c;
    fxc.fillRect(-b.w / 2, -b.h / 2 * Math.abs(Math.cos(b.r * 2)), b.w, b.h * Math.abs(Math.cos(b.r * 2)) + 0.5);
    fxc.restore();
  }
}

// ================= 走っている時の星の数とアイテムのボタン =================
const hudEl = document.getElementById('hud');
const hudStars = document.getElementById('hudStars');
const btnRocket = document.getElementById('btnRocket');
const btnMagnet = document.getElementById('btnMagnet');
const btnSlow = document.getElementById('btnSlow');
const btnStar = document.getElementById('btnStar');
const btnBomb = document.getElementById('btnBomb');
itemButton(btnRocket, useRocket);
itemButton(btnMagnet, useMagnet);
itemButton(btnSlow, useSlow);
itemButton(btnStar, useStar);
itemButton(btnBomb, useBomb);
function updateHud(got = false) {
  hudStars.textContent = `★ ${wallet}${G.starMul > 1 ? ' 🍀×2' : ''}${G.maxJumps > 2 ? ' 👟' : ''}`;
  if (got) { hudStars.classList.remove('got'); void hudStars.offsetWidth; hudStars.classList.add('got'); }
  const set = (btn, n, active) => {
    btn.querySelector('span').textContent = String(n);
    btn.classList.toggle('off', n <= 0 && !active);
    btn.classList.toggle('active', active);
  };
  set(btnRocket, bag.rocket, G.rocketT > 0);
  if (G.state === 'run' && G.sea !== 'land') btnRocket.classList.add('off');
  set(btnMagnet, bag.magnet, G.magnetT > 0);
  set(btnSlow, bag.slow, G.slowT > 0);
  set(btnStar, bag.star, G.starT > 0);
  set(btnBomb, bag.bomb, false);
}

showTitle();

// ================= ループ =================
const titlePreview = document.getElementById('wearPreview');
let lastT = performance.now();
function loop(now) {
  const dt = Math.min((now - lastT) / 1000, 1 / 20);
  lastT = now;
  step(dt);
  draw();
  drawFx();
  // タイトルとお店の、スキンが走るプレビュー
  if (G.state === 'title') {
    if (!titleEl.classList.contains('hidden')) drawPreview(titlePreview, wardrobe.wear, G.time);
    if (shopOpen && shopTab === 'skins') for (const pv of previews) drawPreview(pv.cv, pv.id, G.time + pv.seed);
    if (apartOpen) drawApart(G.time);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 確認用：ブラウザのコンソールから様子を見たり、1 コマずつ進めたりできる
window.run = {
  G, p, step, draw, jump, release, slide, startRun, nextGap, makeObstacle, obstacleRects,
  bag, useRocket, useMagnet, buy, ITEMS, openShop, closeShop, ranking, registerRank, openRanking, closeRanking, rankPlace, die,
  get itemUses() { return itemUses; }, set itemUses(v) { itemUses = v; try { localStorage.setItem('run.itemUses', String(v)); } catch { /* */ } updateShopTexts(); }, countItemUse,
  useSlow, forceSea: () => { G.nextSea = G.score; }, forceForest: () => { G.nextForest = G.score; }, makeForestObstacle, counts, makeSeaObstacle, nextSeaGap, seaHitShapes, SKINS, wardrobe, pickSkin, setTab, MEDALS, medals, award, openMedals, closeMedals, hammerHead, hitHammer, playerBox, drawPreview,
  get wallet() { return wallet; }, set wallet(v) { wallet = v; saveShop(); updateShopTexts(); },
  get state() { return G.state; }, get speed() { return G.speed; }, get score() { return G.score; },
  startTutorial, setTutStep, endTutorial,
  apart, robotLv, robotBoost, openApart, closeApart, makeFactoryObstacle, setHome, ROBOTS,
  get bestFactory() { return bestFactory; },
};
