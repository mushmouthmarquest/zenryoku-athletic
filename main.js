// 全力アスレチック：横スクロールで走って、障害物をよけるゲーム。
import { settings } from './settings.js';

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
// 貯めた星と持ち物（死んでも消えない）
function loadWallet() { try { return Number(localStorage.getItem('run.stars')) || 0; } catch { return 0; } }
function loadBag() {
  const bag = { rocket: 0, shield: 0, magnet: 0 };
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
};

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

// 夕方 → 夜 の色（t：0 = 夕方、1 = 夜）
const PAL = {
  skyTop: ['#3a2a78', '#050a24'],
  skyMid: ['#ff7a59', '#16204d'],
  skyLow: ['#ffc88a', '#2e3672'],
  far: ['#9a5c8f', '#1d2350'],
  mid: ['#6b3f73', '#151a3d'],
  trees: ['#3d2450', '#0d1130'],
  grass: ['#6cc24a', '#2f6b45'],
  grassDark: ['#4c9a35', '#214d33'],
  dirt: ['#8a5a3b', '#3b2b2e'],
  dirtDark: ['#6e432a', '#2a1f24'],
};
const col = (k, t) => mix(PAL[k][0], PAL[k][1], t);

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

  // 夕日（夜になると沈む）と月
  const sunY = 120 + night * 200;
  const sunX = W * 0.72;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 140);
  glow.addColorStop(0, `rgba(255,230,160,${0.75 * (1 - night)})`);
  glow.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
  ctx.fillStyle = `rgba(255,236,180,${1 - night * 0.8})`;
  ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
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
    ctx.fillStyle = `rgba(255,${Math.round(220 - night * 80)},${Math.round(210 - night * 40)},${0.55 - night * 0.35})`;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * 26 * c.s, c.y + Math.sin(i * 1.7) * 6 * c.s, 30 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 遠くの山
  drawRidge(farRidge, scroll * 0.12, 200, col('far', night));
  // 山のかすみ
  const haze = ctx.createLinearGradient(0, 170, 0, GROUND);
  haze.addColorStop(0, 'rgba(255,170,140,0)');
  haze.addColorStop(1, `rgba(${Math.round(255 - night * 200)},${Math.round(170 - night * 120)},${Math.round(160 - night * 60)},0.35)`);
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
    ctx.fillStyle = col('grassDark', night);
    for (let k = Math.floor((a + scroll) / 12) * 12 - scroll; k < b; k += 12) {
      if (k < a || k > b - 6) continue;
      ctx.beginPath(); ctx.moveTo(k, GROUND + 9); ctx.lineTo(k + 3, GROUND + 14); ctx.lineTo(k + 6, GROUND + 9); ctx.fill();
    }
  }
  // 穴の中
  for (const p of pits) {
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
    default: return null;
  }
}

// 次の障害物までのすき間：ジャンプして着地して、また跳べるだけの長さを必ずあける
function nextGap(speed) {
  const air = (2 * settings.jumpPower) / settings.gravity;      // 普通のジャンプで空中にいる時間
  const min = speed * (air + 0.25) + 60;
  return min + speed * (0.35 + Math.random() * 0.9) * settings.obstacleGap;
}

function makeObstacle(x, speed, score) {
  // 序盤は簡単なものだけ。進むほど種類が増える
  const pool = ['hurdle', 'hurdle', 'pit'];
  if (score > 60) pool.push('board', 'board');
  if (score > 150) pool.push('wall');
  if (score > 100) pool.push('plank');
  const kind = pool[Math.floor(Math.random() * pool.length)];
  switch (kind) {
    case 'hurdle': return { kind, x, w: 26 };
    case 'board': return { kind, x, w: 40 };
    case 'wall': return { kind, x, w: 34, h: 92 + Math.random() * 12 }; // 普通のジャンプ（約 87）より少し高い
    case 'pit': return { kind, x, w: clamp(speed * 0.24, 60, 170) };
    case 'plank': return { kind, x, w: 150, y: GROUND - 92, bonus: true };
  }
}

function drawObstacle(o, night) {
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

function addStars(n) {
  wallet += n;
  G.runStars += n;
  saveShop();
  updateHud(true);
}

// ================= 走る人 =================
const STAND_H = 56, SLIDE_H = 26;
const p = { y: GROUND, vy: 0, onGround: true, jumps: 0, holding: false, holdT: 0, slideT: 0, phase: 0, jumpedAt: -1 };

function playerBox() {
  const sliding = p.slideT > 0;
  const w = sliding ? 44 : 26, h = sliding ? SLIDE_H : STAND_H;
  // 当たり判定は少し小さめ
  return { x: PX + 3, y: p.y - h + 3, w: w - 6, h: h - 5 };
}

function drawRunner(night, time) {
  const sliding = p.slideT > 0;
  const cx = PX + 13, y = p.y;
  // 影
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  const shadowW = p.onGround ? 16 : clamp(16 - (GROUND - y) / 12, 6, 16);
  ctx.beginPath(); ctx.ellipse(cx, GROUND + 2, shadowW, 3, 0, 0, Math.PI * 2); ctx.fill();

  const skin = '#ffd6ad', shirt = '#ff3d3d', pants = '#2b59c3', shoe = '#ffffff', hair = '#3a2416';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const limb = (x1, y1, x2, y2, x3, y3, color, w) => {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();
  };

  if (sliding) {
    // スライディング：体を倒して、足を前に
    const hipX = cx - 4, hipY = y - 10;
    limb(hipX, hipY, hipX + 16, y - 6, hipX + 30, y - 4, pants, 6);
    limb(hipX, hipY, hipX + 12, y - 2, hipX + 24, y - 1, pants, 6);
    ctx.fillStyle = shoe; ctx.fillRect(hipX + 28, y - 8, 6, 6);
    ctx.strokeStyle = shirt; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX - 14, y - 22); ctx.stroke();
    limb(hipX - 10, y - 20, hipX - 20, y - 10, hipX - 24, y - 2, skin, 4);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hipX - 20, y - 28, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(hipX - 22, y - 31, 8, Math.PI * 0.9, Math.PI * 2.0); ctx.fill();
  } else {
    const air = !p.onGround;
    const s = Math.sin(p.phase), c = Math.cos(p.phase);
    const hipX = cx, hipY = y - 24;
    const shoulderY = y - 44;
    if (air) {
      // ジャンプ：ひざを曲げる
      limb(hipX, hipY, hipX + 10, hipY + 6, hipX + 4, hipY + 18, pants, 6);
      limb(hipX, hipY, hipX - 6, hipY + 10, hipX - 14, hipY + 14, pants, 6);
      ctx.fillStyle = shoe; ctx.fillRect(hipX + 1, hipY + 16, 7, 4); ctx.fillRect(hipX - 18, hipY + 12, 7, 4);
    } else {
      // 走る：足を前後にふる
      const k1 = s * 12, k2 = -s * 12;
      limb(hipX, hipY, hipX + k1 * 0.7, hipY + 12, hipX + k1 - (s > 0 ? 0 : 6), y - 2 - Math.max(0, c) * 5, pants, 6);
      limb(hipX, hipY, hipX + k2 * 0.7, hipY + 12, hipX + k2 - (s < 0 ? 0 : 6), y - 2 - Math.max(0, -c) * 5, pants, 6);
      ctx.fillStyle = shoe;
      ctx.fillRect(hipX + k1 - 3, y - 4 - Math.max(0, c) * 5, 8, 4);
      ctx.fillRect(hipX + k2 - 3, y - 4 - Math.max(0, -c) * 5, 8, 4);
    }
    // 体（少し前かがみ）
    ctx.strokeStyle = shirt; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX + 4, shoulderY); ctx.stroke();
    // 腕
    const a = air ? -0.8 : s;
    limb(hipX + 4, shoulderY + 2, hipX + 4 - a * 10, shoulderY + 12, hipX + 8 - a * 14, shoulderY + 4 + Math.abs(a) * 6, skin, 4);
    limb(hipX + 4, shoulderY + 2, hipX + 4 + a * 10, shoulderY + 12, hipX + 8 + a * 14, shoulderY + 4 + Math.abs(a) * 6, skin, 4);
    // 頭と髪・はちまき
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hipX + 6, shoulderY - 10, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(hipX + 5, shoulderY - 13, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = '#ffe066'; ctx.fillRect(hipX - 2, shoulderY - 13, 16, 3);
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hipX - 2, shoulderY - 12);
    ctx.quadraticCurveTo(hipX - 10, shoulderY - 14 + Math.sin(time * 18) * 3, hipX - 16, shoulderY - 10 + Math.sin(time * 18 + 1) * 4);
    ctx.stroke();
    ctx.fillStyle = '#222'; ctx.fillRect(hipX + 9, shoulderY - 10, 2, 2.5); // 目
  }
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
function drawShield(time) {
  const cx = PX + 13, cy = p.y - (p.slideT > 0 ? 14 : 28);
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
  for (let i = 0; i < n; i++) {
    dust.push({ x, y, vx: -40 - Math.random() * 80 * spread, vy: -20 - Math.random() * 50 * spread, life: 0.4 + Math.random() * 0.3, t: 0, r: 2 + Math.random() * 3 });
  }
}

// ================= ゲームの状態 =================
const G = {
  state: 'title',  // title / run / dead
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
  runStars: 0,     // 今回取った星
  rocketT: 0,      // ロケットの残り時間
  boost: 1,        // 今の速さの倍率（ロケット中は大きくなる）
  magnetT: 0,      // 磁石の残り時間
  shield: false,   // バリアを着けているか
  safeT: 0,        // ぶつかっても平気な残り時間（バリアがこわれた直後・ロケットの着地直後）
};

function resetRun() {
  G.speed = settings.startSpeed;
  G.dist = 0; G.bonus = 0; G.score = 0;
  G.obs = []; G.stars = []; G.runStars = 0;
  G.rocketT = 0; G.boost = 1; G.magnetT = 0; G.shield = false; G.safeT = 0;
  G.spawnX = W + 300; // 最初の障害物まで少し余裕を持たせる
  G.nextPing = 100;
  Object.assign(p, { y: GROUND, vy: 0, onGround: true, jumps: 0, holding: false, holdT: 0, slideT: 0, jumpedAt: -1 });
  dust.length = 0;
}

function startRun() {
  audioStart();
  resetRun();
  G.state = 'run';
  titleEl.classList.add('hidden');
  // バリアを持っていたら、自動で着ける
  if (bag.shield > 0) { bag.shield--; G.shield = true; saveShop(); }
  updateHud();
  hudEl.classList.remove('hidden');
}

// ================= アイテムを使う =================
function useRocket() {
  if (G.state !== 'run' || bag.rocket <= 0 || G.rocketT > 0) return;
  bag.rocket--; saveShop();
  G.rocketT = settings.rocketTime;
  p.slideT = 0; p.onGround = false; p.vy = 0; p.jumps = 2; p.holding = false;
  sfx.rocket();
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
  bag.magnet--; saveShop();
  G.magnetT = settings.magnetTime;
  sfx.magnet();
  updateHud();
}
// ぶつかった時：バリアがあれば助かる
function hit(o) {
  if (G.shield) {
    G.shield = false; G.safeT = 1.0; G.shake = 0.2;
    if (o) o.broken = true;
    sfx.shieldBreak();
    puff(PX + 30, p.y - 20, 14, 1.5);
    return;
  }
  die();
}

function die() {
  if (G.state !== 'run') return;
  G.state = 'dead';
  G.deadT = 0;
  G.shake = 0.45;
  sfx.crash();
  puff(PX + 13, p.y - 20, 18, 2);
}

function backToTitle() {
  G.state = 'title';
  hudEl.classList.add('hidden');
  G.last = G.score;
  if (G.score > G.best) { G.best = G.score; saveBest(G.best); }
  G.titleLock = 0.6; // 死んだ直後のタップで、すぐ始まらないように
  G.lastRankId = null;
  showTitle();
  const place = rankPlace(G.score);
  if (place) openRankIn(place, G.score);
}

// ================= 操作 =================
function jump() {
  if (G.state !== 'run' || G.rocketT > 0) return;
  if (p.onGround) {
    p.vy = -settings.jumpPower;
    p.onGround = false; p.jumps = 1; p.holding = true; p.holdT = 0;
    p.slideT = 0; p.jumpedAt = G.time;
    sfx.jump();
    puff(PX + 13, GROUND, 5);
  } else if (p.jumps < 2) {
    p.vy = -settings.doubleJumpPower;
    p.jumps = 2; p.holding = true; p.holdT = 0;
    sfx.jump2();
    puff(PX + 13, p.y, 6);
  }
}
function release() { p.holding = false; }
function slide() {
  if (G.state !== 'run' || G.rocketT > 0) return;
  // ジャンプした直後（0.2 秒以内）に下へスワイプしたら、ジャンプを取り消してスライディング
  if (!p.onGround && G.time - p.jumpedAt < 0.2 && p.jumps === 1 && GROUND - p.y < 40) {
    p.y = GROUND; p.vy = 0; p.onGround = true; p.jumps = 0;
  }
  if (p.onGround) {
    if (p.slideT <= 0) sfx.slide();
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
  if (e.code === 'KeyR') useRocket();
  if (e.code === 'KeyM') useMagnet();
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.code === 'ArrowUp') release(); });
window.addEventListener('mousedown', () => { if (G.state === 'title' && G.titleLock <= 0 && !panelOpen()) startRun(); });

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

  for (const d of dust) { d.t += dt; d.x += (d.vx - (G.state === 'run' ? G.speed * 0.3 : 0)) * dt; d.y += d.vy * dt; d.vy += 200 * dt; }
  for (let i = dust.length - 1; i >= 0; i--) if (dust[i].t > dust[i].life) dust.splice(i, 1);

  if (G.state === 'dead') {
    G.deadT += dt;
    p.vy += settings.gravity * dt; p.y = Math.min(p.y + p.vy * dt, H + 80);
    if (G.deadT > 1.0) backToTitle();
    return;
  }
  if (G.state !== 'run') { G.scroll += 60 * dt; return; } // タイトル画面では背景だけゆっくり流す

  // 速くなる
  G.speed = Math.min(settings.maxSpeed, G.speed + settings.speedUp * dt);
  const boostTo = G.rocketT > 0 ? settings.rocketBoost : 1;
  G.boost += (boostTo - G.boost) * Math.min(1, dt * 4);
  const dx = G.speed * G.boost * dt;
  G.dist += dx;
  G.scroll += dx;
  G.score = Math.floor(G.dist / 10) + G.bonus;
  if (G.score >= G.nextPing) { sfx.ping(); G.flash = 0.6; G.nextPing += 100; }
  if (G.safeT > 0) G.safeT -= dt;
  if (G.magnetT > 0) { G.magnetT -= dt; if (G.magnetT <= 0) updateHud(); }

  // 障害物と星を流す・作る
  for (const o of G.obs) o.x -= dx;
  for (const s of G.stars) { s.x -= dx; if (s.taken) s.t += dt; }
  G.spawnX -= dx;
  G.obs = G.obs.filter((o) => o.x + o.w > -60 && !o.broken);
  G.stars = G.stars.filter((s) => s.x > -30 && !(s.taken && s.t > 0.35));
  while (G.spawnX < W + 80) {
    const o = makeObstacle(G.spawnX, G.speed, G.score);
    G.obs.push(o);
    const gap = nextGap(G.speed);
    if (o.kind !== 'plank' && Math.random() < settings.starChance) placeStars(G.spawnX + o.w, gap);
    G.spawnX += o.w + gap;
  }

  // ---- 走る人 ----
  if (p.slideT > 0) p.slideT -= dt;
  p.phase += dt * (8 + G.speed / 45);
  const body = () => ({ x: PX + 13, y: p.y - (p.slideT > 0 ? 13 : 28) });

  // 星を取る（磁石が効いていたら吸い寄せる）
  {
    const c = body();
    for (const s of G.stars) {
      if (s.taken) continue;
      const dxs = c.x - s.x, dys = c.y - s.y, d = Math.hypot(dxs, dys);
      if (G.magnetT > 0 && d < 260 && s.x > c.x - 20) {
        const pull = Math.min(d, 700 * dt);
        s.x += (dxs / d) * pull; s.y += (dys / d) * pull;
      }
      const reachY = p.slideT > 0 ? 18 : 32;
      if (Math.abs(s.x - c.x) < 22 && Math.abs(s.y - c.y) < reachY) {
        s.taken = true; s.t = 0;
        addStars(1); sfx.coin();
      }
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
    else if (o.kind === 'hurdle' || o.kind === 'wall') top = obstacleRects(o).top;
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
      addStars(settings.platformStars);
    }
  } else if (support === null || p.y < support - 1) {
    if (p.onGround && p.vy >= 0) { p.onGround = false; p.jumps = 1; } // 足場から落ちた
  }

  // 走っている時の土ぼこり
  if (p.onGround && Math.random() < dt * 12) puff(PX + 6, p.y, 1, 0.5);

  // ぶつかったか
  const b = playerBox();
  for (const o of G.obs) {
    const r = obstacleRects(o);
    if (!r) continue;
    const onTop = r.top !== null && p.onGround && Math.abs(p.y - r.top) < 1;
    if (onTop) continue;
    if (b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y) {
      if (G.safeT > 0) continue;
      hit(o);
      if (G.state !== 'run') return;
    }
  }
  // 穴に落ちた：バリアがあれば（こわれた直後も）跳ね上がって助かる
  if (p.y > GROUND + 40 && (G.shield || G.safeT > 0)) {
    if (G.shield) hit(null);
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

  drawBackground(G.scroll, night, G.time);
  drawGround(G.scroll, night, G.obs.filter((o) => o.kind === 'pit'));
  for (const o of G.obs) if (o.kind !== 'pit' && o.x < W + 40) drawObstacle(o, night);
  drawStars(G.time);
  if (G.state !== 'title') {
    if (G.rocketT > 0) drawRocketPack(G.time);
    drawRunner(night, G.time);
    if (G.shield || (G.safeT > 0 && G.state === 'run' && G.rocketT <= 0)) drawShield(G.time);
  }

  for (const d of dust) {
    ctx.fillStyle = `rgba(${night > 0.5 ? '180,180,210' : '230,200,160'},${0.6 * (1 - d.t / d.life)})`;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (1 + d.t * 2), 0, Math.PI * 2); ctx.fill();
  }

  // スピード線（速くなると出る）
  const lines = Math.max(night - 0.25, (G.boost - 1) * 0.6);
  if (G.state === 'run' && lines > 0) {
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
    ctx.fillText(`ハイスコア ${Math.max(G.best, G.score)}`, 18, 50 - offsetY + Math.min(offsetY, 30));
  }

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
document.getElementById('startText').textContent = settings.startText;
document.getElementById('howText').textContent = settings.howTo;
document.title = settings.title;
function showTitle() {
  const got = G.last !== null && G.runStars > 0 ? `（★ ${G.runStars} 個ゲット）` : '';
  document.getElementById('lastScore').textContent = G.last === null ? '' : `今回 ${G.last}${got}`;
  document.getElementById('bestScore').textContent = String(G.best);
  updateShopTexts();
  titleEl.classList.remove('hidden');
}

// ================= お店 =================
const ITEMS = [
  { id: 'rocket', icon: '🚀', name: 'ロケット', price: settings.rocketPrice, text: '空を飛んで、すごく先まで進む。走っている時にボタンで使う' },
  { id: 'shield', icon: '🛡️', name: 'バリア', price: settings.shieldPrice, text: '1 回だけぶつかっても平気。スタートした時に自動で着ける' },
  { id: 'magnet', icon: '🧲', name: '磁石', price: settings.magnetPrice, text: '近くの星を吸い寄せる。走っている時にボタンで使う' },
];
const shopEl = document.getElementById('shop');
const cardsEl = document.getElementById('cards');
const shopMsg = document.getElementById('shopMsg');
let shopOpen = false;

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
  bag[it.id]++;
  saveShop();
  sfx.buy();
  shopMsg.textContent = `${it.icon} ${it.name}を買った！`;
  if (card) { card.classList.remove('bought'); void card.offsetWidth; card.classList.add('bought'); }
  updateShopTexts();
}

function updateShopTexts() {
  document.getElementById('titleStars').textContent = String(wallet);
  document.getElementById('shopStars').textContent = String(wallet);
  for (const it of ITEMS) {
    it.card.classList.toggle('cant', wallet < it.price);
    it.card.querySelector('.have').textContent = `持っている：${bag[it.id]} 個`;
  }
  const list = ITEMS.filter((it) => bag[it.id] > 0).map((it) => `${it.icon}×${bag[it.id]}`);
  document.getElementById('bagText').textContent = list.length ? `持ち物　${list.join('　')}` : '';
}

function openShop() { audioStart(); shopOpen = true; shopMsg.textContent = ''; updateShopTexts(); shopEl.classList.remove('hidden'); }
function closeShop() { shopOpen = false; shopEl.classList.add('hidden'); G.titleLock = 0.3; updateShopTexts(); }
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

function panelOpen() { return shopOpen || !rankInEl.classList.contains('hidden') || !rankingEl.classList.contains('hidden'); }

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

// ================= 走っている時の星の数とアイテムのボタン =================
const hudEl = document.getElementById('hud');
const hudStars = document.getElementById('hudStars');
const btnRocket = document.getElementById('btnRocket');
const btnMagnet = document.getElementById('btnMagnet');
itemButton(btnRocket, useRocket);
itemButton(btnMagnet, useMagnet);
function updateHud(got = false) {
  hudStars.textContent = `★ ${wallet}`;
  if (got) { hudStars.classList.remove('got'); void hudStars.offsetWidth; hudStars.classList.add('got'); }
  const set = (btn, n, active) => {
    btn.querySelector('span').textContent = String(n);
    btn.classList.toggle('off', n <= 0 && !active);
    btn.classList.toggle('active', active);
  };
  set(btnRocket, bag.rocket, G.rocketT > 0);
  set(btnMagnet, bag.magnet, G.magnetT > 0);
}

showTitle();

// ================= ループ =================
let lastT = performance.now();
function loop(now) {
  const dt = Math.min((now - lastT) / 1000, 1 / 20);
  lastT = now;
  step(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 確認用：ブラウザのコンソールから様子を見たり、1 コマずつ進めたりできる
window.run = {
  G, p, step, draw, jump, release, slide, startRun, nextGap, makeObstacle, obstacleRects,
  bag, useRocket, useMagnet, buy, ITEMS, openShop, closeShop, ranking, registerRank, openRanking, closeRanking, rankPlace, die,
  get wallet() { return wallet; }, set wallet(v) { wallet = v; saveShop(); updateShopTexts(); },
  get state() { return G.state; }, get speed() { return G.speed; }, get score() { return G.score; },
};
