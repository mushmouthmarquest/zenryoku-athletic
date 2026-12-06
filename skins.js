// 着替え（スキン）：見た目と演出だけ。速さや強さは変わらない。
import { settings } from './settings.js';

// id は保存に使うので変えないこと
export const SKINS = [
  { id: 'normal', name: 'いつものランナー', price: 0, text: '赤いシャツと黄色のはちまき。最初から持っている', jump: 'normal' },
  { id: 'fish', name: '半魚人', price: settings.fishPrice, text: '海から陸に上がった！乾かすために走りたい！', jump: 'bubble' },
  { id: 'ninja', name: '忍者', price: settings.ninjaPrice, text: '音を立てずに走る修行中', jump: 'ninja' },
  { id: 'steam', name: 'スチームマン', price: settings.steamPrice, text: '石炭で超高速で動ける！（速さは変わらないけど）', jump: 'whistle' },
  { id: 'sentinel', name: 'センチネル', price: settings.sentinelPrice, text: '宇宙から来た生命体。この生命体も走るのが好きなようだ', jump: 'synth' },
  { id: 'gold', name: '伝説のランナー', price: settings.goldPrice, text: '全部のメダルを目指す人へ', jump: 'chime' },
  // ひみつのスキン：星では買えない。アイテムを settings.heroUses 回使うと現れる
  { id: 'hero', name: '盾のヒーロー', price: 0, secret: true, text: '稲妻の盾を持つヒーロー。みんなのピンチに走ってくる！', jump: 'shield' },
  // ひみつのスキン：アイテムを押さずに settings.captainScore 点まで走ると現れる
  { id: 'captain', name: '星のキャプテン', price: 0, secret: true, text: '星の国から来た隊長。アイテムに頼らず走りぬいた人だけが会える', jump: 'captain' },
  // ひみつ その 3：夜になるまでに、星をひとつも取りのがさずに走ると現れる
  { id: 'athlete', name: 'アスレチックマン', price: 0, secret: true, text: 'どんなアスレチックも登りきる達人。星はひとつも見のがさない！', jump: 'rope' },
  // 電子機器スキン：ステージに落ちているパソコン・テレビ・レンジを、それぞれ settings.gadgetGoal 個集めると現れる
  { id: 'pc', name: 'パソコンマン', price: 0, secret: true, group: 'gadget', text: '画面の顔で気持ちを伝える。計算は一番速い', jump: 'beep' },
  { id: 'tv', name: 'テレビマン', price: 0, secret: true, group: 'gadget', text: 'アンテナで電波をキャッチ。チャンネルを変えると元気になる', jump: 'channel' },
  { id: 'oven', name: 'レンジマン', price: 0, secret: true, group: 'gadget', text: 'お腹の中はいつもポカポカ。ゴールしたら「チン！」', jump: 'ding' },
  // 魔界ランク：魔界を settings.demonPlays 回遊ぶと現れる
  { id: 'demon', name: '悪魔', price: 0, secret: true, group: 'makai', text: '魔界の主。コウモリの羽で、ちょっとだけ空を泳ぐ', jump: 'demon' },
];
export const skinById = (id) => SKINS.find((s) => s.id === id) || SKINS[0];

// 体の色
const PALETTES = {
  normal: { skin: '#ffd6ad', shirt: '#ff3d3d', pants: '#2b59c3', shoe: '#ffffff', hair: '#3a2416', arm: '#ffd6ad' },
  fish: { skin: '#5fc4a6', shirt: '#2f8f84', pants: '#28507d', shoe: '#4aa88d', hair: null, arm: '#5fc4a6' },
  ninja: { skin: '#ffd6ad', shirt: '#22222e', pants: '#22222e', shoe: '#3a3a48', hair: '#22222e', arm: '#2c2c3a' },
  steam: { skin: '#b9b4a8', shirt: '#c99a3e', pants: '#8a5a2b', shoe: '#3b332d', hair: null, arm: '#a87b35' },
  sentinel: { skin: '#3a2b58', shirt: '#2a1f3d', pants: '#211a33', shoe: '#120d1e', hair: null, arm: '#2f2447' },
  captain: { skin: '#ffd6ad', shirt: '#1f2f6b', pants: '#1a2658', shoe: '#f2c14e', hair: null, arm: '#1f2f6b' },
  hero: { skin: '#ffd6ad', shirt: '#13a36b', pants: '#0e7a52', shoe: '#c9d1dc', hair: '#3a2416', arm: '#13a36b' },
  athlete: { skin: '#ffd6ad', shirt: '#ff7a1a', pants: '#1e1e26', shoe: '#ff7a1a', hair: '#2a1a10', arm: '#ffd6ad' },
  pc: { skin: '#3a4150', shirt: '#7a8494', pants: '#3a4150', shoe: '#2a2f3a', hair: null, arm: '#7a8494' },
  tv: { skin: '#8a5a2e', shirt: '#a8743e', pants: '#5a3a1e', shoe: '#2b2b2b', hair: null, arm: '#a8743e' },
  oven: { skin: '#f2f2f2', shirt: '#e6e8ec', pants: '#9aa0aa', shoe: '#5a606a', hair: null, arm: '#d6d9de' },
  demon: { skin: '#d6303a', shirt: '#3a1a4a', pants: '#1a0a22', shoe: '#0a0508', hair: '#140810', arm: '#d6303a' },
  gold: { skin: '#ffe9a8', shirt: '#f2b705', pants: '#c98a00', shoe: '#fff4c2', hair: '#a86b00', arm: '#ffd45c' },
};

const limb = (ctx, x1, y1, x2, y2, x3, y3, color, w) => {
  ctx.strokeStyle = color; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();
};

// st：{ cx（体の真ん中の x）, y（足の位置）, sliding, air, phase（足の動き）, time, wings（ジャンプ靴） }
export function drawRunnerSkin(ctx, id, st) {
  const skin = PALETTES[id] ? id : 'normal';
  if (skin === 'sentinel') {
    // 少し浮いて走る。後ろに残像
    const hover = st.sliding ? -2 : -5 + Math.sin(st.time * 6) * 1.5;
    for (let i = 2; i >= 1; i--) {
      ctx.save();
      ctx.globalAlpha = 0.16 * (3 - i);
      body(ctx, 'sentinel', { ...st, cx: st.cx - i * 9, y: st.y + hover, phase: st.phase - i * 0.5 }, true);
      ctx.restore();
    }
    body(ctx, 'sentinel', { ...st, y: st.y + hover });
    return;
  }
  body(ctx, skin, st);
}

function body(ctx, skin, st, ghost = false) {
  const P = PALETTES[skin];
  const { cx, y, time } = st;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ghostCol = '#58e1ff';
  const C = ghost ? { skin: ghostCol, shirt: ghostCol, pants: ghostCol, shoe: ghostCol, hair: null, arm: ghostCol } : P;
  const thin = skin === 'sentinel' ? 0.75 : 1;

  if (st.sliding) {
    const hipX = cx - 4, hipY = y - 10;
    if (!ghost && skin === 'ninja') scarf(ctx, hipX - 22, y - 26, time, 1.4);
    if (!ghost && skin === 'hero') cape(ctx, hipX - 14, y - 22, time, 'slide');
    if (!ghost && skin === 'demon') { demonTail(ctx, hipX + 2, hipY, time); demonWings(ctx, hipX - 12, y - 22, time, false); }
    if (!ghost && skin === 'captain') { cape(ctx, hipX - 14, y - 22, time, 'slide', '#f2c14e', 1.5); cape(ctx, hipX - 14, y - 22, time, 'slide', '#1f2f6b', 1.3); }
    limb(ctx, hipX, hipY, hipX + 16, y - 6, hipX + 30, y - 4, C.pants, 6 * thin);
    limb(ctx, hipX, hipY, hipX + 12, y - 2, hipX + 24, y - 1, C.pants, 6 * thin);
    ctx.fillStyle = C.shoe; ctx.fillRect(hipX + 28, y - 8, 6, 6);
    ctx.strokeStyle = C.shirt; ctx.lineWidth = 10 * thin;
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX - 14, y - 22); ctx.stroke();
    limb(ctx, hipX - 10, y - 20, hipX - 20, y - 10, hipX - 24, y - 2, C.arm, 4 * thin);
    if (!ghost) torsoDetail(ctx, skin, hipX, hipY, hipX - 14, y - 22, time);
    head(ctx, skin, C, hipX - 20, y - 28, time, ghost, -0.5);
    if (!ghost && skin === 'hero') heroShield(ctx, hipX + 4, y - 17, time); // 盾を前に突き出す
    return;
  }

  const air = st.air;
  const s = Math.sin(st.phase), c = Math.cos(st.phase);
  const hipX = cx, hipY = y - 24;
  const shoulderY = y - 44;
  if (!ghost && skin === 'ninja') scarf(ctx, hipX - 1, shoulderY - 6, time, 1, !!st.swim);
  if (!ghost && skin === 'steam') smokestack(ctx, hipX - 7, shoulderY);
  if (!ghost && skin === 'hero') cape(ctx, hipX + 2, shoulderY + 1, time, st.swim ? 'swim' : 'run');
  if (!ghost && skin === 'captain') {
    // 長い紺のマント（裏地が金色）
    cape(ctx, hipX + 2, shoulderY + 1, time, st.swim ? 'swim' : 'run', '#f2c14e', 1.55);
    cape(ctx, hipX + 2, shoulderY + 1, time, st.swim ? 'swim' : 'run', '#1f2f6b', 1.4);
  }
  if (!ghost && skin === 'hero' && st.swim) heroShield(ctx, hipX - 7, shoulderY + 12, time); // 泳ぐ時は背中にしょう
  if (!ghost && skin === 'demon') { demonTail(ctx, hipX - 2, hipY + 2, time); demonWings(ctx, hipX - 1, shoulderY + 4, time, st.air); }
  if (!ghost && skin === 'fish') backFin(ctx, hipX - 3, shoulderY + 4, st.swim ? time * 2.5 : time, st.swim ? 2.5 : 1);

  let feet;
  if (st.swim) {
    // 泳ぐ（体ごと横に回して描くので、ここではバタ足だけ。足は後ろへのびる）
    const k = Math.sin(st.phase * 1.6) * 5;
    limb(ctx, hipX, hipY, hipX + k * 0.5, hipY + 11, hipX + k, y - 1, C.pants, 6 * thin);
    limb(ctx, hipX, hipY, hipX - k * 0.5, hipY + 11, hipX - k, y - 1, C.pants, 6 * thin);
    ctx.fillStyle = C.shoe;
    ctx.fillRect(hipX + k - 3, y - 3, 7, 4); ctx.fillRect(hipX - k - 3, y - 3, 7, 4);
    feet = [[hipX + k, y - 2], [hipX - k, y - 2]];
  } else if (air) {
    limb(ctx, hipX, hipY, hipX + 10, hipY + 6, hipX + 4, hipY + 18, C.pants, 6 * thin);
    limb(ctx, hipX, hipY, hipX - 6, hipY + 10, hipX - 14, hipY + 14, C.pants, 6 * thin);
    ctx.fillStyle = C.shoe; ctx.fillRect(hipX + 1, hipY + 16, 7, 4); ctx.fillRect(hipX - 18, hipY + 12, 7, 4);
    feet = [[hipX + 4, hipY + 18], [hipX - 14, hipY + 14]];
  } else {
    const k1 = s * 12, k2 = -s * 12;
    limb(ctx, hipX, hipY, hipX + k1 * 0.7, hipY + 12, hipX + k1 - (s > 0 ? 0 : 6), y - 2 - Math.max(0, c) * 5, C.pants, 6 * thin);
    limb(ctx, hipX, hipY, hipX + k2 * 0.7, hipY + 12, hipX + k2 - (s < 0 ? 0 : 6), y - 2 - Math.max(0, -c) * 5, C.pants, 6 * thin);
    ctx.fillStyle = C.shoe;
    ctx.fillRect(hipX + k1 - 3, y - 4 - Math.max(0, c) * 5, 8, 4);
    ctx.fillRect(hipX + k2 - 3, y - 4 - Math.max(0, -c) * 5, 8, 4);
    feet = [[hipX + k1, y - 3 - Math.max(0, c) * 5], [hipX + k2, y - 3 - Math.max(0, -c) * 5]];
  }
  if (!ghost && skin === 'steam') pistons(ctx, hipX, hipY, s);
  if (!ghost && st.wings) for (const [fx, fy] of feet) wing(ctx, fx - 4, fy - 2, time);

  // 体
  ctx.strokeStyle = C.shirt; ctx.lineWidth = 11 * thin;
  ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX + 4, shoulderY); ctx.stroke();
  if (!ghost) torsoDetail(ctx, skin, hipX, hipY, hipX + 4, shoulderY, time);
  // 腕
  if (st.swim) {
    // 平泳ぎのように、頭の先（回したあとの前）へのばして、かく
    const sw = st.stroke || 0; // 1 → 0：かいた直後ほど大きく開く
    for (const side of [-1, 1]) {
      const open = 6 + sw * 10;
      limb(ctx, hipX + 4, shoulderY + 2, hipX + 4 + side * open, shoulderY - 8, hipX + 4 + side * (open * 0.4), shoulderY - 18 + sw * 8, C.arm, 4 * thin);
    }
    head(ctx, skin, C, hipX + 6, shoulderY - 10, time, ghost, 0);
    return;
  }
  const a = air ? -0.8 : s;
  limb(ctx, hipX + 4, shoulderY + 2, hipX + 4 - a * 10, shoulderY + 12, hipX + 8 - a * 14, shoulderY + 4 + Math.abs(a) * 6, C.arm, 4 * thin);
  limb(ctx, hipX + 4, shoulderY + 2, hipX + 4 + a * 10, shoulderY + 12, hipX + 8 + a * 14, shoulderY + 4 + Math.abs(a) * 6, C.arm, 4 * thin);
  head(ctx, skin, C, hipX + 6, shoulderY - 10, time, ghost, 0);
  if (!ghost && skin === 'hero') heroShield(ctx, hipX + 13, shoulderY + 11 + (air ? -2 : Math.abs(s) * 1.5), time); // 前に構える
}

// 体の模様
function torsoDetail(ctx, skin, x1, y1, x2, y2, time) {
  if (skin === 'fish') {
    // うろこ
    ctx.strokeStyle = 'rgba(190,255,235,.55)'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      ctx.beginPath(); ctx.arc(x - 2, y, 2.6, 0, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 2.5, y + 2, 2.6, 0, Math.PI); ctx.stroke();
    }
  } else if (skin === 'steam') {
    // リベットとボイラーの窓（火が見える）
    ctx.fillStyle = '#6b4a1c';
    for (let i = 0; i < 3; i++) {
      const t = (i + 0.5) / 3;
      ctx.beginPath(); ctx.arc(x1 + (x2 - x1) * t - 3, y1 + (y2 - y1) * t, 1.2, 0, Math.PI * 2); ctx.fill();
    }
    const mx = (x1 + x2) / 2 + 2, my = (y1 + y2) / 2;
    ctx.fillStyle = '#3b2a18'; ctx.beginPath(); ctx.arc(mx, my, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,${140 + Math.round(Math.sin(time * 20) * 40)},40,1)`;
    ctx.beginPath(); ctx.arc(mx, my, 2.3, 0, Math.PI * 2); ctx.fill();
  } else if (skin === 'sentinel') {
    // 光る線
    glowLine(ctx, x1 + 3, y1, x2 + 3, y2, time);
    glowLine(ctx, x1 - 3, y1, x2 - 2, y2 + 4, time + 1);
  } else if (skin === 'ninja') {
    ctx.strokeStyle = '#8a1c1c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x1 - 5, y1 - 2); ctx.lineTo(x1 + 6, y1 - 3); ctx.stroke(); // 帯
  } else if (skin === 'captain') {
    // 金のベルトと、胸の金のライン（星は付けない）
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x1 - 5, y1 - 2); ctx.lineTo(x1 + 6, y1 - 3); ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x2 - 4, y2 + 4); ctx.lineTo(x2 + 4, y2 + 8); ctx.stroke();
  } else if (skin === 'hero') {
    // 銀の胸当てと金のベルト
    ctx.fillStyle = '#c9d1dc';
    ctx.beginPath(); ctx.ellipse(x2 - 1, y2 + 6, 4.5, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x1 - 5, y1 - 2); ctx.lineTo(x1 + 6, y1 - 3); ctx.stroke();
  } else if (skin === 'athlete') {
    // 黒い脇のライン・肩から斜めに巻いたロープ・胸の「A」
    ctx.strokeStyle = '#1e1e26'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1 - 4, y1); ctx.lineTo(x2 - 4, y2 + 2); ctx.stroke();
    ropeLine(ctx, x2 + 4, y2 + 1, x1 - 4, y1 - 3);
    const mx = x2 + 0.5, my = y2 + 6;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(mx - 2.6, my + 3); ctx.lineTo(mx, my - 3); ctx.lineTo(mx + 2.6, my + 3);
    ctx.moveTo(mx - 1.4, my + 0.8); ctx.lineTo(mx + 1.4, my + 0.8); ctx.stroke();
  } else if (skin === 'pc') {
    // 胸のキーボード
    const mx = (x1 + x2) / 2 + 1, my = (y1 + y2) / 2;
    ctx.fillStyle = '#2a2f3a'; ctx.fillRect(mx - 4.5, my - 3, 9, 6);
    ctx.fillStyle = '#c9d1dc';
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) ctx.fillRect(mx - 3.5 + k * 2.6, my - 2 + r * 2.4, 1.6, 1.4);
  } else if (skin === 'tv') {
    // 木目の線とつまみ
    ctx.strokeStyle = '#7a4e24'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x1 - 3, y1 - 4); ctx.lineTo(x2 - 3, y2 + 4); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc((x1 + x2) / 2 + 2, (y1 + y2) / 2, 1.6, 0, Math.PI * 2); ctx.fill();
  } else if (skin === 'oven') {
    // お腹のボタン（ときどき緑に光る）
    const mx = (x1 + x2) / 2 + 2, my = (y1 + y2) / 2;
    ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(mx, my - 2, 1.5, 0, Math.PI * 2); ctx.arc(mx, my + 2.5, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = (time % 1) < 0.5 ? '#7ef0a0' : '#3a8a5a'; ctx.fillRect(mx - 2, my - 7, 4, 2);
  } else if (skin === 'demon') {
    // 紫の服のふちどりと、胸の赤い宝石
    ctx.strokeStyle = '#7a2a8a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x1 - 5, y1 - 2); ctx.lineTo(x1 + 6, y1 - 3); ctx.stroke();
    ctx.save(); ctx.shadowColor = '#ff2030'; ctx.shadowBlur = 6; ctx.fillStyle = '#ff3a4a';
    ctx.beginPath(); ctx.arc(x2, y2 + 6, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (skin === 'gold') {
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath(); ctx.arc((x1 + x2) / 2 + 2, (y1 + y2) / 2, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

function glowLine(ctx, x1, y1, x2, y2, time) {
  ctx.save();
  ctx.strokeStyle = `rgba(88,225,255,${0.7 + Math.sin(time * 5) * 0.3})`;
  ctx.shadowColor = '#58e1ff'; ctx.shadowBlur = 6; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}

// 頭（スキンごとに違う）
function head(ctx, skin, C, x, y, time, ghost, tilt) {
  if (ghost) {
    ctx.fillStyle = C.skin;
    ctx.beginPath(); ctx.ellipse(x, y - 2, 7, 10, 0.2, 0, Math.PI * 2); ctx.fill();
    return;
  }
  switch (skin) {
    case 'fish': {
      // 頭のひれ（ギザギザ）
      ctx.fillStyle = '#ff8a5c';
      ctx.beginPath(); ctx.moveTo(x - 9, y - 4);
      for (let i = 0; i <= 4; i++) ctx.lineTo(x - 8 + i * 4, y - 13 - (i % 2 ? 0 : 4) - Math.sin(time * 10 + i) * 1);
      ctx.lineTo(x + 7, y - 5); ctx.fill();
      ctx.fillStyle = C.skin;
      ctx.beginPath(); ctx.ellipse(x, y, 9.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
      // えらと横のひれ
      ctx.strokeStyle = '#2f8f84'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x - 3, y + 2, 4, -0.6, 0.6); ctx.stroke();
      ctx.fillStyle = '#ff8a5c';
      ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x - 15, y - 5 + Math.sin(time * 12) * 2); ctx.lineTo(x - 14, y + 4); ctx.fill();
      // 大きな丸い目
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 4, y - 1, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#10202a'; ctx.beginPath(); ctx.arc(x + 5, y - 1, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x + 5, y - 2.5, 1, 1);
      // 口
      ctx.strokeStyle = '#1d5a52'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x + 4, y + 4.5); ctx.lineTo(x + 9, y + 4); ctx.stroke();
      break;
    }
    case 'ninja': {
      ctx.fillStyle = C.shirt;
      ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.skin; ctx.fillRect(x - 1, y - 4, 10, 4); // 目のすき間
      ctx.fillStyle = '#111'; ctx.fillRect(x + 4, y - 3, 2, 2);
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2.4; // はちがね
      ctx.beginPath(); ctx.moveTo(x - 8, y - 6); ctx.lineTo(x + 8, y - 6); ctx.stroke();
      ctx.fillStyle = '#c8ccd6'; ctx.fillRect(x + 1, y - 7.5, 5, 3);
      break;
    }
    case 'steam': {
      // 金属の頭とゴーグル
      ctx.fillStyle = C.skin;
      ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a3b2c'; ctx.fillRect(x - 9, y - 4, 18, 4);
      ctx.fillStyle = '#d6a64a';
      ctx.beginPath(); ctx.arc(x + 4.5, y - 2, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8fe3ff';
      ctx.beginPath(); ctx.arc(x + 4.5, y - 2, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x + 4, y - 3.2, 1, 1);
      // 口のグリル
      ctx.fillStyle = '#5b5248';
      for (let i = 0; i < 3; i++) ctx.fillRect(x + 2 + i * 2.2, y + 3, 1.2, 3);
      // シルクハット
      ctx.fillStyle = '#2b2420';
      ctx.fillRect(x - 7, y - 10, 13, 3);
      ctx.fillRect(x - 4.5, y - 19, 8, 10);
      ctx.fillStyle = '#c99a3e'; ctx.fillRect(x - 4.5, y - 12, 8, 2);
      break;
    }
    case 'sentinel': {
      // 細長い頭とひとつ目
      ctx.fillStyle = C.skin;
      ctx.beginPath(); ctx.ellipse(x - 1, y - 3, 7.5, 11, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.shadowColor = '#58e1ff'; ctx.shadowBlur = 10;
      ctx.fillStyle = '#9ff1ff';
      ctx.beginPath(); ctx.ellipse(x + 3, y - 2, 3.4, 2.4, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x + 3.8, y - 2.3, 1, 0, Math.PI * 2); ctx.fill();
      // アンテナ
      ctx.strokeStyle = '#58e1ff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 4, y - 12); ctx.quadraticCurveTo(x - 10, y - 20, x - 6, y - 24); ctx.stroke();
      ctx.fillStyle = `rgba(160,245,255,${0.6 + Math.sin(time * 8) * 0.4})`;
      ctx.beginPath(); ctx.arc(x - 6, y - 24, 1.8, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'captain': {
      // 銀のヘルメット・水色のバイザー・おでこの小さな金の星
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9d1dc';
      ctx.beginPath(); ctx.arc(x - 0.5, y - 1, 9.2, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.fillRect(x - 9.5, y - 2, 4, 8); // 耳当て
      ctx.fillStyle = '#7fd6ff';
      ctx.beginPath(); ctx.roundRect(x - 2, y - 3.5, 11, 4.5, 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(x + 1, y - 3, 3, 1.2);
      ctx.fillStyle = '#f2c14e';
      starShape(ctx, x + 1, y - 7, 2.6);
      ctx.strokeStyle = '#8a4a2a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 3, y + 4.5); ctx.lineTo(x + 6.5, y + 4); ctx.stroke();
      break;
    }
    case 'hero': {
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(x - 1, y - 3, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      // 目元のマスク
      ctx.fillStyle = '#0b5e40';
      ctx.beginPath(); ctx.roundRect(x - 8, y - 4.5, 17, 5, 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x + 2.5, y - 3.5, 4, 2.6);
      ctx.fillStyle = '#222'; ctx.fillRect(x + 4.2, y - 3.2, 1.6, 2);
      // 口（きりっと）
      ctx.strokeStyle = '#8a4a2a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 3, y + 4); ctx.lineTo(x + 6.5, y + 4); ctx.stroke();
      break;
    }
    case 'athlete': {
      // 短い髪と、オレンジのヘッドバンド（後ろに短くなびく）
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(x - 1, y - 3, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillStyle = '#ff7a1a'; ctx.fillRect(x - 8.5, y - 4, 17, 3.2);
      ctx.fillStyle = '#1e1e26'; ctx.fillRect(x - 8.5, y - 3, 17, 1);
      ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 8, y - 3);
      ctx.lineTo(x - 14, y - 5 + Math.sin(time * 20) * 2); ctx.moveTo(x - 8, y - 2);
      ctx.lineTo(x - 13, y + 1 + Math.sin(time * 20 + 1) * 2); ctx.stroke();
      ctx.fillStyle = '#222'; ctx.fillRect(x + 3, y, 2, 2.5);
      // にっと笑う
      ctx.strokeStyle = '#8a4a2a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x + 4.5, y + 3, 2.2, 0.2, Math.PI * 0.8); ctx.stroke();
      break;
    }
    case 'pc': {
      // 頭がモニター。画面の顔は、ときどき表情が変わる
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.roundRect(x - 11, y - 10, 22, 17, 2); ctx.fill();
      ctx.fillStyle = '#4fc3ff'; ctx.fillRect(x - 9, y - 8, 18, 13);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - 9, y - 8, 18, 2);
      const mood = Math.floor(time / 1.5) % 3;
      ctx.fillStyle = '#0d2a4a';
      if (mood === 1) {
        // ^ ^
        ctx.strokeStyle = '#0d2a4a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x - 4, y - 2); ctx.lineTo(x - 2.5, y - 4); ctx.lineTo(x - 1, y - 2);
        ctx.moveTo(x + 2, y - 2); ctx.lineTo(x + 3.5, y - 4); ctx.lineTo(x + 5, y - 2); ctx.stroke();
      } else {
        ctx.fillRect(x - 3.5, y - 4, 2, mood === 2 ? 1 : 3); ctx.fillRect(x + 2.5, y - 4, 2, mood === 2 ? 1 : 3);
      }
      ctx.fillRect(x - 1.5, y + 1, 4, 1.2);
      ctx.fillStyle = C.skin; ctx.fillRect(x - 2, y + 7, 4, 3); // 首（スタンド）
      break;
    }
    case 'tv': {
      // 頭がブラウン管テレビ。アンテナ 2 本、画面に顔と走査線
      ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 1.2;
      const sway = Math.sin(time * 6) * 1.5;
      ctx.beginPath(); ctx.moveTo(x - 1, y - 10); ctx.lineTo(x - 7 + sway, y - 19); ctx.moveTo(x + 1, y - 10); ctx.lineTo(x + 7 + sway, y - 19); ctx.stroke();
      ctx.fillStyle = '#ff3d3d'; ctx.beginPath(); ctx.arc(x - 7 + sway, y - 19, 1.3, 0, Math.PI * 2); ctx.arc(x + 7 + sway, y - 19, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.roundRect(x - 11, y - 10, 23, 18, 3); ctx.fill();
      ctx.fillStyle = '#9fd8c8'; ctx.beginPath(); ctx.roundRect(x - 9, y - 8, 15, 14, 3); ctx.fill();
      ctx.fillStyle = '#1d3a34'; ctx.fillRect(x - 5, y - 4, 2, 2.5); ctx.fillRect(x + 1, y - 4, 2, 2.5);
      ctx.strokeStyle = '#1d3a34'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x - 1, y + 0.5, 2.5, 0.2, Math.PI - 0.2); ctx.stroke();
      // 走査線（下へ流れる）
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - 9, y - 8 + ((time * 20) % 14), 15, 1);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x + 9, y - 4, 1.4, 0, Math.PI * 2); ctx.arc(x + 9, y + 1, 1.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'oven': {
      // 頭が電子レンジ。窓の中に顔、横に時間の数字
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.roundRect(x - 12, y - 9, 25, 17, 2); ctx.fill();
      ctx.fillStyle = '#2c3440'; ctx.fillRect(x - 10, y - 7, 15, 13);
      ctx.fillStyle = `rgba(255,200,90,${0.55 + Math.sin(time * 4) * 0.15})`; ctx.fillRect(x - 9, y - 6, 13, 11);
      ctx.fillStyle = '#3a2410'; ctx.fillRect(x - 6, y - 3, 2, 2.5); ctx.fillRect(x, y - 3, 2, 2.5);
      ctx.fillRect(x - 4, y + 1.5, 5, 1.2);
      ctx.fillStyle = '#2c3440'; ctx.fillRect(x + 6, y - 7, 6, 4);
      ctx.fillStyle = '#7ef0a0'; ctx.fillRect(x + 7, y - 6, 1, 2); ctx.fillRect(x + 9, y - 6, 1, 2); ctx.fillRect(x + 10.5, y - 6, 1, 2);
      ctx.fillStyle = '#9aa0aa'; ctx.beginPath(); ctx.arc(x + 9, y + 0, 1.4, 0, Math.PI * 2); ctx.arc(x + 9, y + 4, 1.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'demon': {
      // 赤い顔・黒いとがった髪・黒い角・光る黄色い目
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(x - 1, y - 3, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 9, y - 3); ctx.lineTo(x - 13, y - 1); ctx.lineTo(x - 8, y + 1); ctx.fill();
      ctx.fillStyle = '#1a1014';
      ctx.beginPath(); ctx.moveTo(x - 5, y - 9); ctx.quadraticCurveTo(x - 9, y - 16, x - 4, y - 19); ctx.lineTo(x - 2, y - 10); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 3, y - 10); ctx.quadraticCurveTo(x + 4, y - 17, x + 9, y - 19); ctx.lineTo(x + 7, y - 8); ctx.fill();
      ctx.save(); ctx.shadowColor = '#ffe040'; ctx.shadowBlur = 6; ctx.fillStyle = '#ffe85a';
      ctx.beginPath(); ctx.moveTo(x + 1.5, y - 2); ctx.lineTo(x + 6, y - 3); ctx.lineTo(x + 5, y - 0.5); ctx.closePath(); ctx.fill();
      ctx.restore();
      // にやり（牙つき）
      ctx.strokeStyle = '#4a0a10'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 2, y + 3.5); ctx.quadraticCurveTo(x + 5, y + 5.5, x + 8, y + 3); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x + 4.5, y + 4.4); ctx.lineTo(x + 5.3, y + 6.5); ctx.lineTo(x + 6, y + 4.4); ctx.fill();
      break;
    }
    case 'gold': {
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(x - 1, y - 3, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      // 王冠
      ctx.fillStyle = '#ffd700';
      ctx.beginPath(); ctx.moveTo(x - 7, y - 9); ctx.lineTo(x - 7, y - 16); ctx.lineTo(x - 3, y - 12); ctx.lineTo(x, y - 18);
      ctx.lineTo(x + 3, y - 12); ctx.lineTo(x + 7, y - 16); ctx.lineTo(x + 7, y - 9); ctx.fill();
      ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); ctx.arc(x, y - 11, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillRect(x + 3, y, 2, 2.5);
      break;
    }
    default: {
      ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.hair; ctx.beginPath(); ctx.arc(x - 1, y - 3, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.fillRect(x - 8, y - 3, 16, 3);
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 8, y - 2);
      ctx.quadraticCurveTo(x - 16, y - 4 + Math.sin(time * 18) * 3, x - 22, y + Math.sin(time * 18 + 1) * 4);
      ctx.stroke();
      ctx.fillStyle = '#222'; ctx.fillRect(x + 3, y, 2, 2.5);
    }
  }
}

// アスレチックマンのロープ（ねじれた模様つき）
function ropeLine(ctx, x1, y1, x2, y2) {
  ctx.strokeStyle = '#c9a36a'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 0.8;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
    ctx.beginPath(); ctx.moveTo(x - 1, y - 1.2); ctx.lineTo(x + 1, y + 1.2); ctx.stroke();
  }
}

// 悪魔のコウモリの羽（パタパタ）と、先のとがったしっぽ
function demonWings(ctx, x, y, time, air) {
  const f = Math.sin(time * (air ? 22 : 12)) * (air ? 7 : 4);
  ctx.fillStyle = '#2a0e30';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x - 8, y - 12 - f); ctx.lineTo(x - 20, y - 10 - f);
  ctx.lineTo(x - 16, y - 4 - f * 0.5); ctx.lineTo(x - 19, y + 1 - f * 0.3); ctx.lineTo(x - 12, y + 1); ctx.lineTo(x - 10, y + 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5a1a60'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 20, y - 10 - f); ctx.moveTo(x, y); ctx.lineTo(x - 19, y + 1 - f * 0.3); ctx.stroke();
}
function demonTail(ctx, x, y, time) {
  const w = Math.sin(time * 8) * 4;
  ctx.strokeStyle = '#b02030'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 12, y + 6 + w, x - 20, y - 2 + w); ctx.stroke();
  ctx.fillStyle = '#b02030';
  ctx.beginPath(); ctx.moveTo(x - 20, y - 6 + w); ctx.lineTo(x - 26, y - 1 + w); ctx.lineTo(x - 19, y + 2 + w); ctx.closePath(); ctx.fill();
}

// 忍者のマフラー（後ろに長くなびく）
function scarf(ctx, x, y, time, len, swim = false) {
  ctx.strokeStyle = '#d62828'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(x, y);
  for (let i = 1; i <= 8; i++) {
    const wave = Math.sin(time * 14 - i * 0.8) * (1 + i * 0.6);
    // 泳ぐ時は体を横に回して描くので、足の方（下）へなびかせる
    if (swim) ctx.lineTo(x - 3 + wave, y + i * 5 * len);
    else ctx.lineTo(x - i * 4.5 * len, y + i * 0.9 + wave);
  }
  ctx.stroke();
}

// スチームマンの煙突
function smokestack(ctx, x, y) {
  // 背中のボイラー（タンク）
  ctx.fillStyle = '#8a6a2e';
  ctx.beginPath(); ctx.roundRect(x - 4, y, 10, 24, 4); ctx.fill();
  ctx.fillStyle = '#c99a3e'; ctx.fillRect(x - 4, y + 6, 10, 2); ctx.fillRect(x - 4, y + 15, 10, 2);
  // 煙突
  ctx.fillStyle = '#5b4a3a'; ctx.fillRect(x - 2, y - 13, 5, 14);
  ctx.fillStyle = '#2b2420'; ctx.fillRect(x - 3.5, y - 16, 8, 4);
}
// 脚のピストン
function pistons(ctx, hipX, hipY, s) {
  ctx.strokeStyle = '#d9d2c3'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(hipX - 2, hipY + 2); ctx.lineTo(hipX + s * 6, hipY + 13); ctx.stroke();
}
// 小さな星の形
function starShape(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}
// 盾のヒーローのマント（後ろに短くなびく）
// color：色 / len：長さの倍率（星のキャプテンは長い）
function cape(ctx, x, y, time, mode, color = '#f2b705', len = 1) {
  const w = Math.sin(time * 16) * 2.5, L = len;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x, y);
  if (mode === 'swim') { ctx.lineTo(x - 8 * L + w, y + 22 * L); ctx.lineTo(x + 2 - w, y + 24 * L); }
  else if (mode === 'slide') { ctx.lineTo(x - 18 * L, y - 4 + w); ctx.lineTo(x - 16 * L, y + 6 - w); }
  else { ctx.lineTo(x - 17 * L, y + 12 * L + w); ctx.lineTo(x - 9 * L, y + 21 * L - w); }
  ctx.closePath(); ctx.fill();
}
// 丸い盾：金のふち・緑の面・オレンジの稲妻。ときどき光が走る
function heroShield(ctx, x, y, time) {
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0e7a52'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath(); ctx.moveTo(x + 1.5, y - 5.5); ctx.lineTo(x - 2.5, y + 0.5); ctx.lineTo(x + 0.3, y + 0.5);
  ctx.lineTo(x - 1.5, y + 5.5); ctx.lineTo(x + 2.8, y - 1); ctx.lineTo(x + 0.2, y - 1); ctx.closePath(); ctx.fill();
  const g = (time * 0.7) % 1; // キラッ
  if (g < 0.25) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, 8.5, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.5;
    const k = -10 + (g / 0.25) * 20;
    ctx.beginPath(); ctx.moveTo(x + k - 4, y + 9); ctx.lineTo(x + k + 4, y - 9); ctx.stroke();
    ctx.restore();
  }
}
// 半魚人の背びれ
function backFin(ctx, x, y, time, flap = 1) {
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9 - (flap - 1) * 2 * (1 + Math.sin(time * 10)), y + 4 + Math.sin(time * 10) * 1.5 * flap); ctx.lineTo(x - 1, y + 14); ctx.fill();
}
// ジャンプ靴の羽
function wing(ctx, x, y, time) {
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  const f = Math.sin(time * 30) * 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 6, y - 7 - f, x - 11, y - 4 - f); ctx.quadraticCurveTo(x - 6, y - 1, x, y + 1); ctx.fill();
}

// 走った跡（スキンごと）。emit({ x, y, vx, vy, life, r, color, g }) で粒を出す
export function skinTrail(id, st, dt, speed, emit) {
  const back = st.cx - 8;
  switch (id) {
    case 'fish':
      if (Math.random() < dt * 14) emit({ x: back + Math.random() * 10, y: st.y - 30 + Math.random() * 20, vx: -30 - Math.random() * 40, vy: 30, life: 0.6, r: 1.6 + Math.random() * 1.4, color: '120,210,255', g: 500 });
      break;
    case 'steam': {
      const rate = 6 + speed / 60;
      if (!st.sliding && Math.random() < dt * rate) emit({ x: st.cx - 6, y: st.y - 60, vx: -40 - speed * 0.25, vy: -50 - Math.random() * 30, life: 0.9, r: 3 + Math.random() * 3, color: '235,235,240', g: -20, grow: 3 });
      if (speed > 550 && Math.random() < dt * 10) emit({ x: st.cx - 6, y: st.y - 59, vx: -60 - Math.random() * 80, vy: -40 - Math.random() * 60, life: 0.4, r: 1.2, color: '255,170,60', g: 300 });
      break;
    }
    case 'sentinel':
      if (Math.random() < dt * 18) emit({ x: back, y: st.y - 10 - Math.random() * 40, vx: -60, vy: 0, life: 0.5, r: 1.2 + Math.random(), color: '88,225,255', g: 0 });
      break;
    case 'captain':
      if (Math.random() < dt * 10) emit({ x: back - 6 + Math.random() * 6, y: st.y - 20 - Math.random() * 30, vx: -70, vy: Math.random() * 20 - 10, life: 0.6, r: 1.3, color: '255,220,110', g: 0, sparkle: true });
      break;
    case 'hero':
      if (!st.swim && Math.random() < dt * 4) emit({ x: st.cx + 12, y: st.y - 34, vx: -60, vy: -10, life: 0.5, r: 1.4, color: '255,236,150', g: 0, sparkle: true });
      break;
    case 'athlete':
      if (st.air && Math.random() < dt * 12) emit({ x: st.cx - 4 + Math.random() * 8, y: st.y - 30 + Math.random() * 10, vx: -50, vy: 10, life: 0.4, r: 1.5, color: '255,255,255', g: 60 });
      break;
    case 'pc':
      // 緑の小さな点（データ）が後ろへ流れる
      if (Math.random() < dt * 12) emit({ x: back, y: st.y - 14 - Math.random() * 40, vx: -80, vy: 0, life: 0.5, r: 1.1, color: '126,240,160', g: 0 });
      break;
    case 'tv':
      // 砂嵐の点
      if (Math.random() < dt * 14) emit({ x: st.cx + (Math.random() - 0.5) * 20, y: st.y - 60 + Math.random() * 14, vx: -50, vy: (Math.random() - 0.5) * 40, life: 0.3, r: 1, color: Math.random() < 0.5 ? '255,255,255' : '120,120,120', g: 0 });
      break;
    case 'oven':
      // 湯気
      if (Math.random() < dt * 6) emit({ x: st.cx - 2, y: st.y - 64, vx: -30, vy: -40, life: 0.8, r: 2, color: '245,245,250', g: -20, grow: 2 });
      break;
    case 'demon':
      if (Math.random() < dt * 10) emit({ x: back + Math.random() * 8, y: st.y - 10 - Math.random() * 40, vx: -50, vy: -30 - Math.random() * 30, life: 0.6, r: 1.4, color: '255,80,40', g: -40 });
      break;
    case 'gold':
      if (Math.random() < dt * 16) emit({ x: back + Math.random() * 16, y: st.y - Math.random() * 56, vx: -40, vy: -20, life: 0.7, r: 1.5, color: '255,230,120', g: 40, sparkle: true });
      break;
  }
}
export const quietFeet = (id) => id === 'ninja' || id === 'sentinel'; // 土ぼこりを出さない
