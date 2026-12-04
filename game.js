/* 御剑斩妖 · Roguelike 割草 · 微信小游戏（原生 Canvas） */
'use strict';
const WX = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const swapRemove = (a, i) => { a[i] = a[a.length - 1]; a.pop(); };
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
const FONT = '"STKaiti","KaiTi","Kaiti SC","Noto Serif CJK SC","Songti SC",serif';

// ===== 平台层 =====
let SYS = null;
if (WX) { try { SYS = wx.getSystemInfoSync(); } catch (e) { SYS = { windowWidth: 375, windowHeight: 667, pixelRatio: 2 }; } }
let DPR = Math.min((WX ? SYS.pixelRatio : window.devicePixelRatio) || 1, 3);
const canvas = WX ? wx.createCanvas() : document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 360, H = 640, TOP = 10, zoom = 1, VW = 360, VH = 640, vigC = null;
function makeCanvas(w, h) {
  const c = WX ? wx.createCanvas() : document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c;
}
function buildVignette() {
  const w = Math.max(2, Math.round(W / 2)), h = Math.max(2, Math.round(H / 2));
  vigC = makeCanvas(w, h); const g = vigC.getContext('2d');
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function resize() {
  if (WX) {
    W = SYS.windowWidth; H = SYS.windowHeight;
    try { TOP = wx.getMenuButtonBoundingClientRect().bottom + 6; } catch (e) { TOP = (SYS.statusBarHeight || 20) + 40; }
  } else { W = window.innerWidth; H = window.innerHeight; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; TOP = 10; }
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  zoom = clamp(Math.min(W, H) / 420, 0.85, 1.5); VW = W / zoom; VH = H / zoom;
  buildVignette();
}
resize();
if (!WX) window.addEventListener('resize', resize);

// ===== 存档 =====
const SAVE_KEY = 'yjzy_save_v1';
const save = { coin: 0, best: 0, bestKills: 0, runs: 0, wins: 0, up: { hp: 0, atk: 0, spd: 0, mag: 0, rev: 0, exp: 0 }, unlocked: { sword: 1, thunder: 1, coin: 1 }, chars: { 0: 1 }, rank: [], mute: false, mapWins: {}, ach: {}, stat: { kills: 0, boss: 0, earned: 0 }, daily: null, tips: {} };
(function loadSave() {
  try {
    let s = WX ? wx.getStorageSync(SAVE_KEY) : localStorage.getItem(SAVE_KEY);
    if (s) { if (typeof s === 'string') s = JSON.parse(s); Object.assign(save.up, s.up || {}); Object.assign(save.unlocked, s.unlocked || {}); Object.assign(save.chars, s.chars || {}); if (Array.isArray(s.rank)) save.rank = s.rank; save.mute = !!s.mute; Object.assign(save.mapWins, s.mapWins || {}); Object.assign(save.ach, s.ach || {}); Object.assign(save.stat, s.stat || {}); save.daily = s.daily || null; Object.assign(save.tips, s.tips || {});
      ['coin', 'best', 'bestKills', 'runs', 'wins'].forEach((k) => { if (typeof s[k] === 'number') save[k] = s[k]; }); }
  } catch (e) {}
})();
function persist() { try { const s = JSON.stringify(save); if (WX) wx.setStorageSync(SAVE_KEY, s); else localStorage.setItem(SAVE_KEY, s); } catch (e) {} }
let lastVib = 0;
function vib(long) { const n = Date.now(); if (n - lastVib < 120) return; lastVib = n; try { if (WX) (long ? wx.vibrateLong : wx.vibrateShort)({}); else if (navigator.vibrate) navigator.vibrate(long ? 60 : 15); } catch (e) {} }
const META = [
  { id: 'hp', name: '强健体魄', ico: '体', desc: '生命上限 +12', max: 8, base: 60 },
  { id: 'atk', name: '灵力灌注', ico: '力', desc: '伤害 +5%', max: 8, base: 80 },
  { id: 'spd', name: '轻身术', ico: '轻', desc: '移动速度 +4%', max: 5, base: 70 },
  { id: 'mag', name: '聚灵诀', ico: '吸', desc: '拾取范围 +15%', max: 5, base: 50 },
  { id: 'exp', name: '悟性', ico: '悟', desc: '经验获取 +8%', max: 5, base: 90 },
  { id: 'rev', name: '护心金丹', ico: '丹', desc: '阵亡时满血复活 1 次', max: 1, base: 600 },
];
const metaCost = (m) => Math.round(m.base * (1 + save.up[m.id] * 0.9));

// ===== 绘图辅助 =====
function ell(g, x, y, rx, ry) { g.save(); g.translate(x, y); g.scale(rx, ry); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.restore(); }
function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function poly(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); }
function grad(g, x0, y0, x1, y1, st) { const o = g.createLinearGradient(x0, y0, x1, y1); st.forEach((s) => o.addColorStop(s[0], s[1])); return o; }
function rgrad(g, x, y, r0, r1, st) { const o = g.createRadialGradient(x, y, r0, x, y, r1); st.forEach((s) => o.addColorStop(s[0], s[1])); return o; }
const SS = 3;
function mk(sz, fn) { const c = makeCanvas(sz * SS, sz * SS); const g = c.getContext('2d'); g.scale(SS, SS); g.translate(sz / 2, sz / 2); g.lineCap = 'round'; g.lineJoin = 'round'; fn(g); return { c, sz, f: null }; }
function flashOf(s) {
  if (!s.f) { const o = makeCanvas(s.c.width, s.c.height); const g = o.getContext('2d'); g.drawImage(s.c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); s.f = o; }
  return s.f;
}
const glowCache = {};
function glowSpr(col) {
  if (!glowCache[col]) { const c = makeCanvas(64, 64); const g = c.getContext('2d'); g.fillStyle = rgrad(g, 32, 32, 0, 32, [[0, '#fff'], [0.22, col], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 64, 64); glowCache[col] = c; }
  return glowCache[col];
}
function drawGlow(x, y, r, col, a) { ctx.globalAlpha = a; ctx.drawImage(glowSpr(col), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }
function dspr(s, x, y, sc, flip, rot, alpha, flash) {
  const w = s.sz * sc;
  if (alpha !== undefined && alpha < 1) ctx.globalAlpha = alpha;
  if (flip || rot) {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(s.c, -w / 2, -w / 2, w, w);
    if (flash) { ctx.globalAlpha = 0.85; ctx.drawImage(flashOf(s), -w / 2, -w / 2, w, w); }
    ctx.restore();
  } else {
    ctx.drawImage(s.c, x - w / 2, y - w / 2, w, w);
    if (flash) { ctx.globalAlpha = 0.85; ctx.drawImage(flashOf(s), x - w / 2, y - w / 2, w, w); }
  }
  ctx.globalAlpha = 1;
}

// ===== 美术：全部由代码绘制 =====
const SPR = {};
function drawWisp(g) {
  g.fillStyle = rgrad(g, 0, 0, 0, 30, [[0, 'rgba(60,240,190,0.5)'], [1, 'rgba(60,240,190,0)']]); g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(0, -24); g.bezierCurveTo(6, -12, 16, -2, 13, 8); g.bezierCurveTo(10, 18, -10, 18, -13, 8); g.bezierCurveTo(-16, -2, -6, -12, 0, -24); g.closePath();
  g.fillStyle = rgrad(g, 0, 6, 1, 18, [[0, '#f2fff9'], [0.5, '#3ee8b8'], [1, '#0f8a78']]); g.fill();
  g.fillStyle = '#06382f'; ell(g, -5, 4, 2.4, 3.6); g.fill(); ell(g, 5, 4, 2.4, 3.6); g.fill();
  g.beginPath(); g.arc(0, 11, 2.5, 0, Math.PI); g.fill();
}
function batWing(g, up) {
  const y = up ? -16 : 6; g.beginPath(); g.moveTo(-3, 0); g.quadraticCurveTo(-14, y - 8, -30, y); g.quadraticCurveTo(-25, y + 5, -23, y + 11);
  g.quadraticCurveTo(-17, y + 5, -13, y + 12); g.quadraticCurveTo(-8, y + 6, -3, 8); g.closePath(); g.fill();
}
function drawBat(g, up) {
  g.fillStyle = rgrad(g, 0, 0, 0, 30, [[0, 'rgba(170,90,255,0.4)'], [1, 'rgba(170,90,255,0)']]); g.beginPath(); g.arc(0, 0, 30, 0, TAU); g.fill();
  g.fillStyle = '#4b2a78'; batWing(g, up); g.save(); g.scale(-1, 1); batWing(g, up); g.restore();
  g.fillStyle = '#2b1646'; ell(g, 0, 2, 8, 10); g.fill();
  poly(g, [-7, -6, -5, -15, -1, -8]); g.fill(); poly(g, [7, -6, 5, -15, 1, -8]); g.fill();
  g.fillStyle = '#ff3030'; ell(g, -3.5, -1, 1.8, 1.8); g.fill(); ell(g, 3.5, -1, 1.8, 1.8); g.fill();
  g.fillStyle = '#fff'; poly(g, [-3, 5, -1, 5, -2, 9]); g.fill(); poly(g, [1, 5, 3, 5, 2, 9]); g.fill();
}
function drawJiangshi(g, o) {
  const robe = o.robe || '#2f4f86', trim = o.trim || '#d4a63a', hat = o.hat || '#1b2233', skin = o.skin || '#a9cf9a';
  g.fillStyle = '#10131a'; g.fillRect(-10, 24, 8, 6); g.fillRect(2, 24, 8, 6);
  g.fillStyle = robe; g.fillRect(-27, -2, 15, 8); g.fillRect(12, -2, 15, 8);
  g.fillStyle = skin; g.fillRect(-31, -1, 6, 6); g.fillRect(25, -1, 6, 6);
  rr(g, -14, -4, 28, 30, 4); g.fillStyle = grad(g, 0, -4, 0, 26, [[0, robe], [1, '#14203a']]); g.fill(); g.strokeStyle = trim; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = trim; g.fillRect(-6, 3, 12, 10); g.fillStyle = '#c8322c'; g.fillRect(-3, 6, 6, 4);
  g.fillStyle = skin; ell(g, 0, -14, 11, 10); g.fill();
  g.fillStyle = o.eye || '#ff4030'; ell(g, -7.5, -13, 1.6, 1.6); g.fill(); ell(g, 7.5, -13, 1.6, 1.6); g.fill();
  g.fillStyle = '#f3d85a'; g.fillRect(-4.5, -27, 9, 21);
  g.strokeStyle = '#c8322c'; g.lineWidth = 1; g.beginPath(); g.moveTo(-2, -23); g.lineTo(2, -23); g.moveTo(0, -23); g.lineTo(0, -10); g.moveTo(-2.5, -18); g.lineTo(2.5, -16); g.moveTo(-2.5, -13); g.lineTo(2.5, -11); g.stroke();
  poly(g, [-12, -22, 12, -22, 9, -37, -9, -37]); g.fillStyle = hat; g.fill(); g.fillRect(-14, -24, 28, 4);
  g.fillStyle = trim; g.fillRect(-9, -31, 18, 2); g.fillStyle = '#c8322c'; g.beginPath(); g.arc(0, -38, 2.6, 0, TAU); g.fill();
}
function drawPaper(g) {
  g.strokeStyle = '#f6efdc'; g.lineWidth = 4; g.beginPath(); g.moveTo(-11, 2); g.lineTo(-22, 12); g.moveTo(11, 2); g.lineTo(22, 12); g.stroke();
  poly(g, [-11, -3, 11, -3, 16, 27, -16, 27]); g.fillStyle = grad(g, 0, -3, 0, 27, [[0, '#e8413a'], [1, '#a31d1d']]); g.fill();
  g.strokeStyle = '#fff3d6'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#f3cf5a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(0, 5 + i * 7, 2, 0, TAU); g.fill(); }
  g.fillStyle = '#17110f'; ell(g, 0, -14, 12, 12); g.fill(); ell(g, -12, -19, 4, 4); g.fill(); ell(g, 12, -19, 4, 4); g.fill();
  g.fillStyle = '#fbf4e2'; ell(g, 0, -11, 10.5, 10.5); g.fill();
  g.fillStyle = '#ef4a3f'; ell(g, -6.5, -6, 3, 2.2); g.fill(); ell(g, 6.5, -6, 3, 2.2); g.fill();
  g.fillStyle = '#111'; ell(g, -3.8, -11, 1.3, 2); g.fill(); ell(g, 3.8, -11, 1.3, 2); g.fill();
  g.fillStyle = '#d6231f'; ell(g, 0, -4, 2, 1.3); g.fill();
}
function drawFox(g, o) {
  const fur = o.fur || '#f08a2a', n = o.tails || 1;
  g.fillStyle = rgrad(g, 0, 0, 0, 46, [[0, 'rgba(200,100,255,0.35)'], [1, 'rgba(200,100,255,0)']]); g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.fill();
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? 0.9 : -1.3 + 2.6 * i / (n - 1);
    g.save(); g.translate(0, 14); g.rotate(a);
    g.fillStyle = fur; ell(g, 0, -22, 7, 22); g.fill(); g.fillStyle = '#fff'; ell(g, 0, -38, 5, 8); g.fill(); g.restore();
  }
  g.fillStyle = fur; ell(g, 0, 14, 12, 13); g.fill(); g.fillStyle = '#fff'; ell(g, 0, 16, 6, 9); g.fill();
  g.fillStyle = fur; poly(g, [-12, -14, -9, -29, -2, -17]); g.fill(); poly(g, [12, -14, 9, -29, 2, -17]); g.fill();
  g.fillStyle = '#ffb0c8'; poly(g, [-10, -16, -9, -25, -5, -18]); g.fill(); poly(g, [10, -16, 9, -25, 5, -18]); g.fill();
  ell(g, 0, -8, 13, 11); g.fillStyle = fur; g.fill();
  g.fillStyle = '#fff'; poly(g, [-13, -4, -3, -1, -11, 6]); g.fill(); poly(g, [13, -4, 3, -1, 11, 6]); g.fill();
  g.fillStyle = '#ffe04a'; ell(g, -5.5, -9, 2.8, 1.8); g.fill(); ell(g, 5.5, -9, 2.8, 1.8); g.fill();
  g.fillStyle = '#000'; g.fillRect(-5.9, -10.5, 0.9, 3); g.fillRect(5, -10.5, 0.9, 3);
  g.beginPath(); g.arc(0, -1, 2, 0, TAU); g.fill();
  g.fillStyle = o.mark || '#ff4fa0'; poly(g, [0, -19, 2.5, -15, 0, -11, -2.5, -15]); g.fill();
}
function drawLion(g) {
  g.fillStyle = '#7d8a84'; rr(g, -20, 16, 14, 12, 4); g.fill(); rr(g, 6, 16, 14, 12, 4); g.fill();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = i % 2 ? '#6f7d77' : '#84928b'; g.beginPath(); g.arc(Math.cos(a) * 19, -2 + Math.sin(a) * 17, 8, 0, TAU); g.fill(); }
  rr(g, -16, -15, 32, 32, 10); g.fillStyle = grad(g, 0, -15, 0, 17, [[0, '#b9c5bf'], [1, '#8c9a93']]); g.fill(); g.strokeStyle = '#55625c'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#3d4743'; g.fillRect(-13, -8, 10, 3); g.fillRect(3, -8, 10, 3);
  for (const s of [-1, 1]) { g.fillStyle = rgrad(g, s * 8, -2, 0, 7, [[0, '#fff'], [0.4, '#ff5040'], [1, 'rgba(255,60,40,0)']]); g.beginPath(); g.arc(s * 8, -2, 7, 0, TAU); g.fill(); }
  rr(g, -5, 2, 10, 7, 3); g.fillStyle = '#6f7d77'; g.fill();
  g.fillStyle = '#262c2a'; g.fillRect(-10, 11, 20, 5); g.fillStyle = '#e9eee9'; for (let i = -8; i <= 6; i += 4) { poly(g, [i, 11, i + 3, 11, i + 1.5, 15]); g.fill(); }
  g.fillStyle = 'rgba(70,140,80,0.5)'; ell(g, -9, -13, 5, 3); g.fill(); ell(g, 10, 12, 4, 2.5); g.fill();
  g.strokeStyle = '#4a5651'; g.lineWidth = 1; g.beginPath(); g.moveTo(8, -14); g.lineTo(5, -8); g.lineTo(9, -4); g.stroke();
}
function drawOx(g, horse, sk, ar) {
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(26, 32); g.lineTo(26, -26); g.stroke();
  g.strokeStyle = '#e0c060'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(21, -20); g.lineTo(21, -32); g.moveTo(26, -22); g.lineTo(26, -36); g.moveTo(31, -20); g.lineTo(31, -32); g.moveTo(21, -20); g.lineTo(31, -20); g.stroke();
  poly(g, [-18, -2, 18, -2, 22, 32, -22, 32]); g.fillStyle = ar; g.fill(); g.strokeStyle = '#d4a63a'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#d4a63a'; ell(g, -19, 0, 8, 5); g.fill(); ell(g, 19, 0, 8, 5); g.fill();
  g.fillStyle = '#8a1f1f'; g.fillRect(-20, 15, 40, 5);
  if (horse) { g.fillStyle = '#c0392b'; for (let i = 0; i < 5; i++) { poly(g, [-3, -32 + i * 6, 6 + i, -28 + i * 6, -3, -26 + i * 6]); g.fill(); } poly(g, [-9, -28, -13, -42, -3, -32]); g.fill(); poly(g, [9, -28, 13, -42, 3, -32]); g.fill(); }
  else { g.strokeStyle = '#efe6c8'; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 11, -26); g.quadraticCurveTo(s * 27, -26, s * 25, -42); g.stroke(); } }
  g.fillStyle = sk; ell(g, 0, -16, 14, horse ? 19 : 15); g.fill();
  ell(g, -16, -20, 5, 3); g.fill(); ell(g, 16, -20, 5, 3); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)'; ell(g, 0, -6, 9, 7); g.fill();
  g.fillStyle = '#111'; ell(g, -3, -6, 1.3, 1.8); g.fill(); ell(g, 3, -6, 1.3, 1.8); g.fill();
  g.strokeStyle = '#e0c060'; g.lineWidth = 1.8; g.beginPath(); g.arc(0, -2, 4, 0.1, Math.PI - 0.1); g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = rgrad(g, s * 7, -17, 0, 6, [[0, '#fff'], [0.4, '#ff3a30'], [1, 'rgba(255,50,40,0)']]); g.beginPath(); g.arc(s * 7, -17, 6, 0, TAU); g.fill(); }
  g.fillStyle = '#fff'; poly(g, [-5, 4, -2, 4, -3.5, 9]); g.fill(); poly(g, [2, 4, 5, 4, 3.5, 9]); g.fill();
}
function drawTree(g) {
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.fillStyle = i % 2 ? '#1f5a38' : '#2a7044'; g.beginPath(); g.arc(Math.cos(a) * 30, -26 + Math.sin(a) * 18, 15, 0, TAU); g.fill(); }
  g.fillStyle = '#2f8a52'; g.beginPath(); g.arc(0, -28, 24, 0, TAU); g.fill();
  g.strokeStyle = '#d6231f'; g.lineWidth = 3; for (const x of [-26, -12, 14, 28]) { g.beginPath(); g.moveTo(x, -22); g.quadraticCurveTo(x + 4, -4, x - 2, 12); g.stroke(); }
  g.beginPath(); g.moveTo(-24, 44); g.quadraticCurveTo(-14, 10, -20, -14); g.lineTo(20, -14); g.quadraticCurveTo(14, 10, 24, 44); g.closePath();
  g.fillStyle = grad(g, -20, 0, 20, 0, [[0, '#4a2f1d'], [0.5, '#7a5233'], [1, '#3d2615']]); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.5; for (const x of [-10, 0, 10]) { g.beginPath(); g.moveTo(x, -10); g.quadraticCurveTo(x + 3, 15, x - 2, 40); g.stroke(); }
  g.strokeStyle = '#5b3a22'; g.lineWidth = 8; g.beginPath(); g.moveTo(-18, 4); g.quadraticCurveTo(-36, 0, -42, -16); g.moveTo(18, 4); g.quadraticCurveTo(36, 0, 42, -16); g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = rgrad(g, s * 8, -2, 0, 9, [[0, '#fff'], [0.4, '#6bff7a'], [1, 'rgba(60,255,100,0)']]); g.beginPath(); g.arc(s * 8, -2, 9, 0, TAU); g.fill(); }
  g.fillStyle = '#1a0d06'; g.beginPath(); g.moveTo(-10, 14); for (let i = 0; i <= 5; i++) g.lineTo(-10 + i * 4, i % 2 ? 22 : 14); g.closePath(); g.fill();
}
function spiral(g, cx, cy, s) { g.beginPath(); for (let i = 0; i < 24; i++) { const r = 1 + i * 0.5, a = i * 0.8 * s; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
function drawTaotie(g) {
  g.fillStyle = rgrad(g, 0, 0, 10, 60, [[0, 'rgba(255,60,40,0.4)'], [1, 'rgba(255,60,40,0)']]); g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.fill();
  g.strokeStyle = '#d4a63a'; g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, -26); g.quadraticCurveTo(s * 42, -30, s * 44, -54); g.stroke(); }
  ell(g, 0, 0, 38, 34); g.fillStyle = grad(g, 0, -34, 0, 34, [[0, '#3b8a78'], [1, '#17463e']]); g.fill(); g.strokeStyle = '#d4a63a'; g.lineWidth = 2.5; g.stroke();
  g.strokeStyle = 'rgba(230,190,80,0.75)'; g.lineWidth = 1.5; spiral(g, -27, 6, 1); spiral(g, 27, 6, -1); spiral(g, 0, -26, 1);
  for (const s of [-1, 1]) {
    g.fillStyle = '#0f2a25'; poly(g, [s * 30, -14, s * 4, -8, s * 4, -18, s * 28, -26]); g.fill();
    g.fillStyle = '#fff7d0'; g.beginPath(); g.arc(s * 16, -6, 8, 0, TAU); g.fill();
    g.fillStyle = '#e0261c'; g.beginPath(); g.arc(s * 16, -6, 4.5, 0, TAU); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(s * 16, -6, 1.8, 0, TAU); g.fill();
  }
  g.fillStyle = '#10332d'; ell(g, 0, 6, 8, 6); g.fill();
  g.fillStyle = '#4a0d0d'; g.beginPath(); g.moveTo(-22, 16); g.quadraticCurveTo(0, 42, 22, 16); g.quadraticCurveTo(0, 26, -22, 16); g.fill();
  g.fillStyle = '#fff3d0'; for (const s of [-1, 1]) { poly(g, [s * 20, 17, s * 12, 19, s * 16, 31]); g.fill(); } poly(g, [-4, 25, 4, 25, 0, 33]); g.fill();
}
function drawIngot(g) {
  g.fillStyle = rgrad(g, 0, 0, 0, 16, [[0, 'rgba(255,210,90,0.5)'], [1, 'rgba(255,210,90,0)']]); g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(-12, 2); g.quadraticCurveTo(-14, -8, -6, -8); g.lineTo(6, -8); g.quadraticCurveTo(14, -8, 12, 2); g.quadraticCurveTo(14, 10, 6, 10); g.lineTo(-6, 10); g.quadraticCurveTo(-14, 10, -12, 2);
  g.fillStyle = grad(g, 0, -8, 0, 10, [[0, '#ffe58a'], [1, '#d49a1c']]); g.fill(); g.strokeStyle = '#8a5a08'; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#fff1b0'; ell(g, 0, -3, 6, 2.5); g.fill();
}
function drawPeach(g) {
  g.fillStyle = rgrad(g, 0, 0, 0, 18, [[0, 'rgba(255,150,170,0.5)'], [1, 'rgba(255,150,170,0)']]); g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(0, 11); g.bezierCurveTo(-16, 2, -11, -12, 0, -7); g.bezierCurveTo(11, -12, 16, 2, 0, 11); g.fillStyle = grad(g, -8, -8, 8, 10, [[0, '#ffe3e8'], [0.5, '#ff9fb2'], [1, '#e8506e']]); g.fill();
  g.fillStyle = '#3fae5a'; g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(8, -16, 14, -8); g.quadraticCurveTo(6, -6, 0, -7); g.fill();
}
function drawChest(g) {
  g.fillStyle = rgrad(g, 0, 0, 0, 26, [[0, 'rgba(255,200,80,0.55)'], [1, 'rgba(255,200,80,0)']]); g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill();
  rr(g, -15, -4, 30, 18, 3); g.fillStyle = '#a3262a'; g.fill(); g.strokeStyle = '#e8c050'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(-15, -4); g.quadraticCurveTo(0, -20, 15, -4); g.closePath(); g.fillStyle = '#c0302f'; g.fill(); g.stroke();
  g.fillStyle = '#e8c050'; g.fillRect(-2, -8, 4, 22); g.fillRect(-15, 3, 30, 2.5); g.beginPath(); g.arc(0, 5, 3, 0, TAU); g.fill();
}
function drawMagnet(g) {
  g.fillStyle = rgrad(g, 0, 0, 0, 18, [[0, 'rgba(90,180,255,0.5)'], [1, 'rgba(90,180,255,0)']]); g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill();
  g.strokeStyle = '#d6332f'; g.lineWidth = 6; g.lineCap = 'butt'; g.beginPath(); g.arc(0, 0, 8, Math.PI, 0); g.lineTo(8, 8); g.moveTo(-8, 0); g.lineTo(-8, 8); g.stroke();
  g.strokeStyle = '#e8eef5'; g.beginPath(); g.moveTo(8, 4); g.lineTo(8, 9); g.moveTo(-8, 4); g.lineTo(-8, 9); g.stroke();
}
function gemSpr(c1, c2, gl) {
  return mk(32, (g) => {
    g.fillStyle = rgrad(g, 0, 0, 0, 16, [[0, gl], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
    poly(g, [0, -10, 7, -1, 0, 10, -7, -1]); g.fillStyle = grad(g, 0, -10, 0, 10, [[0, c1], [1, c2]]); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.7)'; poly(g, [0, -8, 3, -2, 0, -1, -3, -2]); g.fill();
  });
}
function buildSprites() {
  SPR.shadow = mk(40, (g) => { g.save(); g.scale(1, 0.45); g.fillStyle = rgrad(g, 0, 0, 0, 18, [[0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fill(); g.restore(); });
  SPR.p0 = mk(84, (g) => drawPlayer(g, 2)); SPR.p1 = mk(84, (g) => drawPlayer(g, -2));
  SPR.wisp = mk(60, drawWisp); SPR.bat0 = mk(70, (g) => drawBat(g, 0)); SPR.bat1 = mk(70, (g) => drawBat(g, 1));
  SPR.jiangshi = mk(90, (g) => drawJiangshi(g, {})); SPR.paper = mk(80, drawPaper); SPR.fox = mk(100, (g) => drawFox(g, {}));
  SPR.lion = mk(80, drawLion);
  SPR.ox = mk(100, (g) => drawOx(g, false, '#3d5a8a', '#2a3550')); SPR.horse = mk(100, (g) => drawOx(g, true, '#8a5a44', '#4a2a2a'));
  SPR.bossZ = mk(90, (g) => drawJiangshi(g, { robe: '#6a2a8a', trim: '#ffd54a', hat: '#2a1030', skin: '#c8e0b0', eye: '#ff2020' }));
  SPR.bossF = mk(120, (g) => drawFox(g, { tails: 9, fur: '#f4f0ff', mark: '#ff3a8a' }));
  SPR.bossT = mk(120, drawTree); SPR.bossB = mk(130, drawTaotie);
  SPR.sword = mk(72, (g) => {
    g.fillStyle = rgrad(g, 0, 0, 0, 34, [[0, 'rgba(120,220,255,0.35)'], [1, 'rgba(120,220,255,0)']]); g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(0, -32); g.lineTo(4, -24); g.lineTo(3.5, 6); g.lineTo(-3.5, 6); g.lineTo(-4, -24); g.closePath();
    g.fillStyle = grad(g, -4, 0, 4, 0, [[0, '#bfe6ff'], [0.5, '#ffffff'], [1, '#8fc4ee']]); g.fill();
    g.fillStyle = '#d4a63a'; g.fillRect(-8, 6, 16, 3); g.fillStyle = '#6b3a1d'; g.fillRect(-1.8, 9, 3.6, 10); g.fillStyle = '#d9322c'; g.fillRect(-1, 19, 2, 12);
  });
  SPR.coin = mk(28, (g) => {
    g.fillStyle = rgrad(g, 0, 0, 0, 14, [[0, 'rgba(255,210,90,0.5)'], [1, 'rgba(255,210,90,0)']]); g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.fill();
    g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fillStyle = grad(g, -9, -9, 9, 9, [[0, '#fff0a0'], [1, '#c8921a']]); g.fill(); g.strokeStyle = '#8a6a1a'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#3a2a08'; g.fillRect(-2.5, -2.5, 5, 5);
  });
  SPR.ice = mk(40, (g) => {
    g.fillStyle = rgrad(g, 0, 0, 0, 20, [[0, 'rgba(160,230,255,0.6)'], [1, 'rgba(160,230,255,0)']]); g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fill();
    poly(g, [14, 0, 0, -4.5, -12, 0, 0, 4.5]); g.fillStyle = grad(g, -12, 0, 14, 0, [[0, '#6ac8ff'], [1, '#ffffff']]); g.fill();
  });
  SPR.bagua = mk(240, (g) => {
    g.strokeStyle = 'rgba(255,215,110,0.9)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 108, 0, TAU); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 84, 0, TAU); g.stroke();
    g.fillStyle = rgrad(g, 0, 0, 0, 84, [[0, 'rgba(255,200,80,0)'], [1, 'rgba(255,200,80,0.16)']]); g.beginPath(); g.arc(0, 0, 84, 0, TAU); g.fill();
    const tri = [7, 0, 4, 1, 2, 5, 3, 6];
    for (let i = 0; i < 8; i++) {
      g.save(); g.rotate(i * TAU / 8); g.translate(0, -96); g.strokeStyle = '#ffe08a'; g.lineWidth = 3;
      for (let j = 0; j < 3; j++) { const y = (j - 1) * 6; g.beginPath(); if ((tri[i] >> j) & 1) { g.moveTo(-11, y); g.lineTo(11, y); } else { g.moveTo(-11, y); g.lineTo(-2.5, y); g.moveTo(2.5, y); g.lineTo(11, y); } g.stroke(); }
      g.restore();
    }
  });
  SPR.gem0 = gemSpr('#9fd0ff', '#2f6fe0', 'rgba(80,160,255,0.5)'); SPR.gem1 = gemSpr('#b8ffc8', '#25b45a', 'rgba(80,255,140,0.5)'); SPR.gem2 = gemSpr('#ffd0a0', '#e0362a', 'rgba(255,100,60,0.55)');
  SPR.ingot = mk(32, drawIngot); SPR.peach = mk(36, drawPeach); SPR.chest = mk(52, drawChest); SPR.magnet = mk(36, drawMagnet);
}
let groundC = null;
function tileLayer(g, S, pal) {
  const A = (a) => pal.lt.replace(/[\d.]+\)$/, a + ')'), st = pal.style;
  const wrap = (fn) => { for (let dx = -S; dx <= S; dx += S) for (let dy = -S; dy <= S; dy += S) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  if (st === 'brick') {
    const bh = 32, bw = 64;
    for (let r = 0; r < S / bh; r++) for (let c = 0; c < S / bw; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh, v = rnd(0.1, 0.3);
      wrap(() => { rr(g, x + 1.5, y + 1.5, bw - 3, bh - 3, 3); g.fillStyle = A(v.toFixed(2)); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 5, y + 3); g.lineTo(x + bw - 8, y + 3); g.stroke(); });
    }
  } else if (st === 'plank') {
    const pw = 32;
    for (let c = 0; c < S / pw; c++) {
      let y = -rnd(0, 120);
      while (y < S) { const h = rnd(90, 200), x = c * pw, v = rnd(0.1, 0.3), yy = y;
        wrap(() => { rr(g, x + 1, yy + 1, pw - 2, h - 2, 2); g.fillStyle = A(v.toFixed(2)); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2; g.stroke();
          g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1; for (let k = 0; k < 3; k++) { const gx = x + rnd(6, pw - 6); g.beginPath(); g.moveTo(gx, yy + 4); g.lineTo(gx + rnd(-3, 3), yy + h - 4); g.stroke(); } });
        y += h; }
    }
  } else if (st === 'cobble') {
    const C = 48, n = Math.floor(S / C);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = (i + 0.5) * S / n + rnd(-4, 4), y = (j + 0.5) * S / n + rnd(-4, 4), rx = rnd(17, 22), ry = rnd(15, 20), v = rnd(0.1, 0.3);
      wrap(() => { ell(g, x, y, rx, ry); g.fillStyle = grad(g, 0, y - ry, 0, y + ry, [[0, A((v + 0.12).toFixed(2))], [1, A(v.toFixed(2))]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, rx * 0.6, Math.PI * 1.1, Math.PI * 1.7); g.stroke(); });
    }
  } else if (st === 'crack') {
    for (let i = 0; i < 14; i++) {
      let x = Math.random() * S, y = Math.random() * S, a = rnd(0, TAU); const pts = [[x, y]];
      for (let k = 0; k < 9; k++) { a += rnd(-0.7, 0.7); x += Math.cos(a) * rnd(18, 40); y += Math.sin(a) * rnd(18, 40); pts.push([x, y]); }
      wrap(() => { for (const [col, lw] of [['rgba(0,0,0,0.6)', 7], [pal.glow || 'rgba(255,90,40,0.7)', 3], ['rgba(255,240,200,0.5)', 1]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach((p, q) => q ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); } });
    }
  } else if (st === 'meadow') {
    for (let i = 0; i < 160; i++) { const x = Math.random() * S, y = Math.random() * S; wrap(() => { g.strokeStyle = pal.grass; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y - 9); g.moveTo(x, y); g.lineTo(x + 1, y - 11); g.moveTo(x, y); g.lineTo(x + 4, y - 8); g.stroke(); }); }
    for (let i = 0; i < 30; i++) { const x = Math.random() * S, y = Math.random() * S, r = rnd(14, 34); wrap(() => { g.fillStyle = rgrad(g, x, y, 0, r, [[0, A('0.22')], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }); }
  } else stoneLayer(g, S, pal);
}
function liftHex(c, k) { const n = parseInt(c.slice(1), 16); const f = (v) => Math.min(255, Math.round(v * k + 14)); return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')'; }
function buildGround(pal0) {
  const pal = Object.assign({}, pal0, { base: liftHex(pal0.base, 1.9), lt: pal0.lt.replace(/([\d.]+)\)$/, (m, a) => Math.min(0.5, a * 1.5) + ')'), dk: pal0.dk.replace(/([\d.]+)\)$/, (m, a) => (a * 0.55).toFixed(2) + ')') });
  const S = 512, gc = makeCanvas(S, S), g = gc.getContext('2d'); g.lineCap = 'round';
  g.fillStyle = pal.base; g.fillRect(0, 0, S, S); tileLayer(g, S, pal);
  const wrap = (fn) => { for (let dx = -S; dx <= S; dx += S) for (let dy = -S; dy <= S; dy += S) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  for (let i = 0; i < 44; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = rnd(40, 120), lt = Math.random() < 0.5;
    wrap(() => { g.fillStyle = rgrad(g, x, y, 0, r, [[0, lt ? pal.lt : pal.dk], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); });
  }
  g.strokeStyle = pal.cloud; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const x = Math.random() * S, y = Math.random() * S, s = rnd(14, 24);
    wrap(() => { g.beginPath(); g.arc(x, y, s, Math.PI, 0); g.arc(x + s * 1.8, y, s * 0.75, Math.PI, 0); g.arc(x - s * 1.7, y + s * 0.1, s * 0.6, Math.PI, 0); g.moveTo(x - s * 2.3, y + s * 0.1); g.lineTo(x + s * 2.5, y); g.stroke(); }); }
  g.strokeStyle = pal.grass; g.lineWidth = 1.2;
  for (let i = 0; i < 55; i++) { const x = Math.random() * S, y = Math.random() * S; wrap(() => { g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y - 7); g.moveTo(x, y); g.lineTo(x, y - 9); g.moveTo(x, y); g.lineTo(x + 3, y - 7); g.stroke(); }); }
  g.fillStyle = pal.flower;
  for (let i = 0; i < 5; i++) { const x = Math.random() * S, y = Math.random() * S; wrap(() => { for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * TAU / 5) * 2.2, y + Math.sin(k * TAU / 5) * 2.2, 1.8, 0, TAU); g.fill(); } }); }
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 10; i++) { const x = Math.random() * S, y = Math.random() * S, r = rnd(5, 12); wrap(() => { g.save(); g.translate(x, y); g.scale(1.4, 1); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.restore(); g.fill(); }); }
  return gc;
}
const MAPS = [
  { name: '竹林古道', hp: 1, coin: 1, bosses: ['bossZ', 'bossF', 'bossT', 'bossB'], pal: { base: '#15231f', lt: 'rgba(70,110,95,0.2)', dk: 'rgba(4,10,8,0.32)', cloud: 'rgba(210,180,100,0.07)', grass: 'rgba(100,160,110,0.35)', flower: 'rgba(255,160,180,0.45)' } },
  { name: '幽冥鬼域', hp: 1.25, coin: 1.3, need: '通关「竹林古道」解锁', ok: () => save.mapWins[0], bosses: ['bossW', 'bossZ', 'bossF', 'bossN'], pal: { base: '#1a1424', lt: 'rgba(130,70,150,0.22)', dk: 'rgba(6,2,10,0.34)', cloud: 'rgba(190,120,230,0.09)', grass: 'rgba(180,90,210,0.38)', flower: 'rgba(255,50,60,0.6)' } },
  { name: '雪域寒潭', hp: 1.5, coin: 1.6, need: '通关「幽冥鬼域」解锁', ok: () => save.mapWins[1], bosses: ['bossF', 'bossW', 'bossT', 'bossD'], pal: { base: '#1c2a33', lt: 'rgba(190,225,245,0.2)', dk: 'rgba(4,12,18,0.3)', cloud: 'rgba(200,230,255,0.1)', grass: 'rgba(210,240,255,0.42)', flower: 'rgba(255,255,255,0.65)' } },
];
(function () {
  const V = (p, o) => Object.assign({}, p, o), P0 = MAPS[0].pal, P1 = MAPS[1].pal, P2 = MAPS[2].pal;
  MAPS[0].grounds = [P0, V(P0, { style: 'brick', base: '#1b2622', lt: 'rgba(130,160,140,0.22)' }), V(P0, { style: 'meadow', base: '#183423', lt: 'rgba(110,170,100,0.24)' }), V(P0, { style: 'plank', base: '#241a14', lt: 'rgba(180,125,70,0.24)' }), V(P0, { style: 'cobble', base: '#1c2620', lt: 'rgba(120,150,110,0.22)' })];
  MAPS[1].grounds = [P1, V(P1, { style: 'cobble', base: '#1c1228', lt: 'rgba(150,90,170,0.24)' }), V(P1, { style: 'crack', base: '#150c1e', glow: 'rgba(255,60,90,0.75)' }), V(P1, { style: 'brick', base: '#241830', lt: 'rgba(150,100,170,0.22)' })];
  MAPS[2].grounds = [P2, V(P2, { style: 'crack', base: '#18303c', glow: 'rgba(140,230,255,0.8)' }), V(P2, { style: 'brick', base: '#22323c', lt: 'rgba(210,235,250,0.24)' }), V(P2, { style: 'cobble', base: '#243642', lt: 'rgba(200,230,250,0.22)' }), V(P2, { style: 'meadow', base: '#20323a', lt: 'rgba(220,240,255,0.2)' })];
})();
const GROUNDS = {};
function groundOf(i, k) { k = k || 0; const key = i + '_' + k; return GROUNDS[key] || (GROUNDS[key] = buildGround(MAPS[i].grounds[k])); }
function pickGround(i) { return groundOf(i, Math.floor(Math.random() * MAPS[i].grounds.length)); }
buildSprites(); groundC = pickGround(0);

// ===== 数据 =====
const WDEF = {
  sword: { name: '御剑术', ico: '剑', col: '#7fd8ff', desc: ['御剑环绕，飞剑 2 把', '飞剑 +1，伤害提升', '旋转速度 +15%', '飞剑 +1', '伤害 +25%', '飞剑 +1', '旋转速度再提升', '大成：外圈再添 6 把飞剑'] },
  thunder: { name: '五雷符', ico: '雷', col: '#ffe86a', desc: ['天雷落下，劈击 1 处', '雷伤 +30%', '雷击数量 +1', '冷却缩短', '雷电连锁 2 个敌人', '雷击数量 +1', '雷爆范围 +30%', '大成：雷击 +2，连锁 +2'] },
  coin: { name: '五帝钱', ico: '钱', col: '#ffd45a', desc: ['铜钱镖弹射 2 次', '铜钱 +1', '弹射 +1', '伤害 +30%', '铜钱 +1', '弹射 +2', '伤害 +30%', '大成：铜钱 +2，弹射 +2'] },
  fire: { name: '离火丹', ico: '火', col: '#ff8a3a', desc: ['丹火落地爆炸', '爆炸范围 +15%', '留下火海 2 秒', '丹火 +1', '伤害 +30%', '火海持续更久', '丹火 +1', '大成：漫天火雨 +1'] },
  bagua: { name: '八卦阵', ico: '卦', col: '#ffd070', desc: ['八卦阵灼烧并减速', '范围 +10%', '伤害 +30%', '减速增强', '范围 +10%', '伤害 +30%', '灼烧频率提升', '大成：范围伤害大增'] },
  ice: { name: '寒冰针', ico: '冰', col: '#8fdcff', desc: ['放射 6 枚冰针', '冰针 +2', '伤害 +30%', '减速更久', '冰针 +2', '伤害 +30%', '冰针 +2', '大成：冰魄万针'] },
  bell: { name: '镇魂钟', ico: '钟', col: '#f0c860', desc: ['钟声震退敌人', '范围 +15%', '伤害 +30%', '冷却缩短', '范围 +15%', '震后短暂护体', '伤害 +30%', '大成：双重钟声'] },
};
const PDEF = {
  might: { name: '灵力丹', ico: '丹', col: '#ff7a4a', desc: '伤害 +12%' }, speed: { name: '踏云履', ico: '履', col: '#9fe8ff', desc: '移动速度 +8%' },
  hp: { name: '养生玉', ico: '玉', col: '#7fe0a0', desc: '生命上限 +20' }, magnet: { name: '聚灵珠', ico: '珠', col: '#6ab0ff', desc: '拾取范围 +30%' },
  cd: { name: '悟道心得', ico: '悟', col: '#d6a0ff', desc: '冷却 -7%' }, area: { name: '乾坤袋', ico: '乾', col: '#ffd070', desc: '法术范围 +10%' },
  armor: { name: '龙鳞甲', ico: '甲', col: '#c8d4dc', desc: '受到伤害 -1' }, regen: { name: '回春诀', ico: '春', col: '#8ae88a', desc: '每秒回复 +0.5 生命' },
  crit: { name: '天眼通', ico: '眼', col: '#ff9ab0', desc: '暴击率 +6%' },
};
const EVO = { sword: 'might', thunder: 'cd', coin: 'luck', fire: 'area', bagua: 'armor', ice: 'crit', bell: 'hp', ring: 'speed', gourd: 'magnet', rain: 'critd', lotus: 'rage', tal: 'dash', poison: 'regen', flag: 'thorn', pet: 'vamp' };
const WLIST = Object.keys(WDEF), PLIST = Object.keys(PDEF), MAXW = 6, MAXP = 6, WMAX = 8, PMAX = 5;
const BOSSES = [
  { name: '千年尸王', type: 'bossZ', hp: 3000, spd: 62, r: 30, dmg: 18, xp: 150, col: '#e8d060', sc: 1.4, pat: ['charge', 'summon', 'fan'] },
  { name: '九尾妖狐', type: 'bossF', hp: 6000, spd: 78, r: 30, dmg: 16, xp: 250, col: '#ff9ac8', sc: 1.1, pat: ['fan', 'charge', 'ring'] },
  { name: '千年树妖', type: 'bossT', hp: 10000, spd: 46, r: 38, dmg: 20, xp: 400, col: '#6bff7a', sc: 1.2, pat: ['ring', 'summon', 'fan'] },
  { name: '饕餮', type: 'bossB', hp: 17000, spd: 68, r: 42, dmg: 24, xp: 800, col: '#ff5a3a', sc: 1.25, pat: ['charge', 'ring', 'fan', 'summon'], final: true },
];
const BOSS_TIMES = [120, 240, 360, 480]; const BOSS_HPX = 2.0;
const ET = {
  wisp: { name: '鬼火', spr: 'wisp', sc: 0.8, hp: 7, spd: 78, r: 10, dmg: 4, xp: 1, col: '#3ef0c0' },
  bat: { name: '妖蝠', spr: 'bat', sc: 0.75, hp: 5, spd: 125, r: 9, dmg: 3, xp: 1, col: '#b070ff' },
  jiangshi: { name: '僵尸', spr: 'jiangshi', sc: 0.7, hp: 38, spd: 58, r: 14, dmg: 8, xp: 3, col: '#e8d060' },
  paper: { name: '纸人', spr: 'paper', sc: 0.75, hp: 20, spd: 98, r: 12, dmg: 5, xp: 2, col: '#ff5a4a' },
  fox: { name: '狐妖', spr: 'fox', sc: 0.62, hp: 30, spd: 72, r: 13, dmg: 5, xp: 4, col: '#ff9a3a', ranged: true },
  lion: { name: '石狮妖', spr: 'lion', sc: 0.8, hp: 150, spd: 44, r: 19, dmg: 12, xp: 9, col: '#aab6b0' },
  ox: { name: '牛头', spr: 'ox', sc: 0.85, hp: 650, spd: 60, r: 22, dmg: 15, xp: 60, col: '#6aa0ff', elite: true },
  horse: { name: '马面', spr: 'horse', sc: 0.85, hp: 1000, spd: 76, r: 22, dmg: 17, xp: 80, col: '#d08060', elite: true },
};
BOSSES.forEach((b) => { ET[b.type] = { name: b.name, spr: b.type, sc: b.sc, hp: b.hp, spd: b.spd, r: b.r, dmg: b.dmg, xp: b.xp, col: b.col, boss: true, def: b }; });

// ===== 运行状态 =====
let state = 'menu', G = null, P = null, menuT = 0, menuCam = { x: 0, y: 0 };
const needXp = (l) => Math.floor(4 + l * 3.2 + l * l * 0.35);
const pl = (k) => P.pas[k] || 0;
function recalc() {
  P.might = 1 + 0.12 * pl('might') + 0.05 * save.up.atk; if (P.syn && P.syn.all) P.might *= 1.12;
  P.spd = 150 * (1 + 0.08 * pl('speed') + 0.04 * save.up.spd);
  P.maxhp = 120 + 20 * pl('hp') + 12 * save.up.hp;
  P.magnet = 70 * (1 + 0.3 * pl('magnet') + 0.15 * save.up.mag);
  P.cdMul = Math.max(0.4, 1 - 0.07 * pl('cd')); P.area = 1 + 0.1 * pl('area');
  P.armor = pl('armor'); P.regen = 0.5 * pl('regen'); P.crit = 0.05 + 0.06 * pl('crit'); P.expMul = 1 + 0.08 * save.up.exp; applyChar(); applyRelic();
}

// ===== 通用战斗函数 =====
function addText(x, y, s, col, size) { if (G.tx.length < 45) G.tx.push({ x: x + rnd(-6, 6), y, s: String(s), col, size: size || 14, life: 0.7, max: 0.7 }); }
function burst(x, y, col, n, spd) {
  for (let i = 0; i < n && G.pts.length < 450; i++) { const a = rnd(0, TAU), v = rnd(0.3, 1) * (spd || 160), l = rnd(0.25, 0.6);
    G.pts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, s: rnd(5, 11), col }); }
}
function banner(text, sub, col) { G.banner = { text, sub, col: col || '#ffd45a', t: 0, max: 2.4 }; }
function shake(v) { G.shake = Math.max(G.shake, v); }
function hurt(e, dmg, nx, ny, kb) {
  if (e.dead) return;
  if (P.hp < P.maxhp * 0.5) dmg *= 1 + 0.15 * pl('rage'); let crit = false; if (Math.random() < P.crit) { dmg *= 2 + 0.3 * pl('critd'); crit = true; }
  dmg = Math.max(1, Math.round(dmg)); e.hp -= dmg; e.flash = 0.09; sfx('hit');
  if (kb) { const k = e.boss ? 0.08 : e.elite ? 0.35 : 1; e.kx += nx * kb * k; e.ky += ny * kb * k; }
  addText(e.x, e.y - e.r - 4, dmg, crit ? '#ffe04a' : '#ffffff', crit ? 19 : 14);
  if (e.hp <= 0) kill(e);
}
function dropItem(kind, x, y, v) { G.items.push({ kind, x: x + rnd(-8, 8), y: y + rnd(-8, 8), v: v || 0, mag: false, sp: 0, t: rnd(0, 6) }); }
function dropGem(x, y, v) {
  if (G.items.length > 320) { const c = G.items[Math.floor(Math.random() * G.items.length)]; if (c.kind === 'gem') { c.v += v; return; } }
  dropItem('gem', x, y, v);
}
function kill(e) {
  if (e.dead) return; e.dead = true; sfx('kill'); (G.dec = G.dec || []).length < 60 && G.dec.push({ x: e.x, y: e.y + e.r * 0.4, r: e.r * (e.boss ? 3 : 2.2), col: e.col, t0: G.T }); G.kills++; G.streak++; G.streakT = 2.5; G.maxStreak = Math.max(G.maxStreak, G.streak); if (e.boss) G.bossKills++;
  killHooks(e);
  burst(e.x, e.y, e.col, e.boss ? 40 : e.elite ? 18 : 6, e.boss ? 380 : 170);
  if (e.boss || e.elite) G.fx.push({ t: 'ring', x: e.x, y: e.y, r0: 10, r1: e.boss ? 200 : 90, life: 0.5, max: 0.5, col: e.col, w: 4 });
  if (e.xp >= 40) { for (let i = 0; i < Math.min(8, Math.floor(e.xp / 30)); i++) dropGem(e.x, e.y, 20); } else dropGem(e.x, e.y, e.xp);
  const r = Math.random();
  if (e.boss) { dropItem('chest', e.x, e.y); if (e.d.def.final) dropItem('chest', e.x + 30, e.y); for (let i = 0; i < 6; i++) dropItem('coin', e.x, e.y, 10); shake(24); vib(true); G.eb.length = 0; G.boss = null;
    if (e.d.def.final) { G.winT = 2.2; G.enemies.forEach((o) => { if (!o.dead && o !== e) kill(o); }); } }
  else if (e.elite) { dropItem('chest', e.x, e.y); for (let i = 0; i < 3; i++) dropItem('coin', e.x, e.y, 5); shake(10); }
  else { const lk = 1 + 0.5 * pl('luck'); if (r < 0.06 * lk) dropItem('coin', e.x, e.y, 2); else if (r < 0.072 * lk) dropItem('peach', e.x, e.y); else if (r < 0.077 * lk) dropItem('magnet', e.x, e.y); }
}
function hurtPlayer(d) {
  if (P.inv > 0 || P.dead) return;
  d = Math.max(1, Math.round(d - P.armor)); P.hp -= d; sfx('hurt'); showTip('hurt', '受击后有短暂无敌；血量低时去捡蟠桃回血'); P.inv = 0.55; if (pl('thorn')) G.fx.push({ t: 'wave', x: P.x, y: P.y, r: 10, max: 150 + 20 * pl('thorn'), spd: 600, dmg: (30 + 20 * pl('thorn')) * P.might, kb: 400, hit: {}, col: '#ff9a5a' }); shake(10); G.hitFlash = 0.3; vib();
  addText(P.x, P.y - 34, '-' + d, '#ff5a4a', 18); burst(P.x, P.y, '#ff5a4a', 10);
  if (P.hp <= 0) {
    if ((save.up.rev > 0 || P.rel === 'revive') && !P.revived) { P.revived = true; P.hp = P.maxhp; P.inv = 2.5; G.fx.push({ t: 'wave', x: P.x, y: P.y, r: 10, max: 380, spd: 700, dmg: 400, kb: 500, hit: {}, col: '#ffd45a' }); banner('护心金丹', '涅槃重生', '#ffd45a'); shake(20); }
    else { P.dead = true; P.hp = 0; G.deadT = 1.2; shake(20); vib(true); burst(P.x, P.y, '#9fd8ff', 40, 300); }
  }
}
function addXp(v) {
  P.xp += v * P.expMul * (G.ev && G.ev.id === 'moon' ? 2 : 1) * (MAPS[G.map].gim === 'wind' ? 1.25 : 1);
  while (P.xp >= P.need) {
    P.xp -= P.need; P.lv++; P.need = needXp(P.lv); G.pend++; G.luTitle = '境界突破'; sfx('level');
    G.fx.push({ t: 'wave', x: P.x, y: P.y, r: 10, max: 260, spd: 600, dmg: 6, kb: 520, hit: {}, col: '#9fd8ff' }); vib();
  }
}
// ===== 生成 =====
function spawnEnemy(type, x, y) {
  const d = ET[type], T = G.T, sc = d.boss ? 1 : 1 + T / 60 * 0.3 + Math.pow(T / 200, 2) * 0.3;
  const e = { id: ++G.uid, type, d, x, y, hp: d.hp * sc * (d.boss ? 1 + (G.hpm - 1) * 0.6 : G.hpm), mhp: d.hp * sc * (d.boss ? 1 + (G.hpm - 1) * 0.6 : G.hpm), spd: d.spd * rnd(0.92, 1.08), r: d.r, dmg: d.dmg * (0.9 + T / 320) * G.df.dmg, xp: d.xp, col: d.col, boss: !!d.boss, elite: !!d.elite, ranged: !!d.ranged,
    flash: 0, slowT: 0, slowF: 1, kx: 0, ky: 0, t: rnd(0, 10), dead: false, shootT: rnd(1, 2.5), hs: -9, st: 'move', pt: 2, pi: 0, q: [], cur: '', dx: 0, dy: 0 };
  if (d.boss) { const k = BOSS_HPX * (d.def.final ? 1.15 : 1) / Math.max(1, 1 + (MAPS[G.map].hp - 1) * 0.35); e.hp *= k; e.mhp *= k; }
  else { if (MAPS[G.map].gim === 'wind') e.spd *= 1.15; if (!d.elite && T > 120 && Math.random() < Math.min(0.22, (T - 120) / 1300)) applyAffix(e); }
  G.enemies.push(e); return e;
}
function ringPos(dist) { const a = rnd(0, TAU); return [P.x + Math.cos(a) * dist, P.y + Math.sin(a) * dist, a]; }
function pickType(T) {
  const pool = [['wisp', Math.max(2, 10 - T / 40)]];
  if (T > 25) pool.push(['bat', 5]); if (T > 55) pool.push(['jiangshi', 6]); if (T > 95) pool.push(['paper', 5]);
  if (T > 140) pool.push(['fox', 3]); if (T > 200) pool.push(['lion', 2.5]);
  const mx = MAPS[G.map].mix; if (mx) pool.forEach((p) => { p[1] *= mx[p[0]] || 1; }); let tot = 0; pool.forEach((p) => (tot += p[1])); let r = Math.random() * tot;
  for (const p of pool) { r -= p[1]; if (r <= 0) return p[0]; } return 'wisp';
}
function spawnBoss(i) {
  const [x, y] = ringPos(Math.hypot(VW, VH) / 2 + 80); const bt = BOSSBY[MAPS[G.map].bosses[i]], e = spawnEnemy(bt.type, x, y); G.boss = e; G.redFlash = 1; shake(16); vib(true); sfx('roar'); showTip('boss', '妖王出场！留意红色预警，躲开冲撞和弹幕');
  banner(bt.name, '妖王降世', '#ff5a3a');
}
function spawnEvent() {
  const T = G.T; G.evN++;
  if (G.evN % 2) { const t = T > 95 ? 'paper' : 'wisp', n = 16 + Math.floor(T / 12); for (let i = 0; i < n; i++) { const a = i / n * TAU; spawnEnemy(t, P.x + Math.cos(a) * 300, P.y + Math.sin(a) * 300); } banner('纸人围阵', '四面楚歌', '#ff7a5a'); }
  else { const a = rnd(0, TAU), n = 14 + Math.floor(T / 15); for (let i = 0; i < n; i++) { const b = a + rnd(-0.5, 0.5), d = 280 + rnd(0, 60); spawnEnemy('bat', P.x + Math.cos(b) * d, P.y + Math.sin(b) * d); } banner('蝠群来袭', '遮天蔽日', '#c090ff'); }
}
function updateSpawns(dt) {
  const T = G.T;
  if (G.nb < BOSSES.length && T >= BOSS_TIMES[G.nb]) spawnBoss(G.nb++);
  if (T >= G.nElite) { G.nElite += 55; const [x, y] = ringPos(Math.hypot(VW, VH) / 2 + 40); const el = ELITES[G.eliteN++ % ELITES.length]; spawnEnemy(el[0], x, y); banner(el[1], '精英来袭', '#7ab0ff'); }
  if (T >= G.nEvent) { G.nEvent += 42; spawnEvent(); }
  if (G.winT > 0) return;
  const rate = (1.4 + T * 0.05) * (G.boss ? 0.45 : 1) * G.df.rate * (G.ev && G.ev.id === 'moon' ? 1.6 : 1);
  if (G.enemies.length < 320) { G.acc += rate * dt; while (G.acc >= 1) { G.acc--; const [x, y] = ringPos(Math.hypot(VW, VH) / 2 + 30 + rnd(0, 60)); spawnEnemy(pickType(T), x, y); } }
}

// ===== 敌人更新 =====
function ebullet(x, y, a, spd, dmg, col, r) { G.eb.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: r || 7, dmg, life: 6, col: col || '#ff7a3a' }); }
function bossFan(e, n, spread) { const a0 = Math.atan2(P.y - e.y, P.x - e.x); for (let i = 0; i < n; i++) ebullet(e.x, e.y, a0 + (i / (n - 1) - 0.5) * spread, 210, e.dmg * 0.5, e.col); }
function bossRing(e, n, off) { for (let i = 0; i < n; i++) ebullet(e.x, e.y, off + i / n * TAU, 150, e.dmg * 0.5, e.col); }
function bossFire(e) {
  const fin = e.d.def.final;
  switch (e.cur) {
    case 'charge': e.st = 'dash'; e.pt = 0.7; shake(6); return;
    case 'fan': bossFan(e, (fin ? 9 : 7) + (e.enr ? 4 : 0), e.enr ? 1.4 : 1.0); e.q.push({ t: 0.4, k: 'fan' }, { t: 0.8, k: 'fan' }); break;
    case 'ring': bossRing(e, fin ? 26 : 20, 0); e.q.push({ t: 0.5, k: 'ring' }); break;
    case 'spiral': for (let i = 0; i < 18; i++) e.q.push({ t: i * 0.09, k: 'sp', a: i * 0.55 }); break;
    case 'rain': for (let i = 0; i < (fin ? 8 : 6); i++) { const lf = 1.1 + i * 0.12; G.fx.push({ t: 'warn', x: P.x + rnd(-190, 190), y: P.y + rnd(-190, 190), r: 58, life: lf, max: lf, boss: 1, dmg: e.dmg * 0.8 }); } break;
    case 'summon': { const t = { bossZ: 'jiangshi', bossF: 'paper', bossT: 'wisp', bossB: 'lion', bossW: 'jiangshi', bossN: 'lion', bossD: 'wisp' }[e.type]; const n = t === 'wisp' ? 9 : 5; for (let i = 0; i < n; i++) { const a = i / n * TAU; spawnEnemy(t, e.x + Math.cos(a) * 60, e.y + Math.sin(a) * 60); } break; }
  }
  e.st = 'move'; e.pt = e.enr ? 1.5 : 2.2;
}
function bossAI(e, dt, dx, dy, d) {
  if (!e.enr && e.hp < e.mhp * 0.5) { e.enr = 1; e.spd *= 1.25; banner(e.d.name, '妖王暴怒', '#ff3030'); G.redFlash = 1; shake(18); sfx('roar'); bossRing(e, 24, 0); }
  if (e.d.def.final && !e.enr2 && e.hp < e.mhp * 0.2) { e.enr2 = 1; e.spd *= 1.15; banner('垂死挣扎', '妖王狂化', '#ff1010'); G.redFlash = 1; shake(20); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; spawnEnemy('jiangshi', e.x + Math.cos(a) * 70, e.y + Math.sin(a) * 70); } }
  for (let i = e.q.length - 1; i >= 0; i--) { const q = e.q[i]; q.t -= dt; if (q.t <= 0) { if (q.k === 'fan') bossFan(e, e.d.def.final ? 9 : 7, 1.0); else if (q.k === 'sp') { ebullet(e.x, e.y, q.a, 175, e.dmg * 0.45, e.col); ebullet(e.x, e.y, q.a + Math.PI, 175, e.dmg * 0.45, e.col); } else bossRing(e, e.d.def.final ? 26 : 20, 0.12); e.q.splice(i, 1); } }
  e.pt -= dt; const sp = e.spd * (e.slowT > 0 ? e.slowF : 1);
  if (e.st === 'move') {
    e.x += dx / d * sp * dt; e.y += dy / d * sp * dt;
    if (e.pt <= 0) { { const pp = e.d.def.pat; e.cur = (e.enr && e.pi % 3 === 2) ? ['spiral', 'rain'][(e.pi >> 1) & 1] : pp[e.pi % pp.length]; e.pi++; } e.st = 'tele'; e.pt = 0.9; e.dx = dx / d; e.dy = dy / d; }
  } else if (e.st === 'tele') { if (e.cur === 'charge') { e.dx = dx / d; e.dy = dy / d; } if (e.pt <= 0) bossFire(e); }
  else if (e.st === 'dash') { e.x += e.dx * 520 * dt; e.y += e.dy * 520 * dt; if (e.pt <= 0) { e.st = 'move'; e.pt = 2.2; } }
}
const grid = new Map();
function updateEnemies(dt) {
  grid.clear(); const en = G.enemies;
  for (let i = 0; i < en.length; i++) { const e = en[i]; const k = (Math.floor(e.x / 36) + 4096) * 8192 + Math.floor(e.y / 36) + 4096; let c = grid.get(k); if (!c) { c = []; grid.set(k, c); } c.push(e); }
  for (let i = en.length - 1; i >= 0; i--) {
    const e = en[i]; if (e.dead) { swapRemove(en, i); continue; }
    e.t += dt; if (e.flash > 0) e.flash -= dt; if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowF = 1; }
    let dx = P.x - e.x, dy = P.y - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (d > 1000 && !e.boss) { const [x, y] = ringPos(Math.hypot(VW, VH) / 2 + 40); e.x = x; e.y = y; continue; }
    if (e.boss) bossAI(e, dt, dx, dy, d);
    else {
      let sp = e.spd * (e.slowT > 0 ? e.slowF : 1) * (G.ev && G.ev.id === 'moon' ? 1.12 : 1), mx = dx / d, my = dy / d;
      if (e.type === 'jiangshi') { e.hop = Math.max(0, Math.sin(e.t * 4)); sp *= 0.15 + 1.9 * e.hop; }
      else if (e.type === 'bat') { const w = Math.sin(e.t * 5 + e.id) * 0.9, ox = mx; mx = ox - my * w; my = my + ox * w; }
      else if (e.ranged) { if (d < 170) { mx = -mx; my = -my; } else if (d < 240) { const t = mx; mx = -my; my = t; sp *= 0.6; }
        e.shootT -= dt; if (e.shootT <= 0 && d < 420) { e.shootT = 2.6; ebullet(e.x, e.y, Math.atan2(dy, dx), 170, e.dmg + 2, '#ff9a3a'); } }
      e.x += mx * sp * dt; e.y += my * sp * dt;
    }
    if (e.kx || e.ky) { e.x += e.kx * dt; e.y += e.ky * dt; const f = Math.max(0, 1 - 7 * dt); e.kx *= f; e.ky *= f; if (Math.abs(e.kx) + Math.abs(e.ky) < 4) { e.kx = 0; e.ky = 0; } }
    if (!e.boss) {
      const cx = Math.floor(e.x / 36) + 4096, cy = Math.floor(e.y / 36) + 4096; let sx = 0, sy = 0;
      for (let gx = -1; gx <= 1; gx++) for (let gy = -1; gy <= 1; gy++) { const c = grid.get((cx + gx) * 8192 + cy + gy); if (!c) continue;
        for (let j = 0; j < c.length; j++) { const o = c[j]; if (o === e) continue; const ox = e.x - o.x, oy = e.y - o.y, m = e.r + o.r, q = ox * ox + oy * oy; if (q < m * m && q > 0.01) { const l = Math.sqrt(q), f = (m - l) / m; sx += ox / l * f; sy += oy / l * f; } } }
      e.x += sx * 60 * dt; e.y += sy * 60 * dt;
    }
    dx = P.x - e.x; dy = P.y - e.y; const rr = e.r + P.r;
    if (dx * dx + dy * dy < rr * rr) hurtPlayer(e.dmg);
  }
}
function updateBullets(dt) {
  for (let i = G.eb.length - 1; i >= 0; i--) {
    const b = G.eb[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    const dx = b.x - P.x, dy = b.y - P.y, rr = b.r + P.r;
    if (dx * dx + dy * dy < rr * rr) { hurtPlayer(b.dmg); b.life = 0; burst(b.x, b.y, b.col, 4, 90); }
    if (b.life <= 0) swapRemove(G.eb, i);
  }
}
function updateItems(dt) {
  for (let i = G.items.length - 1; i >= 0; i--) {
    const it = G.items[i]; it.t += dt; const dx = P.x - it.x, dy = P.y - it.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2) || 1;
    if ((it.kind === 'gem' || it.kind === 'coin') && (it.mag || d < P.magnet)) { it.mag = true; it.sp += 1500 * dt; const s = 260 + it.sp; it.x += dx / d * s * dt; it.y += dy / d * s * dt; }
    const pr = it.kind === 'chest' ? 30 : 17;
    if (d < pr + P.r * 0.5) {
      if (it.kind === 'gem') { addXp(it.v); sfx('gem'); showTip('gem', '拾取蓝色灵石积累经验，升级后三选一'); } else if (it.kind === 'coin') { sfx('coin'); G.coin += it.v; addText(it.x, it.y - 10, '+' + it.v + '元宝', '#ffd45a', 13); }
      else if (it.kind === 'peach') { P.hp = Math.min(P.maxhp, P.hp + P.maxhp * 0.25); addText(P.x, P.y - 34, '蟠桃回血', '#ff9ab0', 15); burst(P.x, P.y, '#ff9ab0', 14); }
      else if (it.kind === 'magnet') { G.items.forEach((o) => { if (o.kind === 'gem' || o.kind === 'coin') o.mag = true; }); banner('聚灵', '万宝归来', '#6ab0ff'); }
      else if (it.kind === 'chest') { sfx('chest'); showTip('chest', '宝箱带来额外的升级机缘'); G.pend++; G.luTitle = '宝箱机缘'; burst(it.x, it.y, '#ffd45a', 30, 260); vib(true); }
      swapRemove(G.items, i); continue;
    }
    if (d2 > 1600 * 1600) swapRemove(G.items, i);
  }
}
function updateFx(dt) {
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i];
    if (f.t === 'wave') {
      f.r += f.spd * dt;
      for (const e of G.enemies) { if (e.dead || f.hit[e.id]) continue; const dx = e.x - f.x, dy = e.y - f.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d <= f.r + e.r) { f.hit[e.id] = 1; hurt(e, f.dmg, dx / d, dy / d, f.kb); if (f.bell && P.syn && P.syn.ib) { e.slowF = e.boss ? 0.6 : 0.3; e.slowT = 2.5; } } }
      if (f.r >= f.max) swapRemove(G.fx, i);
    } else if (f.t === 'zone') {
      f.life -= dt; f.tick -= dt;
      if (f.tick <= 0) { f.tick = 0.4; for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - f.x, dy = e.y - f.y, rr = f.r + e.r; if (dx * dx + dy * dy < rr * rr) { hurt(e, f.dmg, 0, 0, 0); if (f.slow) { e.slowF = Math.min(e.slowT > 0 ? e.slowF : 1, f.slow); e.slowT = Math.max(e.slowT, 0.6); } } }
        for (let k = 0; k < 3; k++) { const a = rnd(0, TAU), r = rnd(0, f.r); if (G.pts.length < 450) G.pts.push({ x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r, vx: 0, vy: -50, life: 0.5, max: 0.5, s: 9, col: f.pc || '#ff8a3a' }); } }
      if (f.life <= 0) swapRemove(G.fx, i);
    } else { f.life -= dt; if (f.life <= 0) { if (f.t === 'warn') warnStrike(f); swapRemove(G.fx, i); } }
  }
  for (let i = G.pts.length - 1; i >= 0; i--) { const p = G.pts[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; if (p.life <= 0) swapRemove(G.pts, i); }
  for (let i = G.tx.length - 1; i >= 0; i--) { const t = G.tx[i]; t.life -= dt; t.y -= 38 * dt; if (t.life <= 0) swapRemove(G.tx, i); }
}

// ===== 法宝 =====
const nearest = (x, y, maxD, skip) => { let b = null, bd = maxD * maxD; for (const e of G.enemies) { if (e.dead || e === skip) continue; const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y); if (d < bd) { bd = d; b = e; } } return b; };
function bolt(x1, y1, x2, y2, col, life) {
  sfx('thunder');
  const pts = [[x1, y1]], n = 8; for (let i = 1; i < n; i++) pts.push([x1 + (x2 - x1) * i / n + rnd(-14, 14), y1 + (y2 - y1) * i / n + rnd(-6, 6)]); pts.push([x2, y2]);
  G.fx.push({ t: 'bolt', pts, life: life || 0.25, max: life || 0.25, col: col || '#bfe0ff' });
}
const WUPD = {
  sword(w, dt) {
    const lv = w.lv, A = P.area; w.ang += dt * (3 + 0.28 * lv); const n1 = [2, 3, 3, 4, 4, 5, 5, 6][lv - 1], n2 = lv >= 8 ? 6 : 0, dmg = (11 + 4 * lv) * P.might;
    w.pos = w.pos || []; w.pos.length = 0;
    for (const ring of [[n1, 62 * A, w.ang], [n2, 108 * A, -w.ang * 0.8]]) {
      for (let i = 0; i < ring[0]; i++) {
        const a = ring[2] + i * TAU / ring[0], sx = P.x + Math.cos(a) * ring[1], sy = P.y + Math.sin(a) * ring[1]; w.pos.push(sx, sy, a);
        for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - sx, dy = e.y - sy, rr = e.r + 15 * Math.max(1, A * 0.9);
          if (dx * dx + dy * dy < rr * rr && G.T - e.hs > 0.32) { e.hs = G.T; const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, dmg, dx / d, dy / d, 150); burst(e.x, e.y, '#bfe6ff', 2, 120); if (P.syn && P.syn.ts && Math.random() < 0.1) { bolt(e.x, e.y - 300, e.x, e.y, '#fff6a0', 0.25); hurt(e, dmg * 1.5, 0, 0, 0); } } }
      }
    }
  },
  thunder(w, dt) {
    w.t -= dt; if (w.t > 0) return; const lv = w.lv;
    const n = [1, 1, 2, 2, 2, 3, 3, 5][lv - 1], chain = lv >= 8 ? 4 : lv >= 5 ? 2 : 0, R = 48 * (lv >= 7 ? 1.3 : 1) * P.area, dmg = (28 + 9 * lv) * P.might;
    const c = G.enemies.filter((e) => !e.dead && (e.x - P.x) * (e.x - P.x) + (e.y - P.y) * (e.y - P.y) < 400 * 400);
    if (!c.length) { w.t = 0.3; return; } w.t = (1.8 - 0.08 * lv) * P.cdMul * (lv >= 4 ? 0.9 : 1); shuffle(c);
    for (let i = 0; i < n && i < c.length; i++) {
      const t = c[i], tx = t.x, ty = t.y; bolt(tx + rnd(-16, 16), ty - 420, tx, ty, '#fff6a0', 0.3);
      G.fx.push({ t: 'ring', x: tx, y: ty, r0: 6, r1: R, life: 0.3, max: 0.3, col: '#ffe86a', w: 3 }); burst(tx, ty, '#ffe86a', 8, 200);
      for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - tx, dy = e.y - ty, rr = R + e.r; if (dx * dx + dy * dy < rr * rr) hurt(e, dmg, 0, 0, 0); }
      let from = t; const used = [t];
      for (let k = 0; k < chain; k++) { let b = null, bd = 150 * 150; for (const e of G.enemies) { if (e.dead || used.indexOf(e) >= 0) continue; const d = (e.x - from.x) * (e.x - from.x) + (e.y - from.y) * (e.y - from.y); if (d < bd) { bd = d; b = e; } }
        if (!b) break; bolt(from.x, from.y, b.x, b.y, '#9fd0ff', 0.2); hurt(b, dmg * 0.6, 0, 0, 0); used.push(b); from = b; }
    }
    shake(4); vib();
  },
  coin(w, dt) {
    w.t -= dt; if (w.t > 0) return; const lv = w.lv, n = [1, 2, 2, 2, 3, 3, 3, 5][lv - 1], bn = [2, 2, 3, 3, 3, 5, 5, 7][lv - 1], dmg = (14 + 4 * lv) * P.might * (lv >= 7 ? 1.3 : 1) * (lv >= 4 ? 1.3 : 1);
    const c = G.enemies.filter((e) => !e.dead && (e.x - P.x) * (e.x - P.x) + (e.y - P.y) * (e.y - P.y) < 420 * 420).sort((a, b) => (a.x - P.x) * (a.x - P.x) + (a.y - P.y) * (a.y - P.y) - ((b.x - P.x) * (b.x - P.x) + (b.y - P.y) * (b.y - P.y)));
    if (!c.length) { w.t = 0.25; return; } w.t = 1.0 * P.cdMul;
    for (let i = 0; i < n; i++) { const t = c[i % c.length], a = Math.atan2(t.y - P.y, t.x - P.x) + (i >= c.length ? rnd(-0.3, 0.3) : 0);
      G.pj.push({ k: 'coin', x: P.x, y: P.y, vx: Math.cos(a) * 480, vy: Math.sin(a) * 480, r: 9, dmg, life: 2.5, b: bn, last: null, spin: rnd(0, 6) }); }
  },
  fire(w, dt) {
    w.t -= dt; if (w.t > 0) return; const lv = w.lv, n = [1, 1, 1, 2, 2, 2, 3, 4][lv - 1];
    const c = G.enemies.filter((e) => !e.dead && (e.x - P.x) * (e.x - P.x) + (e.y - P.y) * (e.y - P.y) < 380 * 380); shuffle(c); w.t = (2.0 - 0.07 * lv) * P.cdMul;
    for (let i = 0; i < n; i++) { let tx, ty; if (c[i]) { tx = c[i].x; ty = c[i].y; } else { const a = rnd(0, TAU); tx = P.x + Math.cos(a) * 200; ty = P.y + Math.sin(a) * 200; }
      const a = Math.atan2(ty - P.y, tx - P.x), dd = Math.hypot(tx - P.x, ty - P.y);
      G.pj.push({ k: 'fire', x: P.x, y: P.y, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, r: 8, life: dd / 340, lv, R: (52 + (lv >= 2 ? 10 : 0)) * P.area, dmg: (26 + 9 * lv) * P.might }); }
  },
  bagua(w, dt) {
    const lv = w.lv; w.ang += dt * 0.8; w.tick -= dt; w.R = ((88 + 8 * lv) * (lv >= 8 ? 1.25 : 1)) * P.area; const dmg = (5 + 2.2 * lv) * P.might * (lv >= 8 ? 1.5 : 1) * (P.syn && P.syn.fb ? 1.6 : 1), f = 0.78 - 0.05 * lv;
    const tick = w.tick <= 0; if (tick) w.tick = lv >= 7 ? 0.3 : 0.45;
    for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - P.x, dy = e.y - P.y, rr = w.R + e.r * 0.5; if (dx * dx + dy * dy > rr * rr) continue;
      if (e.slowT <= 0 || f < e.slowF) e.slowF = e.boss ? Math.max(f, 0.7) : f; e.slowT = 0.3; if (tick) hurt(e, dmg, 0, 0, 0); }
  },
  ice(w, dt) {
    w.t -= dt; if (w.t > 0) return; const lv = w.lv, n = [6, 8, 8, 10, 10, 12, 12, 16][lv - 1]; w.t = (2.6 - 0.07 * lv) * P.cdMul; const o = rnd(0, TAU);
    if (!nearest(P.x, P.y, 420)) { w.t = 0.4; return; }
    for (let i = 0; i < n; i++) { const a = o + i * TAU / n; G.pj.push({ k: 'ice', x: P.x, y: P.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, r: 9, dmg: (11 + 3 * lv) * P.might * (lv >= 6 ? 1.3 : 1), life: 0.8 * (lv >= 8 ? 1.3 : 1), hit: [], slow: 1.5 + 0.3 * lv, ang: a }); }
  },
  bell(w, dt) {
    w.t -= dt; if (w.pend > 0) { w.pend -= dt; if (w.pend <= 0) WUPD.bell.ring(w); } if (w.t > 0) return; w.t = (4.2 - 0.2 * w.lv) * P.cdMul; WUPD.bell.ring(w); if (w.lv >= 8) w.pend = 0.4;
    if (w.lv >= 6) P.inv = Math.max(P.inv, 1);
  },
};
WUPD.bell.ring = (w) => { G.fx.push({ t: 'wave', x: P.x, y: P.y, r: 10, max: (150 + 15 * w.lv) * P.area, spd: 520, dmg: (18 + 8 * w.lv) * P.might * (w.lv >= 7 ? 1.3 : 1), kb: 420, hit: {}, col: '#f0c860', bell: true }); shake(5); sfx('bell'); };
function updateWeapons(dt) { for (const w of P.weapons) { if (w.tick === undefined) w.tick = 0; if (w.evo) { const m = P.might, c = P.cdMul, a = P.area; P.might *= 1.8; P.cdMul *= 0.7; P.area *= 1.25; WUPD[w.id](w, dt); P.might = m; P.cdMul = c; P.area = a; } else WUPD[w.id](w, dt); } }

function explodeFire(p) {
  const R = p.R; sfx('boom'); G.fx.push({ t: 'ring', x: p.x, y: p.y, r0: 8, r1: R, life: 0.35, max: 0.35, col: '#ff8a3a', w: 5 }); burst(p.x, p.y, '#ffb050', 16, 260); shake(4);
  for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = R + e.r; if (dx * dx + dy * dy < rr * rr) { const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 160); } }
  if (p.lv >= 3) G.fx.push({ t: 'zone', x: p.x, y: p.y, r: R * 0.8, life: 2 + (p.lv >= 6 ? 1.5 : 0), tick: 0.1, dmg: (6 + 2 * p.lv) * P.might });
}
function updateProjectiles(dt) {
  for (let i = G.pj.length - 1; i >= 0; i--) {
    const p = G.pj[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; let rm = false;
    if (p.k === 'ring' || p.k === 'orb' || NEWPJ[p.k]) { if (projSpecial(p, dt)) rm = true; } else if (p.k === 'fire') { if (p.life <= 0) { explodeFire(p); rm = true; } else if (G.pts.length < 450 && Math.random() < 0.7) G.pts.push({ x: p.x, y: p.y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.3, max: 0.3, s: 9, col: '#ff8a3a' }); }
    else {
      for (const e of G.enemies) {
        if (e.dead) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r; if (dx * dx + dy * dy > rr * rr) continue;
        if (p.k === 'coin') {
          if (e === p.last) continue; const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 90); burst(p.x, p.y, '#ffd45a', 4, 140); p.b--; p.last = e;
          const t = p.b >= 0 ? nearest(p.x, p.y, 280, e) : null; if (!t) { rm = true; break; }
          const a = Math.atan2(t.y - p.y, t.x - p.x); p.vx = Math.cos(a) * 480; p.vy = Math.sin(a) * 480; p.life = 2; break;
        } else if (p.k === 'ice') {
          if (p.hit.indexOf(e.id) >= 0) continue; p.hit.push(e.id); const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 40);
          if (e.slowT <= 0 || 0.5 < e.slowF) e.slowF = 0.5; e.slowT = Math.max(e.slowT, p.slow); burst(e.x, e.y, '#bfeaff', 3, 100);
        }
      }
      if (p.life <= 0) rm = true;
    }
    if (rm) swapRemove(G.pj, i);
  }
}
// ===== 升级选择 =====
function ownedW(id) { return P.weapons.find((w) => w.id === id); }
function genChoices() {
  const o = [];
  P.weapons.forEach((w) => { if (w.lv < WMAX) o.push({ kind: 'w', id: w.id, lv: w.lv + 1 }); });
  if (P.weapons.length < MAXW) WLIST.forEach((id) => { if (!ownedW(id)) o.push({ kind: 'w', id, lv: 1 }); });
  Object.keys(P.pas).forEach((id) => { if (P.pas[id] < PMAX) o.push({ kind: 'p', id, lv: P.pas[id] + 1 }); });
  if (Object.keys(P.pas).length < MAXP) PLIST.forEach((id) => { if (!P.pas[id]) o.push({ kind: 'p', id, lv: 1 }); });
  shuffle(o); const r = o.slice(0, 3); const ev = P.weapons.find((w) => w.lv >= WMAX && !w.evo && P.pas[EVO[w.id]] >= 1); if (ev) r[0] = { kind: 'evo', id: ev.id };
  const fb = [{ kind: 'heal' }, { kind: 'gold' }]; for (const f of fb) if (r.length < 3) r.push(f);
  return r.map((c) => {
    if (c.kind === 'w') { const d = WDEF[c.id]; return Object.assign(c, { name: d.name, ico: d.ico, col: d.col, tag: c.lv === 1 ? '新法宝' : 'Lv.' + (c.lv - 1) + ' → Lv.' + c.lv + (c.lv === 8 ? ' 大成' : ''), desc: d.desc[c.lv - 1] }); }
    if (c.kind === 'p') { const d = PDEF[c.id]; return Object.assign(c, { name: d.name, ico: d.ico, col: d.col, tag: c.lv === 1 ? '新功法' : 'Lv.' + (c.lv - 1) + ' → Lv.' + c.lv, desc: d.desc }); }
    if (c.kind === 'evo') { const d = WDEF[c.id]; return Object.assign(c, { name: '极·' + d.name, ico: d.ico, col: '#ffd45a', tag: '进化', desc: '伤害 ×1.8，冷却 -30%，范围 +25%' }); }
    if (c.kind === 'heal') return Object.assign(c, { name: '回春丹', ico: '丹', col: '#6fe08a', tag: '补给', desc: '立即回复 40% 生命' });
    return Object.assign(c, { name: '一袋元宝', ico: '金', col: '#ffd45a', tag: '补给', desc: '获得 80 元宝' });
  });
}
function applyChoice(c) {
  if (c.kind === 'w') { const w = ownedW(c.id); if (w) w.lv++; else P.weapons.push({ id: c.id, lv: 1, t: 0.2, ang: 0 }); }
  else if (c.kind === 'p') { P.pas[c.id] = (P.pas[c.id] || 0) + 1; const old = P.maxhp; recalc(); if (c.id === 'hp') P.hp += P.maxhp - old; }
  else if (c.kind === 'evo') { ownedW(c.id).evo = 1; banner('法宝进化', '极·' + WDEF[c.id].name, '#ffd45a'); shake(14); sfx('ult'); }
  else if (c.kind === 'heal') P.hp = Math.min(P.maxhp, P.hp + P.maxhp * 0.4); else G.coin += 80;
  calcSyn(); recalc(); G.pend--; G.choices = null; state = 'play';
}
// ===== 主更新 =====
const keys = {}; const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const STREAKS = [[30, '势如破竹'], [80, '横扫千军'], [150, '万军取首'], [300, '血洗山河'], [600, '诛仙灭世']];
function moveVec() {
  let ix = 0, iy = 0;
  if (stick.id !== null) { const dx = stick.x - stick.ox, dy = stick.y - stick.oy, l = Math.hypot(dx, dy); if (l > 6) { const m = Math.min(1, l / 50); ix = dx / l * m; iy = dy / l * m; } }
  if (keys.a || keys.arrowleft) ix -= 1; if (keys.d || keys.arrowright) ix += 1; if (keys.w || keys.arrowup) iy -= 1; if (keys.s || keys.arrowdown) iy += 1;
  const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; } return [ix, iy];
}
function update(dt) {
  menuT += dt; bgmUpdate(dt);
  if (state !== 'play' || !G) return;
  G.T += dt; if (G.T > 0.6) showTip('move', '拖动屏幕移动，法宝会自动攻击'); if (G.T > 25) showTip('skill', '右下角「闪」瞬步无敌，「诛」蓄满后清屏');
  if (G.tip) { G.tip.t += dt; if (G.tip.t > G.tip.max) G.tip = null; }
  if (P.dead) { G.deadT -= dt; updateFx(dt); G.shake *= Math.pow(0.001, dt); if (G.deadT <= 0) endRun(false); return; }
  const [ix, iy] = moveVec(); P.moving = ix !== 0 || iy !== 0; if (P.moving) P.fa = Math.atan2(iy, ix); if (P.dashT > 0) { P.dashT -= dt; P.x += P.dvx * dt; P.y += P.dvy * dt; burst(P.x, P.y, '#9fe8ff', 1, 40); } P.dashCd -= dt; P.ult = Math.min(ultNeed(), P.ult + dt * 0.5); P.x += ix * P.spd * dt; P.y += iy * P.spd * dt; if (ix) P.flip = ix < 0; if (P.moving) P.step += dt;
  P.hp = Math.min(P.maxhp, P.hp + P.regen * dt); P.inv -= dt; G.hint -= dt; G.hitFlash -= dt; G.redFlash -= dt;
  if (G.streakT > 0) { G.streakT -= dt; if (G.streakT <= 0) { G.streak = 0; G.sShown = 0; } }
  if (G.sShown < STREAKS.length && G.streak >= STREAKS[G.sShown][0]) { banner(STREAKS[G.sShown][1], '连斩 ' + G.streak, '#ffb03a'); G.sShown++; }
  updateSpawns(dt); updateEvents(dt); updateMapGimmick(dt); updateWeapons(dt); updateProjectiles(dt); updateEnemies(dt); updateBullets(dt); updateItems(dt); updateFx(dt);
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.max) G.banner = null; }
  G.cam.x += (P.x - VW / 2 - G.cam.x) * Math.min(1, dt * 10); G.cam.y += (P.y - VH / 2 - G.cam.y) * Math.min(1, dt * 10); G.shake *= Math.pow(0.001, dt);
  if (G.winT > 0) { G.winT -= dt; if (G.winT <= 0) { endRun(true); return; } }
  if (G.pend > 0 && !G.choices && G.winT <= 0) { G.choices = genChoices(); state = 'levelup'; }
}

// ===== 渲染：世界 =====
function drawGround(cx, cy) {
  const S = 512, x0 = Math.floor(cx / S), x1 = Math.floor((cx + VW) / S), y0 = Math.floor(cy / S), y1 = Math.floor((cy + VH) / S);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) ctx.drawImage(groundC, x * S, y * S, S + 0.6, S + 0.6);
}
function worldTransform(cx, cy) { ctx.setTransform(DPR * zoom, 0, 0, DPR * zoom, -cx * DPR * zoom, -cy * DPR * zoom); }
function drawEnemy(e, cx, cy) {
  if (e.x < cx - 80 || e.x > cx + VW + 80 || e.y < cy - 80 || e.y > cy + VH + 80) return;
  const d = e.d; let s = SPR[d.spr], y = e.y, flip = P.x < e.x;
  if (e.type === 'bat') s = SPR[Math.floor(e.t * 10) % 2 ? 'bat1' : 'bat0']; else if (e.type === 'wisp') y += Math.sin(e.t * 6) * 3; else if (e.type === 'jiangshi') y -= (e.hop || 0) * 8;
  const m3 = M3[d.spr]; if (m3) { const fr = e.type === 'jiangshi' ? Math.floor(((e.t * 4 / TAU) % 1) * 4) % 4 : Math.floor(e.t * Math.max(3, e.spd / 14)) % 4; s = spr3(d.spr, faceDir(Math.atan2(P.y - e.y, P.x - e.x)), fr); flip = false; y = e.y; }
  dspr(SPR.shadow, e.x, e.y + e.r * 0.8, e.r / 14 * 1.3, false, 0, 0.9);
  if (e.aff) { ctx.globalCompositeOperation = 'lighter'; drawGlow(e.x, e.y, e.r * 2.3, e.affCol, 0.5 + 0.2 * Math.sin(e.t * 6)); ctx.globalCompositeOperation = 'source-over'; }
  if (e.boss && e.enr) { ctx.globalCompositeOperation = 'lighter'; drawGlow(e.x, e.y, e.r * 2.6, '#ff2a1a', 0.35 + 0.15 * Math.sin(e.t * 8)); ctx.globalCompositeOperation = 'source-over'; }
  if (e.boss && e.st === 'tele') {
    const k = 1 - e.pt / 0.9; ctx.globalCompositeOperation = 'lighter';
    if (e.cur === 'charge') { ctx.strokeStyle = 'rgba(255,60,40,' + (0.25 + 0.4 * k) + ')'; ctx.lineWidth = e.r * 1.6; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.dx * 360, e.y + e.dy * 360); ctx.stroke(); }
    else drawGlow(e.x, e.y, e.r * (1.5 + k * 1.5), e.col, 0.5 * k + 0.2);
    ctx.globalCompositeOperation = 'source-over';
  }
  let sc = (m3 && m3.sc) || d.sc; if (e.boss) sc *= 1 + Math.sin(e.t * 3) * 0.03;
  dspr(s, e.x, y - e.r * 0.3, sc, flip, 0, 1, e.flash > 0);
  if ((e.elite || e.aff === 'tough') && !e.boss) { const w = 44; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - w / 2, e.y - e.r - 20, w, 5); ctx.fillStyle = '#e8453a'; ctx.fillRect(e.x - w / 2, e.y - e.r - 20, w * Math.max(0, e.hp / e.mhp), 5); }
}
function renderWorld() {
  const sx = (Math.random() - 0.5) * G.shake, sy = (Math.random() - 0.5) * G.shake, cx = G.cam.x + sx, cy = G.cam.y + sy;
  worldTransform(cx, cy); drawGround(cx, cy);
  drawDecals();
  const sw = ownedW('sword'), bg = ownedW('bagua');
  if (bg) { ctx.globalCompositeOperation = 'lighter'; dspr(SPR.bagua, P.x, P.y + 6, bg.R / 108, false, bg.ang, 0.7); ctx.globalCompositeOperation = 'source-over'; }
  for (const f of G.fx) if (f.t === 'zone') { ctx.globalCompositeOperation = 'lighter'; drawGlow(f.x, f.y, f.r * 1.3, f.col || '#ff6a2a', Math.min(0.6, f.life) * 0.9); ctx.globalCompositeOperation = 'source-over'; }
  for (const it of G.items) {
    const bob = Math.sin(it.t * 4) * 2;
    if (it.kind === 'gem') dspr(SPR['gem' + (it.v < 4 ? 0 : it.v < 15 ? 1 : 2)], it.x, it.y + bob, it.v < 4 ? 0.6 : 0.8);
    else if (it.kind === 'coin') dspr(SPR.ingot, it.x, it.y + bob, 0.7); else if (it.kind === 'peach') dspr(SPR.peach, it.x, it.y + bob, 0.8);
    else if (it.kind === 'magnet') dspr(SPR.magnet, it.x, it.y + bob, 0.8); else dspr(SPR.chest, it.x, it.y + bob, 0.85);
  }
  G.enemies.sort((a, b) => a.y - b.y); for (const e of G.enemies) if (!e.dead) drawEnemy(e, cx, cy);
  if (!P.dead) {
    const blink = P.inv > 0 && Math.floor(P.inv * 20) % 2 === 0; dspr(SPR.shadow, P.x, P.y + 20, 1.1, false, 0, 0.9);
    const bob = P.moving ? Math.abs(Math.sin(P.step * 12)) * -3 : Math.sin(menuT * 3) * 1.2;
    dspr(spr3('hero' + P.ch, faceDir(P.fa), P.moving ? Math.floor(P.step * 7) % 4 : 0), P.x, P.y + bob - 9, 0.68, false, 0, blink ? 0.45 : 1);
  }
  drawFxBack(sw);
  ctx.globalCompositeOperation = 'lighter';
  if (sw && sw.pos) for (let i = 0; i < sw.pos.length; i += 3) { const x = sw.pos[i], y = sw.pos[i + 1], a = sw.pos[i + 2]; drawGlow(x, y, 20, '#6ac8ff', 0.5); }
  ctx.globalCompositeOperation = 'source-over';
  if (sw && sw.pos) for (let i = 0; i < sw.pos.length; i += 3) dspr(SPR.sword, sw.pos[i], sw.pos[i + 1], 0.75, false, sw.pos[i + 2] + Math.PI / 2 * 0 + (sw.lv >= 0 ? Math.PI / 2 : 0));
  drawExtras();
  for (const p of G.pj) {
    if (p.k === 'coin') { ctx.save(); ctx.translate(p.x, p.y); ctx.scale(Math.abs(Math.cos(G.T * 14 + p.spin)) * 0.8 + 0.2, 1); ctx.drawImage(SPR.coin.c, -14 * 0.9, -14 * 0.9, 25.2, 25.2); ctx.restore(); }
    else if (p.k === 'ice') dspr(SPR.ice, p.x, p.y, 1, false, p.ang);
    else if (NEWPJ[p.k]) NEWDRAW[p.k](p);
    else if (p.k === 'ring') { ctx.globalCompositeOperation = 'lighter'; drawGlow(p.x, p.y, 30, '#ff8a3a', 0.7); ctx.globalCompositeOperation = 'source-over'; dspr(SPR.ring, p.x, p.y, 0.9, false, p.spin); }
    else if (p.k === 'orb') { ctx.globalCompositeOperation = 'lighter'; drawGlow(p.x, p.y, 28, '#b060ff', 0.9); drawGlow(p.x, p.y, 11, '#ffffff', 1); ctx.globalCompositeOperation = 'source-over'; }
    else { ctx.globalCompositeOperation = 'lighter'; drawGlow(p.x, p.y, 26, '#ff7a2a', 0.9); drawGlow(p.x, p.y, 12, '#ffe0a0', 1); ctx.globalCompositeOperation = 'source-over'; }
  }
  for (const b of G.eb) { ctx.globalCompositeOperation = 'lighter'; drawGlow(b.x, b.y, b.r * 3.2, b.col, 0.9); drawGlow(b.x, b.y, b.r * 1.3, '#ffffff', 1); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalCompositeOperation = 'lighter';
  for (const f of G.fx) {
    if (f.t === 'ring') { const k = 1 - f.life / f.max; ctx.strokeStyle = f.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = f.w * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * Math.sqrt(k), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    else if (f.t === 'wave') { const a = Math.max(0, 1 - f.r / f.max); ctx.globalAlpha = a; ctx.strokeStyle = f.col; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = f.col; ctx.globalAlpha = a * 0.12; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    else if (f.t === 'warn') { const k = 1 - f.life / f.max; ctx.fillStyle = 'rgba(255,50,40,' + (0.12 + 0.3 * k) + ')'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(255,120,90,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - 0.35 * k), 0, TAU); ctx.stroke(); }
    else if (f.t === 'bolt') { const a = f.life / f.max; ctx.globalAlpha = a; ctx.lineJoin = 'round'; for (const pass of [[9, f.col], [3, '#ffffff']]) { ctx.lineWidth = pass[0]; ctx.strokeStyle = pass[1]; ctx.beginPath(); ctx.moveTo(f.pts[0][0], f.pts[0][1]); for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i][0], f.pts[i][1]); ctx.stroke(); } ctx.globalAlpha = 1; }
  }
  for (const p of G.pts) { const k = p.life / p.max; const r = p.s * (0.4 + k); ctx.globalAlpha = Math.min(1, k * 1.4); ctx.drawImage(glowSpr(p.col), p.x - r, p.y - r, r * 2, r * 2); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const t of G.tx) { const k = t.life / t.max; ctx.globalAlpha = Math.min(1, k * 2); ctx.font = 'bold ' + t.size * (1 + (1 - k) * 0.2) + 'px ' + FONT; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(t.s, t.x, t.y); ctx.fillStyle = t.col; ctx.fillText(t.s, t.x, t.y); }
  ctx.globalAlpha = 1;
}

// ===== 渲染：UI =====
let buttons = [];
function mmss(t) { t = Math.floor(t); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function drawHUD() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); const y0 = TOP;
  if (G.hitFlash > 0) { ctx.fillStyle = 'rgba(255,40,30,' + G.hitFlash * 0.5 + ')'; ctx.fillRect(0, 0, W, H); }
  if (G.redFlash > 0) { ctx.fillStyle = 'rgba(255,40,30,' + Math.min(0.35, G.redFlash * 0.3) + ')'; ctx.fillRect(0, 0, W, H); }
  if (P.hp / P.maxhp < 0.3 && !P.dead) { ctx.globalAlpha = 0.25 + 0.15 * Math.sin(menuT * 8); ctx.fillStyle = '#c00'; ctx.fillRect(0, 0, W, 6); ctx.fillRect(0, H - 6, W, 6); ctx.globalAlpha = 1; }
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, y0 + 24, W, 8); ctx.fillStyle = grad(ctx, 0, 0, W, 0, [[0, '#2a8be0'], [1, '#7be0ff']]); ctx.fillRect(0, y0 + 24, W * P.xp / P.need, 8);
  txt('Lv.' + P.lv, 10, y0 + 10, 17, '#ffe9a8', 'left', '#000'); txt(mmss(G.T), W / 2, y0 + 10, 20, '#fff', 'center', '#000');
  const bw = Math.min(150, W * 0.4); ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, 10, y0 + 38, bw, 12, 6); ctx.fill();
  ctx.fillStyle = grad(ctx, 0, y0 + 38, 0, y0 + 50, [[0, '#ff6a5a'], [1, '#b81c20']]); rr(ctx, 10, y0 + 38, Math.max(8, bw * P.hp / P.maxhp), 12, 6); ctx.fill();
  txt(Math.ceil(P.hp) + '/' + P.maxhp, 10 + bw / 2, y0 + 45, 10, '#fff', 'center');
  txt('斩 ' + G.kills, 10, y0 + 62, 14, '#d8e6ee', 'left', '#000'); txt('元宝 ' + G.coin, 10 + 70, y0 + 62, 14, '#ffd45a', 'left', '#000');
  let ix = 10; const iy = y0 + 84;
  P.weapons.forEach((w) => { icon(ix + 12, iy, 12, WDEF[w.id].ico, WDEF[w.id].col); txt(w.evo ? '★' : w.lv, ix + 22, iy + 10, 10, w.evo ? '#ffd45a' : '#fff', 'center', '#000'); ix += 28; });
  ix = 10; Object.keys(P.pas).forEach((k) => { icon(ix + 10, iy + 26, 10, PDEF[k].ico, PDEF[k].col); txt(P.pas[k], ix + 18, iy + 34, 9, '#fff', 'center', '#000'); ix += 24; });
  button(W - 46, y0 + 40, 36, 36, 'Ⅱ', () => { state = 'pause'; }, { size: 16 }); drawSkillBtns();
  if (G.streak >= 5) { const k = G.streakT > 2.2 ? 1 + (G.streakT - 2.2) * 0.8 : 1; txt('连斩 ' + G.streak, W - 12, y0 + 98, 22 * k, '#ffb03a', 'right', '#000'); }
  if (G.boss && !G.boss.dead) { const b = G.boss, w = W - 60; ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, 30, y0 + 124, w, 12, 6); ctx.fill(); ctx.fillStyle = grad(ctx, 0, 0, w, 0, [[0, '#b81c20'], [1, '#ff6a3a']]); rr(ctx, 30, y0 + 124, Math.max(8, w * b.hp / b.mhp), 12, 6); ctx.fill(); txt(b.d.name, W / 2, y0 + 114, 15, '#ffd0a0', 'center', '#000'); }
  if (G.ev && G.ev.id === 'moon') { ctx.fillStyle = 'rgba(150,0,0,' + (0.14 + 0.05 * Math.sin(menuT * 3)) + ')'; ctx.fillRect(0, 0, W, H); }
  if (G.ev && G.ev.dur) txt(G.ev.name + '  ' + Math.ceil(G.ev.dur - G.ev.t) + '秒', W / 2, y0 + 46, 14, G.ev.col, 'center', '#000');
  if (G.tip) { const k = G.tip.t / G.tip.max, a = Math.min(1, k * 8, (1 - k) * 4), tw = Math.min(W - 30, 360); ctx.globalAlpha = a; panel((W - tw) / 2, H - 250, tw, 46, '#6ab0ff', 0.9); txt(G.tip.text, W / 2, H - 227, 14, '#e8f4ff', 'center'); ctx.globalAlpha = 1; }
  if (G.banner) { const b = G.banner, k = b.t / b.max, a = k < 0.1 ? k / 0.1 : k > 0.75 ? (1 - k) / 0.25 : 1, sc = 1 + Math.max(0, 0.25 - b.t) * 2; ctx.globalAlpha = a;
    txt(b.text, W / 2, H * 0.3, Math.min(W * 0.13, 56) * sc, b.col, 'center', '#2a0a0a'); txt(b.sub, W / 2, H * 0.3 + Math.min(W * 0.1, 40), 16, '#fff', 'center', '#000'); ctx.globalAlpha = 1; }
  if (G.hint > 0 && G.T < 8) { ctx.globalAlpha = Math.min(1, G.hint); txt('拖动屏幕 · 御剑前行（自动攻击）', W / 2, H * 0.72, 17, '#fff', 'center', '#000'); ctx.globalAlpha = 1; }
  if (stick.id !== null && state === 'play') { ctx.globalAlpha = 0.35; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, TAU); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(stick.x, stick.y, 20, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
}
function drawMenuBG() {
  menuCam.x += 0.3; menuCam.y += 0.12; worldTransform(menuCam.x, menuCam.y); drawGround(menuCam.x, menuCam.y);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); drawMist(sel.map, menuCam.x, menuCam.y); drawPetals(sel.map);
  ctx.globalCompositeOperation = 'lighter'; dspr(SPR.sword, W / 2, H * 0.3, Math.min(W, H) / 72 * 0.9, false, Math.sin(menuT * 0.5) * 0.15 + 0.4, 0.22); ctx.globalCompositeOperation = 'source-over';
}
function title(y) {
  const s = Math.min(W * 0.17, 72); ctx.save(); ctx.translate(W / 2 - s * 2.3, y); ctx.rotate(-0.1); rr(ctx, -s * 0.55, -s * 0.55, s * 1.1, s * 1.1, 6); ctx.fillStyle = '#c0282c'; ctx.fill(); txt('斩', 0, 2, s * 0.8, '#ffe9d0', 'center'); ctx.restore();
  txt('御剑斩妖', W / 2 + s * 0.4, y, s, '#f4d98a', 'center', '#3a0c0c'); txt('一人 · 一剑 · 横扫万妖', W / 2, y + s * 0.8, Math.max(13, s * 0.25), '#cfe0e8', 'center', '#000');
}
function drawShop() {
  txt('洞府 · 强化', W / 2, TOP + 24, 26, '#f4d98a', 'center', '#000'); txt('元宝 ' + save.coin, W / 2, TOP + 56, 17, '#ffd45a', 'center', '#000');
  const rh = clamp((H - TOP - 160) / META.length, 52, 70), pw = Math.min(W - 24, 440), px = (W - pw) / 2; let y = TOP + 76;
  META.forEach((m) => { const lv = save.up[m.id], maxed = lv >= m.max, cost = metaCost(m); panel(px, y, pw, rh - 6, '#8a6a2a', 0.85); icon(px + 28, y + (rh - 6) / 2, 18, m.ico, '#ffd070');
    txt(m.name + '  Lv.' + lv + '/' + m.max, px + 56, y + 17, 15, '#fff'); txt(m.desc, px + 56, y + 38, 12, '#a8bcc6');
    button(px + pw - 92, y + 8, 82, rh - 22, maxed ? '已满' : cost + '元宝', () => { if (!maxed && save.coin >= cost) { save.coin -= cost; save.up[m.id]++; persist(); } }, { dis: maxed || save.coin < cost, size: 13 }); y += rh; });
  button((W - 140) / 2, H - 64, 140, 44, '返回', () => { state = 'menu'; }, { c1: '#4a5a66', c2: '#222c34', size: 18 });
}

function drawLevelUp() {
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(0, 0, W, H);
  txt(G.luTitle || '境界突破', W / 2, TOP + 52, 32, '#f4d98a', 'center', '#3a0c0c'); txt('择一而修', W / 2, TOP + 84, 15, '#cfe0e8', 'center', '#000');
  const ch = G.choices || [], cw = Math.min(W - 28, 420), x = (W - cw) / 2, ch_h = clamp((H - TOP - 220) / 3, 84, 118); let y = TOP + 112;
  ch.forEach((c, i) => { drawCard(x, y, cw, ch_h - 10, c, i, () => applyChoice(c)); y += ch_h; });
  button((W - 150) / 2, y + 6, 150, 42, '刷新 (' + G.rerolls + ')', () => { if (G.rerolls > 0) { G.rerolls--; G.choices = genChoices(); } }, { dis: G.rerolls <= 0, size: 16, c1: '#2e6a8a', c2: '#14344a' });
}
function drawPause() {
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H); txt('暂 停', W / 2, H * 0.3, 40, '#f4d98a', 'center', '#000');
  const bw = Math.min(W * 0.6, 240); button((W - bw) / 2, H * 0.42, bw, 52, '继续修炼', () => { state = 'play'; stick.id = null; }); muteBtn(); button((W - bw) / 2, H * 0.42 + 70, bw, 52, '放弃本局', () => endRun(false), { c1: '#4a5a66', c2: '#222c34' });
}
function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); buttons = [];
  const inWorld = G && (state === 'play' || state === 'relic' || state === 'levelup' || state === 'pause' || state === 'over');
  if (inWorld) { renderWorld(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); } else drawMenuBG();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (inWorld) { drawAmbient(); ctx.drawImage(vigC, 0, 0, W, H); if (state !== 'over') drawHUD(); }
  else ctx.drawImage(vigC, 0, 0, W, H);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state === 'menu') drawMenu(); else if (state === 'shop') drawShop(); else if (state === 'select') drawSelect();
  else if (state === 'rank') drawRank(); else if (state === 'tasks') drawTasks(); else if (state === 'relic') drawRelic(); else if (state === 'levelup') drawLevelUp(); else if (state === 'pause') drawPause(); else if (state === 'over') drawOver();
}
// ===== 输入 =====
function pDown(id, x, y) {
  initAudio();
  for (let i = buttons.length - 1; i >= 0; i--) { const b = buttons[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { pressed = { x: b.x, y: b.y, t: menuT }; sfx('click'); b.cb(); return; } }
  if (state === 'play' && stick.id === null) { stick.id = id; stick.ox = stick.x = x; stick.oy = stick.y = y; }
}
function pMove(id, x, y) { if (stick.id === id) { stick.x = x; stick.y = y; const dx = x - stick.ox, dy = y - stick.oy, d = Math.hypot(dx, dy); if (d > 70) { stick.ox = x - dx / d * 70; stick.oy = y - dy / d * 70; } } }
function pUp(id) { if (stick.id === id) stick.id = null; }
if (WX) {
  wx.onTouchStart((e) => { for (const t of e.changedTouches) pDown(t.identifier, t.clientX, t.clientY); });
  wx.onTouchMove((e) => { for (const t of e.changedTouches) pMove(t.identifier, t.clientX, t.clientY); });
  wx.onTouchEnd((e) => { for (const t of e.changedTouches) pUp(t.identifier); }); wx.onTouchCancel((e) => { for (const t of e.changedTouches) pUp(t.identifier); });
  wx.onHide && wx.onHide(() => { if (state === 'play') state = 'pause'; stick.id = null; });
} else {
  const opt = { passive: false };
  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) pDown(t.identifier, t.clientX, t.clientY); }, opt);
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) pMove(t.identifier, t.clientX, t.clientY); }, opt);
  canvas.addEventListener('touchend', (e) => { for (const t of e.changedTouches) pUp(t.identifier); }); canvas.addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) pUp(t.identifier); });
  canvas.addEventListener('mousedown', (e) => pDown('m', e.clientX, e.clientY)); window.addEventListener('mousemove', (e) => pMove('m', e.clientX, e.clientY)); window.addEventListener('mouseup', () => pUp('m'));
  window.addEventListener('keydown', (e) => { initAudio(); const k = e.key.toLowerCase(); keys[k] = true;
    if ((k === 'p' || k === 'escape') && (state === 'play' || state === 'pause')) state = state === 'play' ? 'pause' : 'play';
    if (state === 'levelup' && G.choices && '123'.indexOf(k) >= 0 && G.choices[+k - 1]) applyChoice(G.choices[+k - 1]);
    if (state === 'relic' && G.rc && '123'.indexOf(k) >= 0 && G.rc[+k - 1]) pickRelic(G.rc[+k - 1]); });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { if (state === 'play') state = 'pause'; });
  window.__dbg = { update, startEvent, spr3, get M3() { return M3; }, get G() { return G; }, get P() { return P; }, setState: (s) => { state = s; }, newRun, save, ET, spawnEnemy, get state() { return state; } };
}
// ===== 主循环 =====
let last = Date.now();
function frame() {
  const now = Date.now(), raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; perfCheck(raw);
  try { update(dt); render(); if (raw < 0.024) warmStep(); } catch (err) { console.error(err); if (!WX) window.__err = String(err && err.stack || err); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ===== 音效（WebAudio 合成，无需音频文件）=====
let AC = null, master = null, noiseBuf = null; const sfxT = {};
function initAudio() {
  if (AC) { try { if (AC.state === 'suspended' && AC.resume) AC.resume(); } catch (e) {} return; }
  try {
    AC = WX ? wx.createWebAudioContext() : new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
    const n = Math.floor(AC.sampleRate * 0.5); noiseBuf = AC.createBuffer(1, n, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function tone(f, dur, type, vol, slide, delay) {
  if (!AC || save.mute) return; try {
    const t = AC.currentTime + (delay || 0), o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
  } catch (e) {}
}
function noise(dur, vol, hz, delay) {
  if (!AC || save.mute || !noiseBuf) return; try {
    const t = AC.currentTime + (delay || 0), s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = hz || 1200;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
  } catch (e) {}
}
const SFX = {
  click: () => tone(660, 0.07, 'triangle', 0.18, 880),
  hit: () => tone(rnd(260, 340), 0.05, 'square', 0.05, 120),
  kill: () => { tone(rnd(380, 460), 0.08, 'triangle', 0.1, 160); noise(0.06, 0.06, 2500); },
  gem: () => tone(880 + Math.min(G.streak, 30) * 14, 0.07, 'sine', 0.09, 1320),
  coin: () => { tone(1200, 0.08, 'triangle', 0.12); tone(1600, 0.12, 'triangle', 0.1, null, 0.06); },
  hurt: () => { tone(160, 0.2, 'sawtooth', 0.22, 60); noise(0.15, 0.15, 800); },
  level: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.16, null, i * 0.07)),
  thunder: () => { noise(0.35, 0.3, 2200); tone(90, 0.3, 'sawtooth', 0.2, 40); },
  boom: () => { noise(0.3, 0.28, 900); tone(110, 0.25, 'sine', 0.3, 40); },
  bell: () => { tone(220, 1.2, 'sine', 0.3); tone(440, 0.9, 'sine', 0.16); tone(660, 0.6, 'sine', 0.08); },
  roar: () => { tone(90, 1.0, 'sawtooth', 0.28, 40); noise(0.9, 0.2, 500); },
  win: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.18, null, i * 0.12)),
  lose: () => [330, 262, 196, 131].forEach((f, i) => tone(f, 0.5, 'triangle', 0.18, null, i * 0.2)),
  chest: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.2, 'triangle', 0.14, null, i * 0.06)),
};
const SFX_GAP = { hit: 0.05, kill: 0.05, gem: 0.04, thunder: 0.15, boom: 0.1, coin: 0.06 };
function sfx(n) { const now = Date.now() / 1000, gap = SFX_GAP[n] || 0; if (gap && sfxT[n] && now - sfxT[n] < gap) return; sfxT[n] = now; SFX[n](); }
// 背景音乐：五声音阶随机漫步 + 低音鼓点
let bgmT = 0, bgmStep = 0, bgmIdx = 2; const PENTA = [293.7, 329.6, 370.0, 440.0, 493.9, 587.3, 659.3, 740.0, 880.0];
function bgmUpdate(dt) {
  if (!AC || save.mute) return; bgmT -= dt; if (bgmT > 0) return;
  const fight = state !== 'menu' && state !== 'shop' && state !== 'select' && state !== 'rank' && state !== 'tasks', boss = G && G.boss && fight; bgmT = boss ? 0.2 : fight ? 0.26 : 0.42; bgmStep++;
  bgmIdx = clamp(bgmIdx + pick([-2, -1, -1, 0, 1, 1, 2]), 0, PENTA.length - 1);
  if (bgmStep % 2 === 0 || Math.random() < 0.3) tone(PENTA[bgmIdx] * (boss ? 0.5 : 1), 0.5, 'triangle', fight ? 0.055 : 0.04, PENTA[bgmIdx] * 0.98);
  if (bgmStep % 8 === 0) tone(73.4, 1.6, 'sine', 0.1);
  if (fight && bgmStep % 4 === 0) { tone(90, 0.12, 'sine', 0.16, 45); if (boss) noise(0.05, 0.05, 3000); }
}

// ===== 新增法宝：乾坤圈 / 紫金葫芦 / 天罡剑雨 =====
WDEF.ring = { name: '乾坤圈', ico: '圈', col: '#ff9a5a', desc: ['乾坤圈飞出再回，穿透敌阵', '圈 +1', '伤害 +30%', '飞行距离 +25%', '圈 +1', '伤害 +30%', '圈 +1', '大成：圈 +2，伤害大增'] };
WDEF.gourd = { name: '紫金葫芦', ico: '葫', col: '#c07aff', desc: ['放出追踪灵珠 1 枚', '灵珠 +1', '伤害 +30%', '爆炸范围 +30%', '灵珠 +1', '伤害 +30%', '灵珠 +1', '大成：灵珠 +2，爆炸增强'] };
WDEF.rain = { name: '天罡剑雨', ico: '雨', col: '#9fffd0', desc: ['标记 3 处，天降神剑', '落点 +1', '伤害 +30%', '冷却缩短', '落点 +2', '伤害 +30%', '范围 +30%', '大成：落点 +3，剑气纵横'] };
WLIST.push('ring', 'gourd', 'rain');
SPR.ring = mk(56, (g) => {
  g.fillStyle = rgrad(g, 0, 0, 0, 26, [[0, 'rgba(255,150,60,0.4)'], [1, 'rgba(255,150,60,0)']]); g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill();
  g.strokeStyle = grad(g, -16, -16, 16, 16, [[0, '#fff0b0'], [0.5, '#ff9a3a'], [1, '#c8421a']]); g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 15, 0.3, 1.6); g.stroke();
});
WUPD.ring = (w, dt) => {
  w.t -= dt; if (w.t > 0) return; const lv = w.lv, n = [1, 2, 2, 2, 3, 3, 4, 6][lv - 1];
  const t = nearest(P.x, P.y, 450); if (!t) { w.t = 0.4; return; } w.t = (2.0 - 0.06 * lv) * P.cdMul; const a0 = Math.atan2(t.y - P.y, t.x - P.x);
  for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.45;
    G.pj.push({ k: 'ring', x: P.x, y: P.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, r: 15, dmg: (16 + 5 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 6 ? 1.3 : 1), life: 6, ph: 0, d: 0, max: (230 + (lv >= 4 ? 60 : 0)) * P.area, hit: [], spin: 0 }); }
};
WUPD.gourd = (w, dt) => {
  w.t -= dt; if (w.t > 0) return; const lv = w.lv, n = [1, 2, 2, 2, 3, 3, 4, 6][lv - 1];
  if (!nearest(P.x, P.y, 520)) { w.t = 0.4; return; } w.t = (1.7 - 0.05 * lv) * P.cdMul;
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU);
    G.pj.push({ k: 'orb', x: P.x, y: P.y, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, r: 9, life: 3.5, dmg: (13 + 4 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 6 ? 1.3 : 1), R: (40 + (lv >= 4 ? 14 : 0) + (lv >= 8 ? 10 : 0)) * P.area }); }
};
WUPD.rain = (w, dt) => {
  w.q = w.q || [];
  for (let i = w.q.length - 1; i >= 0; i--) { const s = w.q[i]; s.d -= dt; if (s.d > 0) continue;
    G.fx.push({ t: 'ring', x: s.x, y: s.y, r0: 6, r1: s.R, life: 0.3, max: 0.3, col: '#9fffd0', w: 4 }); burst(s.x, s.y, '#9fffd0', 10, 220); shake(3); sfx('boom');
    for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - s.x, dy = e.y - s.y, rr = s.R + e.r; if (dx * dx + dy * dy < rr * rr) { const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, s.dmg, dx / d, dy / d, 130); } }
    swapRemove(w.q, i); }
  w.t -= dt; if (w.t > 0) return; const lv = w.lv, n = [3, 4, 4, 4, 6, 6, 6, 9][lv - 1];
  const c = G.enemies.filter((e) => !e.dead && (e.x - P.x) * (e.x - P.x) + (e.y - P.y) * (e.y - P.y) < 380 * 380); if (!c.length) { w.t = 0.4; return; } shuffle(c);
  w.t = (3.4 - 0.1 * lv - (lv >= 4 ? 0.3 : 0)) * P.cdMul;
  for (let i = 0; i < n; i++) { const t = c[i % c.length]; w.q.push({ x: t.x + rnd(-24, 24), y: t.y + rnd(-24, 24), d: 0.55 + i * 0.07, R: (50 + (lv >= 7 ? 16 : 0)) * P.area, dmg: (20 + 7 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 6 ? 1.3 : 1) }); }
};
function projSpecial(p, dt) {
  if (NEWPJ[p.k]) return NEWPJ[p.k](p, dt);
  if (p.k === 'ring') {
    if (p.ph === 0) { p.d += Math.hypot(p.vx, p.vy) * dt; if (p.d >= p.max) { p.ph = 1; p.hit = []; } }
    else { const dx = P.x - p.x, dy = P.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < 22) return true; p.vx = dx / d * 580; p.vy = dy / d * 580; }
    p.spin += dt * 14;
    for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r; if (dx * dx + dy * dy > rr * rr || p.hit.indexOf(e.id) >= 0) continue; p.hit.push(e.id); const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 110); burst(e.x, e.y, '#ffb060', 3, 120); }
    return p.life <= 0;
  }
  const t = nearest(p.x, p.y, 520);
  if (t) { const a = Math.atan2(t.y - p.y, t.x - p.x); p.vx += Math.cos(a) * 1300 * dt; p.vy += Math.sin(a) * 1300 * dt; const sp = Math.hypot(p.vx, p.vy) || 1, k = 290 / sp; p.vx *= k; p.vy *= k; }
  let boom = p.life <= 0;
  if (!boom) for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r; if (dx * dx + dy * dy < rr * rr) { boom = true; break; } }
  if (boom) { sfx('boom'); G.fx.push({ t: 'ring', x: p.x, y: p.y, r0: 6, r1: p.R, life: 0.3, max: 0.3, col: '#c07aff', w: 4 }); burst(p.x, p.y, '#c07aff', 10, 200);
    for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = p.R + e.r; if (dx * dx + dy * dy < rr * rr) { const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 120); } } }
  return boom;
}
function drawExtras() {
  drawEvent(); drawNew();
  for (const w of P.weapons) if (w.id === 'rain' && w.q) for (const s of w.q) {
    const k = Math.max(0, s.d) / 0.9; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(150,255,210,' + (0.9 - k * 0.5) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, s.R * (1 - Math.min(1, k) * 0.2), 0, TAU); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
    if (s.d < 0.4) dspr(SPR.sword, s.x, s.y - 300 * (s.d / 0.4), 1, false, Math.PI);
  }
}

// ===== 角色 / 难度 =====
const CHARS = [
  { name: '剑修', ico: '剑', desc: '均衡之道，无短板', cost: 0, pal: null },
  { name: '符师', ico: '符', desc: '冷却 -12%，法术范围 +12%，生命 -15', cost: 300, pal: { r1: '#fff3c0', r2: '#e0b050', tr: '#8a2a8a', sash: '#6a2aa0', au: 'rgba(200,120,255,0.45)' } },
  { name: '体修', ico: '体', desc: '生命 +50，受伤 -1，移速 -8%', cost: 300, pal: { r1: '#ffd0b0', r2: '#c8503a', tr: '#7a1c14', sash: '#2a2a2a', au: 'rgba(255,140,80,0.45)' } },
  { name: '道士', ico: '道', desc: '暴击率 +12%，冷却 -5%', cost: 400, pal: { r1: '#f5e6a0', r2: '#2a3a5a', tr: '#c8a020', sash: '#2a2a2a', au: 'rgba(255,230,120,0.45)' } },
  { name: '药师', ico: '药', desc: '每秒回血 +1.2，拾取范围 +30%，生命 -10', cost: 400, pal: { r1: '#e8ffe8', r2: '#58b878', tr: '#1f7a3a', sash: '#e8c050', au: 'rgba(120,255,160,0.45)' } },
];
const DIFFS = [
  { name: '凡人', hp: 1, rate: 1, dmg: 1, coin: 1, need: '' },
  { name: '仙人', hp: 1.5, rate: 1.25, dmg: 1.3, coin: 1.6, need: '坚持 3 分钟解锁', ok: () => save.best >= 180 },
  { name: '天尊', hp: 2.2, rate: 1.5, dmg: 1.7, coin: 2.5, need: '通关一次解锁', ok: () => save.wins >= 1 },
];
CHARS.forEach((c, i) => { if (c.pal) { SPR['p0_' + i] = mk(84, (g) => drawPlayer(g, 2, c.pal)); SPR['p1_' + i] = mk(84, (g) => drawPlayer(g, -2, c.pal)); } });
function applyChar() {
  if (P.ch === 1) { P.cdMul = Math.max(0.35, P.cdMul * 0.88); P.area *= 1.12; P.maxhp -= 15; }
  else if (P.ch === 2) { P.maxhp += 50; P.armor += 1; P.spd *= 0.92; }
  else if (P.ch === 3) { P.crit += 0.12; P.cdMul = Math.max(0.35, P.cdMul * 0.95); }
  else if (P.ch === 4) { P.regen += 1.2; P.magnet *= 1.3; P.maxhp -= 10; }
}
function submitScore(T) {
  if (!WX || !wx.setUserCloudStorage) return;
  try { wx.setUserCloudStorage({ KVDataList: [{ key: 'best', value: JSON.stringify({ wxgame: { score: save.best, update_time: Math.floor(Date.now() / 1000) } }) }], fail() {} }); } catch (e) {}
}
// ===== 菜单 / 选择界面 =====
const sel = { ch: 0, df: 0, w: 'sword' }; let rankTab = 0;
function muteBtn() { button(W - 50, TOP + 2, 40, 36, save.mute ? '静' : '音', () => { save.mute = !save.mute; persist(); if (!save.mute) initAudio(); }, { size: 16, c1: '#4a5a66', c2: '#222c34' }); }

function drawRank() {
  txt('排行榜', W / 2, TOP + 20, 26, '#f4d98a', 'center', '#000'); const tw = Math.min(150, (W - 40) / 2);
  chip(W / 2 - tw - 6, TOP + 44, tw, 36, '好友榜', '', rankTab === 0, false, () => { rankTab = 0; }); chip(W / 2 + 6, TOP + 44, tw, 36, '本机战绩', '', rankTab === 1, false, () => { rankTab = 1; });
  const top = TOP + 92;
  if (rankTab === 0) {
    if (WX && wx.getOpenDataContext) { try { ctx.drawImage(wx.getOpenDataContext().canvas, 0, 0, W, H); } catch (e) {} } else txt('好友榜需在微信中查看', W / 2, top + 60, 16, '#9fb0b8', 'center');
  } else {
    if (!save.rank.length) txt('还没有战绩，去闯一局吧', W / 2, top + 60, 16, '#9fb0b8', 'center');
    const pw = Math.min(W - 24, 440), px = (W - pw) / 2, rh = clamp((H - top - 90) / 10, 30, 44);
    save.rank.forEach((r, i) => { const y = top + i * rh; panel(px, y, pw, rh - 4, i < 3 ? '#e8c050' : '#6a5a2a', 0.8);
      txt(String(i + 1), px + 18, y + (rh - 4) / 2, 17, i < 3 ? '#ffd45a' : '#cfe0e8', 'center'); txt(CHARS[r.ch || 0].name + ' · ' + DIFFS[r.df || 0].name, px + 40, y + (rh - 4) / 2, 13, '#fff');
      txt((r.w ? '通关 ' : '') + mmss(r.t) + '  斩' + r.k, px + pw - 12, y + (rh - 4) / 2, 14, r.w ? '#ffd45a' : '#ffd9a0', 'right'); });
  }
  button((W - 140) / 2, H - 58, 140, 42, '返回', () => { state = 'menu'; }, { c1: '#4a5a66', c2: '#222c34', size: 17 });
}

// ===== 新妖王：白骨夫人 / 牛魔王 / 玄冰蛟龙 =====
const BOSSBY = {}; BOSSES.forEach((b) => { BOSSBY[b.type] = b; });
[
  { name: '白骨夫人', type: 'bossW', hp: 7000, spd: 80, r: 28, dmg: 18, xp: 300, col: '#d8ffd0', sc: 1.15, pat: ['fan', 'summon', 'charge', 'fan'] },
  { name: '牛魔王', type: 'bossN', hp: 20000, spd: 70, r: 44, dmg: 26, xp: 900, col: '#ff7a3a', sc: 1.35, pat: ['charge', 'ring', 'charge', 'fan', 'summon'], final: true },
  { name: '玄冰蛟龙', type: 'bossD', hp: 22000, spd: 72, r: 42, dmg: 26, xp: 1000, col: '#8fe8ff', sc: 1.3, pat: ['ring', 'fan', 'summon', 'charge', 'ring'], final: true },
].forEach((b) => { BOSSBY[b.type] = b; ET[b.type] = { name: b.name, spr: b.type, sc: b.sc, hp: b.hp, spd: b.spd, r: b.r, dmg: b.dmg, xp: b.xp, col: b.col, boss: true, def: b }; });
function drawBoneLady(g) {
  g.fillStyle = rgrad(g, 0, 0, 8, 56, [[0, 'rgba(120,255,140,0.35)'], [1, 'rgba(120,255,140,0)']]); g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.fill();
  g.fillStyle = '#0e0e16'; ell(g, 0, -4, 24, 36); g.fill();
  poly(g, [-18, 2, 18, 2, 30, 42, 14, 34, 0, 44, -14, 34, -30, 42]); g.fillStyle = grad(g, 0, 2, 0, 44, [[0, '#f6eef2'], [1, '#9a80b0']]); g.fill(); g.strokeStyle = '#6a4a80'; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = '#ece6d0'; g.lineWidth = 3.5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, 6); g.lineTo(s * 32, 20); g.stroke(); g.lineWidth = 2; for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(s * 32, 20); g.lineTo(s * (40 + k * 2), 28 + k * 5); g.stroke(); } g.lineWidth = 3.5; }
  g.fillStyle = '#ece6d0'; ell(g, 0, -14, 14, 16); g.fill(); g.fillStyle = '#d8d0b4'; ell(g, 0, -4, 9, 7); g.fill();
  for (const s of [-1, 1]) { g.fillStyle = '#10140e'; ell(g, s * 6, -17, 4.5, 5.5); g.fill(); g.fillStyle = rgrad(g, s * 6, -17, 0, 5, [[0, '#d8ffd0'], [1, 'rgba(100,255,120,0)']]); g.beginPath(); g.arc(s * 6, -17, 5, 0, TAU); g.fill(); }
  g.fillStyle = '#2a2a2a'; poly(g, [-2, -10, 2, -10, 0, -5]); g.fill(); g.strokeStyle = '#2a2a2a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-8, -1); g.lineTo(8, -1); for (let x = -6; x <= 6; x += 3) { g.moveTo(x, -3); g.lineTo(x, 2); } g.stroke();
  g.fillStyle = '#d6231f'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(11 + Math.cos(k * TAU / 5) * 3, -27 + Math.sin(k * TAU / 5) * 3, 2.2, 0, TAU); g.fill(); }
}
function drawDragon(g) {
  g.fillStyle = rgrad(g, 0, 0, 8, 62, [[0, 'rgba(120,230,255,0.4)'], [1, 'rgba(120,230,255,0)']]); g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.fill();
  for (let i = 0; i < 9; i++) { const a = -Math.PI + i / 8 * Math.PI; g.fillStyle = i % 2 ? '#bff4ff' : '#6ac8f0'; poly(g, [Math.cos(a) * 24, Math.sin(a) * 22, Math.cos(a - 0.2) * 44, Math.sin(a - 0.2) * 40, Math.cos(a + 0.2) * 44, Math.sin(a + 0.2) * 40]); g.fill(); }
  g.strokeStyle = '#dff8ff'; g.lineWidth = 4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, -20); g.quadraticCurveTo(s * 30, -34, s * 24, -52); g.moveTo(s * 24, -38); g.lineTo(s * 36, -44); g.stroke(); }
  g.strokeStyle = '#8fe8ff'; g.lineWidth = 2.5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, 8); g.bezierCurveTo(s * 36, 6, s * 40, 24, s * 52, 22); g.stroke(); }
  ell(g, 0, -2, 28, 25); g.fillStyle = grad(g, 0, -27, 0, 23, [[0, '#a8ecff'], [1, '#2a6a9a']]); g.fill(); g.strokeStyle = '#e8fbff'; g.lineWidth = 2; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; for (let r = 0; r < 3; r++) for (let c = -2; c <= 2; c++) { g.beginPath(); g.arc(c * 9, -14 + r * 8, 4.5, 0, Math.PI); g.stroke(); }
  for (const s of [-1, 1]) { g.fillStyle = '#ffe070'; ell(g, s * 12, -8, 6, 4.5); g.fill(); g.fillStyle = '#000'; g.fillRect(s * 12 - 0.8, -12, 1.6, 8); }
  g.fillStyle = '#134060'; ell(g, -4, 6, 2, 1.6); g.fill(); ell(g, 4, 6, 2, 1.6); g.fill();
  g.fillStyle = '#10243a'; g.beginPath(); g.moveTo(-14, 12); g.quadraticCurveTo(0, 26, 14, 12); g.quadraticCurveTo(0, 17, -14, 12); g.fill();
  g.fillStyle = '#fff'; poly(g, [-11, 12, -6, 13.5, -9, 20]); g.fill(); poly(g, [11, 12, 6, 13.5, 9, 20]); g.fill();
  g.fillStyle = rgrad(g, 0, 28, 0, 10, [[0, '#fff'], [0.5, '#9fe8ff'], [1, 'rgba(120,230,255,0)']]); g.beginPath(); g.arc(0, 28, 10, 0, TAU); g.fill();
}
SPR.bossW = mk(110, drawBoneLady); SPR.bossD = mk(130, drawDragon);
SPR.bossN = mk(130, (g) => { g.fillStyle = rgrad(g, 0, 0, 8, 62, [[0, 'rgba(255,110,40,0.45)'], [1, 'rgba(255,110,40,0)']]); g.beginPath(); g.arc(0, 0, 62, 0, TAU); g.fill(); drawOx(g, false, '#3a2a6a', '#8a1f1f');
  g.strokeStyle = '#ffd45a'; g.lineWidth = 3; g.beginPath(); g.moveTo(-14, -34); g.lineTo(-8, -42); g.lineTo(0, -35); g.lineTo(8, -42); g.lineTo(14, -34); g.stroke(); });

// ===== 每日任务 / 成就 =====
const DQ = {
  kills: { name: (n) => '累计斩杀 ' + n + ' 只妖魔', goals: [200, 400, 800], rw: [60, 100, 160] },
  time: { name: (n) => '单局坚持 ' + mmss(n), goals: [120, 240, 360], rw: [60, 100, 150], max: true },
  boss: { name: (n) => '累计击败妖王 ' + n + ' 次', goals: [1, 2], rw: [100, 200] },
  coin: { name: (n) => '累计拾取 ' + n + ' 元宝', goals: [30, 60, 100], rw: [60, 100, 140] },
  level: { name: (n) => '单局升到 Lv.' + n, goals: [10, 15, 20], rw: [60, 100, 140], max: true },
  runs: { name: (n) => '完成 ' + n + ' 局修炼', goals: [2, 3, 5], rw: [50, 80, 120] },
};
function todayStr() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function ensureDaily() {
  const day = todayStr(); if (save.daily && save.daily.day === day) return;
  let h = 7; for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0; const r = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
  const kinds = shuffleWith(Object.keys(DQ), r).slice(0, 3);
  save.daily = { day, q: kinds.map((k) => { const d = DQ[k], i = Math.floor(r() * d.goals.length); return { k, goal: d.goals[i], rw: d.rw[i], prog: 0, claimed: 0 }; }) }; persist();
}
function shuffleWith(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function dailyClaimable() { ensureDaily(); return save.daily.q.some((q) => q.prog >= q.goal && !q.claimed); }
function updateDaily(run) {
  ensureDaily();
  save.daily.q.forEach((q) => { const v = { kills: run.kills, time: run.T, boss: run.boss, coin: run.coin, level: run.lv, runs: 1 }[q.k]; q.prog = Math.min(q.goal, DQ[q.k].max ? Math.max(q.prog, v) : q.prog + v); });
}
const ACH = [
  { id: 'first', name: '初出茅庐', desc: '完成第一局修炼', rw: 50, ok: () => save.runs >= 1 },
  { id: 'k1000', name: '斩妖千只', desc: '累计斩杀 1000 只妖魔', rw: 100, ok: () => save.stat.kills >= 1000 },
  { id: 'k10000', name: '万妖克星', desc: '累计斩杀 10000 只妖魔', rw: 400, ok: () => save.stat.kills >= 10000 },
  { id: 'run1k', name: '一骑当千', desc: '单局斩杀 1000 只', rw: 150, ok: (r) => r && r.kills >= 1000 },
  { id: 't5', name: '百折不挠', desc: '单局坚持 5 分钟', rw: 120, ok: () => save.best >= 300 },
  { id: 'boss', name: '降妖伏魔', desc: '击败一位妖王', rw: 100, ok: () => save.stat.boss >= 1 },
  { id: 'win', name: '功德圆满', desc: '通关一次', rw: 200, ok: () => save.wins >= 1 },
  { id: 'hell', name: '天尊之路', desc: '在天尊难度通关', rw: 500, ok: (r) => r && r.win && r.df === 2 },
  { id: 'w8', name: '法宝大成', desc: '把任意法宝升到 8 级', rw: 150, ok: (r) => r && r.w8 },
  { id: 'combo', name: '势不可挡', desc: '单局最高连斩 300', rw: 150, ok: (r) => r && r.streak >= 300 },
  { id: 'rich', name: '财源广进', desc: '累计获得 3000 元宝', rw: 200, ok: () => save.stat.earned >= 3000 },
  { id: 'maps', name: '踏遍三界', desc: '通关全部地图', rw: 600, ok: () => MAPS.every((_, i) => save.mapWins[i]) },
];
function newRun(wid, ch, df, map) {
  ch = ch || 0; df = df || 0; map = map || 0; groundC = pickGround(map); warmFront('hero' + ch); MAPS[map].bosses.forEach(queueWarm);
  G = { T: 0, kills: 0, streak: 0, streakT: 0, sShown: 0, coin: 0, cam: { x: 0, y: 0 }, shake: 0, hitFlash: 0, redFlash: 0, enemies: [], pj: [], eb: [], items: [], pts: [], fx: [], tx: [], banner: null,
    acc: 0, nb: 0, nElite: 75, nEvent: 40, evN: 0, eliteN: 0, boss: null, uid: 0, pend: 0, choices: null, luTitle: '', rerolls: 2, winT: 0, deadT: 0, win: false, hint: 7, rewards: null,
    df: DIFFS[df], dfi: df, ch, map, hpm: DIFFS[df].hp * MAPS[map].hp, maxStreak: 0, bossKills: 0, newAch: [], ev: null, nRev: 35, lastEv: '' };
  P = { x: 0, y: 0, r: 11, hp: 100, maxhp: 100, lv: 1, xp: 0, need: needXp(1), weapons: [{ id: wid, lv: 1, t: 0.2, ang: 0 }], pas: {}, inv: 0, flip: false, moving: false, step: 0, dead: false, revived: false, ch, chs: ch ? '_' + ch : '', fa: Math.PI / 2, ult: 0, dashCd: 0, dashT: 0, dvx: 0, dvy: 0, syn: {}, synS: '' };
  calcSyn(true); recalc(); P.hp = P.maxhp; G.cam.x = -VW / 2; G.cam.y = -VH / 2; stick.id = null; G.rc = shuffle(RELICS.slice()).slice(0, 3); state = 'relic';
}
function endRun(win) {
  const T = Math.floor(G.T), mp = MAPS[G.map], gain = Math.round((G.coin + Math.floor(T / 10) + Math.floor(G.kills / 20) + (win ? 300 : 0)) * G.df.coin * mp.coin * (P.rel === 'toad' ? 1.5 : 1));
  save.coin += gain; save.runs++; if (win) { save.wins++; save.mapWins[G.map] = 1; } save.best = Math.max(save.best, T); save.bestKills = Math.max(save.bestKills, G.kills);
  save.stat.kills += G.kills; save.stat.boss += G.bossKills; save.stat.earned += gain;
  save.rank.push({ t: T, k: G.kills, ch: G.ch, df: G.dfi, m: G.map, w: win ? 1 : 0, lv: P.lv }); save.rank.sort((a, b) => b.w - a.w || b.t - a.t || b.k - a.k); save.rank.length = Math.min(save.rank.length, 10);
  const run = { kills: G.kills, T, boss: G.bossKills, coin: G.coin, lv: P.lv, win, df: G.dfi, streak: G.maxStreak, w8: P.weapons.some((w) => w.lv >= 8) };
  updateDaily(run); ACH.forEach((a) => { if (!save.ach[a.id] && a.ok(run)) { save.ach[a.id] = 1; save.coin += a.rw; G.newAch.push(a); } });
  persist(); submitScore(T); sfx(win ? 'win' : 'lose'); G.win = win; G.rewards = { gain, T }; state = 'over';
}

// ===== 菜单 / 选择 / 任务 / 结算 界面 =====
sel.map = 0;
function drawMenu() {
  title(H * 0.18); const bw = Math.min(W * 0.7, 280), bh = 50, x = (W - bw) / 2, y = H * 0.35, gp = bh + 12;
  button(x, y, bw, bh, '开始修炼', () => { state = 'select'; }); button(x, y + gp, bw, bh, '洞府 · 强化', () => { state = 'shop'; }, { c1: '#2e6a8a', c2: '#14344a' });
  button(x, y + gp * 2, bw, bh, '任务 · 成就', () => { ensureDaily(); state = 'tasks'; }, { c1: '#3a7a4a', c2: '#163a22' });
  if (dailyClaimable()) { ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(x + bw - 10, y + gp * 2 + 10, 7, 0, TAU); ctx.fill(); }
  button(x, y + gp * 3, bw, bh, '排行榜', () => { state = 'rank'; if (WX && wx.getOpenDataContext) { try { wx.getOpenDataContext().postMessage({ type: 'rank', w: W, h: H, top: TOP }); } catch (e) {} } }, { c1: '#7a5a1a', c2: '#3a2a08' });
  txt('元宝 ' + save.coin, W / 2, y + gp * 4 + 6, 18, '#ffd45a', 'center', '#000'); txt('最长坚持 ' + mmss(save.best) + '  ·  最多斩杀 ' + save.bestKills + '  ·  通关 ' + save.wins, W / 2, y + gp * 4 + 34, 13, '#9fb0b8', 'center', '#000'); muteBtn();
}
function sec(t, x, y, w) {
  ctx.fillStyle = '#e8c050'; poly(ctx, [x, y, x + 5, y - 5, x + 10, y, x + 5, y + 5]); ctx.fill();
  txt(t, x + 16, y, 14, '#f4d98a', 'left', '#000'); ctx.font = 'bold 14px ' + FONT_UI; const tw = ctx.measureText(t).width;
  ctx.strokeStyle = 'rgba(232,192,80,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 24 + tw, y); ctx.lineTo(x + w, y); ctx.stroke();
}
function drawSelect() {
  txt('出战准备', W / 2, TOP + 14, 24, '#f4d98a', 'center', '#000'); txt('元宝 ' + save.coin, W - 12, TOP + 14, 14, '#ffd45a', 'right', '#000'); const m = 12, cw = W - m * 2; let y = TOP + 42;
  sec('角色', m, y, cw); y += 20; const n = CHARS.length, w5 = (cw - (n - 1) * 6) / n;
  CHARS.forEach((c, i) => { const un = save.chars[i]; chip(m + i * (w5 + 6), y, w5, 44, c.name, un ? '' : String(c.cost), sel.ch === i, !un, () => { if (un) sel.ch = i; else if (save.coin >= c.cost) { save.coin -= c.cost; save.chars[i] = 1; persist(); sel.ch = i; } }); });
  y += 48; txt(CHARS[sel.ch].desc, W / 2, y + 6, 12, '#9fb0b8', 'center'); y += 26; const w3 = (cw - 12) / 3;
  sec('难度', m, y, cw); y += 20;
  DIFFS.forEach((d, i) => { const un = !d.ok || d.ok(); chip(m + i * (w3 + 6), y, w3, 40, d.name, un ? (i ? '元宝 ×' + d.coin : '') : d.need, sel.df === i, !un, () => { if (un) sel.df = i; }); });
  y += 48; sec('地图', m, y, cw); y += 20;
  MAPS.forEach((d, i) => { const un = !d.ok || d.ok(); chip(m + (i % 3) * (w3 + 6), y + Math.floor(i / 3) * 44, w3, 40, d.name, un ? (i ? '元宝 ×' + d.coin : '') : '通关上图解锁', sel.map === i, !un, () => { if (un) { sel.map = i; groundC = pickGround(i); } }); });
  y += 44 * Math.ceil(MAPS.length / 3) + 4; sec('本命法宝', m, y, cw); y += 20; const rows = Math.ceil(WLIST.length / 3), ch = clamp((H - y - 120) / rows - 4, 32, 44);
  WLIST.forEach((id, i) => { const d = WDEF[id], un = save.unlocked[id];
    chip(m + (i % 3) * (w3 + 6), y + Math.floor(i / 3) * (ch + 4), w3, ch, d.ico + ' ' + d.name, un ? '' : '解锁 200', sel.w === id, !un, () => { if (un) sel.w = id; else if (save.coin >= 200) { save.coin -= 200; save.unlocked[id] = 1; persist(); sel.w = id; } }); });
  y += rows * (ch + 4) + 6; txt(WDEF[sel.w].desc[0], W / 2, y + 4, 12, '#9fb0b8', 'center'); const by = Math.min(H - 58, y + 20), bw = Math.min(W * 0.6, 240);
  button((W - bw) / 2, by, bw * 0.62, 42, '返回', () => { state = 'menu'; }, { c1: '#4a5a66', c2: '#222c34', size: 16 });
  button((W - bw) / 2 + bw * 0.66, by, bw * 0.34 + 20, 42, '出战', () => { if (save.unlocked[sel.w]) newRun(sel.w, sel.ch, sel.df, sel.map); }, { size: 18 });
}
let taskTab = 0;
function drawTasks() {
  ensureDaily(); txt('任务 · 成就', W / 2, TOP + 16, 24, '#f4d98a', 'center', '#000'); button(10, TOP + 2, 58, 30, '返回', () => { state = 'menu'; }, { c1: '#4a5a66', c2: '#222c34', size: 14 });
  const tw = Math.min(140, (W - 40) / 2); chip(W / 2 - tw - 6, TOP + 44, tw, 34, '每日任务', '', taskTab === 0, false, () => { taskTab = 0; }); chip(W / 2 + 6, TOP + 44, tw, 34, '成就 ' + Object.keys(save.ach).length + '/' + ACH.length, '', taskTab === 1, false, () => { taskTab = 1; });
  const pw = Math.min(W - 24, 440), px = (W - pw) / 2; let y = TOP + 92;
  if (taskTab === 0) {
    txt('每日 0 点刷新', W / 2, y - 6, 12, '#9fb0b8', 'center');
    save.daily.q.forEach((q) => { const d = DQ[q.k], ok = q.prog >= q.goal; panel(px, y + 6, pw, 78, ok && !q.claimed ? '#ffd45a' : '#8a6a2a', 0.88); txt(d.name(q.goal), px + 16, y + 26, 15, '#fff');
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, px + 16, y + 48, pw - 130, 10, 5); ctx.fill(); ctx.fillStyle = '#4ac0f0'; rr(ctx, px + 16, y + 48, Math.max(6, (pw - 130) * q.prog / q.goal), 10, 5); ctx.fill();
      txt(q.k === 'time' ? mmss(q.prog) : String(q.prog) + '/' + q.goal, px + 16, y + 68, 11, '#cfe0e8');
      button(px + pw - 100, y + 22, 88, 40, q.claimed ? '已领取' : '元宝' + q.rw, () => { if (ok && !q.claimed) { q.claimed = 1; save.coin += q.rw; save.stat.earned += q.rw; persist(); sfx('coin'); } }, { dis: !ok || !!q.claimed, size: 14 }); y += 88; });
  } else {
    const rh = clamp((H - y - 20) / ACH.length, 38, 52);
    ACH.forEach((a) => { const got = save.ach[a.id]; panel(px, y, pw, rh - 4, got ? '#ffd45a' : '#555', 0.85); txt(a.name, px + 14, y + (rh - 4) * 0.34, 14, got ? '#ffe9a8' : '#bbb'); txt(a.desc, px + 14, y + (rh - 4) * 0.72, 11, '#9fb0b8');
      txt(got ? '已达成' : '元宝 +' + a.rw, px + pw - 14, y + (rh - 4) / 2, 13, got ? '#7fe08a' : '#ffd45a', 'right'); y += rh; });
  }
}
function drawOver() {
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H); const r = G.rewards || { gain: 0, T: 0 };
  txt(G.win ? '斩妖成功' : '道消身殒', W / 2, H * 0.18, Math.min(W * 0.14, 56), G.win ? '#ffd45a' : '#e86a5a', 'center', '#2a0a0a'); txt(MAPS[G.map].name + ' · ' + DIFFS[G.dfi].name, W / 2, H * 0.18 + 40, 14, '#9fb0b8', 'center');
  const pw = Math.min(W - 40, 380), px = (W - pw) / 2, y0 = H * 0.27; panel(px, y0, pw, 190, '#c9a24a', 0.92);
  [['坚持时间', mmss(G.T)], ['斩杀妖魔', G.kills], ['境界', 'Lv.' + P.lv], ['获得元宝', '+' + r.gain + (G.win ? '（含通关奖励）' : '')]].forEach((l, i) => { txt(l[0], px + 28, y0 + 34 + i * 40, 18, '#c8d8e0'); txt(String(l[1]), px + pw - 28, y0 + 34 + i * 40, 20, '#ffd9a0', 'right'); });
  let y = y0 + 206; G.newAch.slice(0, 3).forEach((a) => { txt('成就达成：' + a.name + '  元宝 +' + a.rw, W / 2, y, 15, '#7fe08a', 'center', '#000'); y += 24; });
  const bw = Math.min(W * 0.6, 240); button((W - bw) / 2, y + 10, bw, 50, '再战一局', () => { state = 'select'; }); button((W - bw) / 2, y + 74, bw, 44, '返回洞府', () => { state = 'menu'; }, { c1: '#4a5a66', c2: '#222c34', size: 18 });
  button((W - bw) / 2, y + 126, bw, 40, '分享战绩', shareRun, { c1: '#3a7a4a', c2: '#163a22', size: 16 });
}

// ===== 开局机缘（遗物）/ 新手提示 / 新精英 / 分享 =====
const RELICS = [
  { id: 'dmg', name: '玄铁令', ico: '令', col: '#ff7a4a', desc: '伤害 +15%' }, { id: 'revive', name: '九转还魂丹', ico: '魂', col: '#ffd45a', desc: '阵亡时满血复活一次' },
  { id: 'exp', name: '乾坤镯', ico: '镯', col: '#6ab0ff', desc: '经验获取 +25%' }, { id: 'toad', name: '金蟾', ico: '蟾', col: '#ffd45a', desc: '本局元宝收益 +50%' },
  { id: 'wheel', name: '风火轮', ico: '轮', col: '#ff9a3a', desc: '移动速度 +15%' }, { id: 'bottle', name: '玉净瓶', ico: '瓶', col: '#7fe0a0', desc: '每秒回复 1 点生命' },
  { id: 'seal', name: '天罡印', ico: '印', col: '#d6a0ff', desc: '冷却 -10%' }, { id: 'scale', name: '护心鳞', ico: '鳞', col: '#c8d4dc', desc: '受到伤害 -1，生命 +20' },
  { id: 'pearl', name: '招财珠', ico: '珠', col: '#9fe8ff', desc: '拾取范围 +50%' }, { id: 'tiger', name: '虎符', ico: '虎', col: '#ffb060', desc: '额外获得一件随机法宝' },
];
function applyRelic() {
  const r = P.rel; if (!r) return;
  if (r === 'dmg') P.might *= 1.15; else if (r === 'exp') P.expMul *= 1.25; else if (r === 'wheel') P.spd *= 1.15; else if (r === 'bottle') P.regen += 1;
  else if (r === 'seal') P.cdMul = Math.max(0.35, P.cdMul * 0.9); else if (r === 'scale') { P.armor += 1; P.maxhp += 20; } else if (r === 'pearl') P.magnet *= 1.5;
}
function pickRelic(r) {
  P.rel = r.id; if (r.id === 'tiger') { const c = WLIST.filter((id) => save.unlocked[id] && !ownedW(id)); if (c.length) P.weapons.push({ id: pick(c), lv: 1, t: 0.4, ang: 0 }); }
  const old = P.maxhp; recalc(); P.hp = Math.min(P.maxhp, P.hp + (P.maxhp - old)); G.rc = null; state = 'play'; stick.id = null;
}
function drawRelic() {
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, W, H); txt('开局机缘', W / 2, TOP + 52, 32, '#f4d98a', 'center', '#3a0c0c'); txt('择一随身，本局生效', W / 2, TOP + 84, 15, '#cfe0e8', 'center', '#000');
  const cw = Math.min(W - 28, 420), x = (W - cw) / 2, h = clamp((H - TOP - 200) / 3, 84, 118); let y = TOP + 112;
  (G.rc || []).forEach((c, i) => { drawCard(x, y, cw, h - 10, c, i, () => pickRelic(c)); y += h; });
}
function showTip(id, text) { if (save.tips[id] || !G) return; save.tips[id] = 1; G.tip = { text, t: 0, max: 4.5 }; persist(); }
// 新精英：黑白无常
function drawWuchang(g, white) {
  const rb = white ? '#f2f2f8' : '#1a1a24', hat = white ? '#f2f2f8' : '#14141c', ink = white ? '#14141c' : '#e8e8f0', sk = white ? '#e8e4f0' : '#6a6a86';
  g.fillStyle = rgrad(g, 0, 0, 6, 48, [[0, white ? 'rgba(220,220,255,0.4)' : 'rgba(90,90,140,0.45)'], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(0, 0, 48, 0, TAU); g.fill();
  poly(g, [-17, -2, 17, -2, 24, 36, -24, 36]); g.fillStyle = rb; g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#c8322c'; g.fillRect(-14, 14, 28, 4);
  g.strokeStyle = rb; g.lineWidth = 6; g.beginPath(); g.moveTo(-15, 2); g.lineTo(-30, 20); g.moveTo(15, 2); g.lineTo(30, 20); g.stroke(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = sk; ell(g, -31, 22, 4, 4); g.fill(); ell(g, 31, 22, 4, 4); g.fill();
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(34, 38); g.lineTo(34, -22); g.stroke(); g.fillStyle = ink; g.fillRect(28, -30, 12, 10);
  g.fillStyle = sk; ell(g, 0, -14, 12, 12); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = hat; g.fillRect(-9, -52, 18, 34); g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(-9, -52, 18, 34); g.fillRect(-14, -20, 28, 4); g.strokeRect(-14, -20, 28, 4);
  g.fillStyle = white ? '#c8322c' : '#e8e8f0'; for (let i = 0; i < 4; i++) g.fillRect(-5, -47 + i * 7, 10, 3);
  g.fillStyle = '#111'; ell(g, -4.5, -13, 1.6, 2.4); g.fill(); ell(g, 4.5, -13, 1.6, 2.4); g.fill();
  g.strokeStyle = '#111'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-5, -6); g.quadraticCurveTo(0, -3, 5, -6); g.stroke();
  g.fillStyle = '#d6231f'; g.beginPath(); g.moveTo(-1.5, -5); g.lineTo(1.5, -5); g.lineTo(1.5, 8); g.quadraticCurveTo(0, 12, -1.5, 8); g.fill();
}
SPR.bai = mk(110, (g) => drawWuchang(g, true)); SPR.hei = mk(110, (g) => drawWuchang(g, false));
ET.bai = { name: '白无常', spr: 'bai', sc: 0.85, hp: 800, spd: 62, r: 20, dmg: 14, xp: 70, col: '#e8e8ff', elite: true, ranged: true };
ET.hei = { name: '黑无常', spr: 'hei', sc: 0.85, hp: 1200, spd: 94, r: 20, dmg: 18, xp: 90, col: '#8a8ab0', elite: true };
const ELITES = [['ox', '牛头现身'], ['horse', '马面现身'], ['bai', '白无常勾魂'], ['hei', '黑无常索命']];
// 分享
function shareText() { return G ? '我在《御剑斩妖》里坚持了 ' + mmss(G.T) + '，斩杀 ' + G.kills + ' 只妖魔！' : '《御剑斩妖》· 一人一剑横扫万妖，来挑战我！'; }
function makePoster() {
  const w = 500, h = 400, c = makeCanvas(w, h), g = c.getContext('2d'); g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#1c2e2a'], [1, '#0a1210']]); g.fillRect(0, 0, w, h);
  g.drawImage(SPR.sword.c, 20, 40, 120, 120); g.strokeStyle = '#c9a24a'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 54px ' + FONT; g.fillStyle = '#f4d98a'; g.fillText('御剑斩妖', w / 2 + 40, 80);
  g.font = 'bold 26px ' + FONT; g.fillStyle = '#fff'; g.fillText(G.win ? '斩妖成功！' : '道消身殒…', w / 2, 170); g.font = '22px ' + FONT; g.fillStyle = '#ffd9a0';
  g.fillText('坚持 ' + mmss(G.T) + '  ·  斩杀 ' + G.kills + '  ·  Lv.' + P.lv, w / 2, 225); g.fillText(MAPS[G.map].name + ' · ' + DIFFS[G.dfi].name + ' · ' + CHARS[G.ch].name, w / 2, 265);
  g.font = '18px ' + FONT; g.fillStyle = '#9fb0b8'; g.fillText('一人 · 一剑 · 横扫万妖 —— 来挑战我吧', w / 2, 340); return c;
}
function shareRun() {
  try {
    if (WX) { let img; try { img = makePoster().toTempFilePathSync({ x: 0, y: 0, width: 500, height: 400, destWidth: 500, destHeight: 400 }); } catch (e) {} wx.shareAppMessage({ title: shareText(), imageUrl: img }); }
    else { const u = makePoster().toDataURL('image/png'); const a = document.createElement('a'); a.href = u; a.download = 'yujian.png'; a.click(); }
  } catch (e) {}
}
if (WX) { try { wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); wx.onShareAppMessage(() => ({ title: shareText() })); } catch (e) {} }

// ===== 随机事件：血月 / 天降宝箱 / 雷劫 / 灵泉 / 财神降临 =====
const REVENTS = [
  { id: 'moon', name: '血月当空', sub: '妖魔狂暴 · 经验翻倍', dur: 30, col: '#ff4a3a' },
  { id: 'chest', name: '天降宝箱', sub: '小心宝箱守卫', dur: 0, col: '#ffd45a' },
  { id: 'thunder', name: '雷劫降临', sub: '躲开红圈，撑过即有奖励', dur: 20, col: '#bfe0ff' },
  { id: 'spring', name: '灵泉现世', sub: '站入泉中回复生命', dur: 16, col: '#6fe08a' },
  { id: 'gold', name: '财神降临', sub: '元宝从天而降', dur: 14, col: '#ffd45a' },
];
function startEvent(id) {
  const def = id ? REVENTS.find((e) => e.id === id) : pick(REVENTS.filter((e) => e.id !== G.lastEv)); G.lastEv = def.id;
  const ev = { id: def.id, name: def.name, col: def.col, dur: def.dur, t: 0, acc: 0, hit: false, x: 0, y: 0 }; banner(def.name, def.sub, def.col); showTip('ev', '随机事件会改变战局，留意屏幕顶部的事件提示');
  if (def.id === 'moon') { sfx('roar'); G.redFlash = 0.8; }
  else if (def.id === 'chest') { const a = rnd(0, TAU); ev.x = P.x + Math.cos(a) * 150; ev.y = P.y + Math.sin(a) * 150; dropItem('chest', ev.x, ev.y); sfx('chest');
    for (let i = 0; i < 7; i++) { const b = i / 7 * TAU; spawnEnemy(G.T > 95 ? 'paper' : 'wisp', ev.x + Math.cos(b) * 70, ev.y + Math.sin(b) * 70); }
    G.fx.push({ t: 'ring', x: ev.x, y: ev.y, r0: 10, r1: 90, life: 0.8, max: 0.8, col: '#ffd45a', w: 5 }); }
  else if (def.id === 'spring') { const a = rnd(0, TAU); ev.x = P.x + Math.cos(a) * 130; ev.y = P.y + Math.sin(a) * 130; ev.r = 75; sfx('level'); }
  else if (def.id === 'thunder') sfx('thunder'); else if (def.id === 'gold') sfx('coin');
  G.ev = ev;
}
function warnStrike(f) {
  if (f.boss) { G.fx.push({ t: 'ring', x: f.x, y: f.y, r0: 6, r1: f.r, life: 0.3, max: 0.3, col: '#ff5a3a', w: 4 }); burst(f.x, f.y, '#ff7a3a', 12, 220); shake(4); const ddx = P.x - f.x, ddy = P.y - f.y; if (!P.dead && ddx * ddx + ddy * ddy < (f.r + P.r) * (f.r + P.r)) hurtPlayer(f.dmg); return; }
  bolt(f.x + rnd(-10, 10), f.y - 420, f.x, f.y, '#fff6a0', 0.3); G.fx.push({ t: 'ring', x: f.x, y: f.y, r0: 6, r1: f.r, life: 0.3, max: 0.3, col: '#ffe86a', w: 4 }); burst(f.x, f.y, '#ffe86a', 12, 220); shake(5);
  for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - f.x, dy = e.y - f.y, rr = f.r + e.r; if (dx * dx + dy * dy < rr * rr) hurt(e, e.boss ? 60 : 200, 0, 0, 0); }
  const dx = P.x - f.x, dy = P.y - f.y; if (!P.dead && dx * dx + dy * dy < (f.r + P.r) * (f.r + P.r)) { hurtPlayer(16 + G.T / 30); if (G.ev) G.ev.hit = true; }
}
function updateEvents(dt) {
  if (!G.ev) {
    if (G.T >= G.nRev && !G.boss && G.winT <= 0) { if (G.nb < BOSS_TIMES.length && BOSS_TIMES[G.nb] - G.T < 20) G.nRev = BOSS_TIMES[G.nb] + 10; else { startEvent(); G.nRev = G.T + rnd(55, 80); } }
    return;
  }
  const ev = G.ev; ev.t += dt;
  if (ev.id === 'thunder') { ev.acc -= dt; if (ev.acc <= 0) { ev.acc = 0.65; const a = rnd(0, TAU), d = Math.random() < 0.5 ? rnd(0, 90) : rnd(60, 300); G.fx.push({ t: 'warn', x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, r: 58, life: 0.95, max: 0.95 }); } }
  else if (ev.id === 'spring') { const dx = P.x - ev.x, dy = P.y - ev.y; if (dx * dx + dy * dy < ev.r * ev.r && !P.dead) { P.hp = Math.min(P.maxhp, P.hp + 8 * dt); if (Math.random() < 0.3 && G.pts.length < 450) G.pts.push({ x: P.x + rnd(-10, 10), y: P.y + 10, vx: 0, vy: -60, life: 0.5, max: 0.5, s: 8, col: '#6fe08a' }); } }
  else if (ev.id === 'gold') { ev.acc -= dt; if (ev.acc <= 0) { ev.acc = 0.16; const a = rnd(0, TAU), d = rnd(40, 220); dropItem('coin', P.x + Math.cos(a) * d, P.y + Math.sin(a) * d, 1); } }
  if (ev.dur && ev.t >= ev.dur || ev.id === 'chest' && ev.t > 0.5) {
    if (ev.id === 'thunder' && !ev.hit) { dropItem('chest', P.x + 40, P.y); banner('雷劫已过', '毫发无伤 · 宝箱奖励', '#bfe0ff'); }
    G.ev = null;
  }
}
function drawEvent() {
  const ev = G.ev; if (!ev) return;
  if (ev.id === 'spring') { ctx.globalCompositeOperation = 'lighter'; drawGlow(ev.x, ev.y, ev.r * 1.5, '#4ae88a', 0.55 + 0.15 * Math.sin(G.T * 4)); ctx.strokeStyle = 'rgba(160,255,190,0.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ev.x, ev.y, ev.r, 0, TAU); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
}

// ===== 画质升级：自适应分辨率 / 石板地面 / 描边 / 光照 / 雾气 / 花瓣 / 拖尾 / 血迹 =====
let perfAcc = 0, perfN = 0;
function perfCheck(raw) {
  perfAcc += raw; perfN++; if (perfN < 120) return; const avg = perfAcc / perfN; perfAcc = 0; perfN = 0;
  if (avg > 0.025 && DPR > 1.5) { DPR = Math.max(1.5, DPR - 0.5); resize(); }
}
function stoneLayer(g, S, pal) {
  const C = 64, n = S / C, blobs = []; for (let i = 0; i < 5; i++) blobs.push([Math.random() * S, Math.random() * S, rnd(110, 190)]);
  for (let cx = 0; cx < n; cx++) for (let cy = 0; cy < n; cy++) {
    const x = cx * C + C / 2, y = cy * C + C / 2; let inside = false;
    for (const b of blobs) for (let dx = -S; dx <= S; dx += S) for (let dy = -S; dy <= S; dy += S) { const ddx = x + dx - b[0], ddy = y + dy - b[1]; if (ddx * ddx + ddy * ddy < b[2] * b[2]) inside = true; }
    if (!inside) continue; const j = () => rnd(-1.5, 1.5), x0 = cx * C + 3 + j(), y0 = cy * C + 3 + j();
    rr(g, x0, y0, C - 6, C - 6, 9); g.fillStyle = grad(g, 0, y0, 0, y0 + C, [[0, pal.lt.replace(/[\d.]+\)$/, '0.34)')], [1, pal.lt.replace(/[\d.]+\)$/, '0.16)')]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0 + 8, y0 + 2); g.lineTo(x0 + C - 14, y0 + 2); g.stroke();
    if (Math.random() < 0.28) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.beginPath(); const px = x0 + rnd(10, C - 16), py = y0 + rnd(8, C - 14); g.moveTo(px, py); g.lineTo(px + rnd(-8, 8), py + rnd(6, 14)); g.lineTo(px + rnd(-10, 10), py + rnd(14, 24)); g.stroke(); }
    if (Math.random() < 0.22) { g.fillStyle = 'rgba(70,140,80,0.22)'; ell(g, x0 + rnd(10, C - 16), y0 + rnd(10, C - 16), rnd(5, 11), rnd(3, 6)); g.fill(); }
  }
}
// 光照 / 雾气 / 花瓣
let lightC = null; const mistCs = [], MIST_COL = ['150,200,185', '190,120,225', '170,215,245', '255,130,60', '240,245,255', '60,200,220'], PETAL_COL = ['#ff9ab5', '#ff3a4a', '#9fd8ff', '#ffb050', '#fff4c0', '#8ae8ff'];
(function () { const n = 512; lightC = makeCanvas(n, n); const g = lightC.getContext('2d'); const gr = g.createRadialGradient(n / 2, n / 2, n * 0.06, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(2,6,10,0.06)'); gr.addColorStop(1, 'rgba(2,6,10,0.42)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); })();
function mistOf(i) { if (!mistCs[i]) { const c = makeCanvas(128, 128), g = c.getContext('2d'); g.fillStyle = rgrad(g, 64, 64, 0, 64, [[0, 'rgba(' + MIST_COL[i] + ',0.55)'], [1, 'rgba(' + MIST_COL[i] + ',0)']]); g.fillRect(0, 0, 128, 128); mistCs[i] = c; } return mistCs[i]; }
const petals = []; for (let i = 0; i < 16; i++) petals.push({ x: Math.random(), y: Math.random(), s: rnd(3, 6), v: rnd(0.04, 0.09), p: rnd(0, 6), r: rnd(0, 6) });
function drawMist(mi, cx, cy) {
  const m = mistOf(mi); ctx.globalAlpha = 0.16;
  for (let i = 0; i < 7; i++) { const sz = Math.max(W, H) * (0.75 + 0.15 * (i % 3)), pw = W + sz, ph = H + sz;
    const px = (((i * 337 + menuT * (7 + i * 2) - cx * 0.3 * zoom) % pw) + pw) % pw - sz / 2, py = (((i * 521 + menuT * (3 + i) - cy * 0.3 * zoom) % ph) + ph) % ph - sz / 2; ctx.drawImage(m, px - sz / 2, py - sz / 2, sz, sz); }
  ctx.globalAlpha = 1;
}
function drawPetals(mi) {
  ctx.fillStyle = PETAL_COL[mi];
  for (const p of petals) { p.y += p.v * 0.016; p.x += Math.sin(menuT * 0.8 + p.p) * 0.0006; if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
    ctx.globalAlpha = 0.55; ctx.save(); ctx.translate(p.x * W, p.y * H); ctx.rotate(p.r + menuT * 0.9); ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(menuT * 1.3 + p.p))); ctx.beginPath(); ctx.moveTo(0, -p.s); ctx.quadraticCurveTo(p.s, 0, 0, p.s * 1.6); ctx.quadraticCurveTo(-p.s, 0, 0, -p.s); ctx.fill(); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function drawAmbient() {
  const cx = G.cam.x, cy = G.cam.y, sx = (P.x - cx) * zoom, sy = (P.y - cy) * zoom, sz = Math.max(W, H) * 2.3;
  drawMist(G.map, cx, cy); drawPetals(G.map); ctx.drawImage(lightC, sx - sz / 2, sy - sz / 2, sz, sz);
}
function drawDecals() {
  if (!G.dec) return;
  for (let i = G.dec.length - 1; i >= 0; i--) { const d = G.dec[i], k = 1 - (G.T - d.t0) / 7; if (k <= 0) { swapRemove(G.dec, i); continue; } ctx.globalAlpha = k * 0.3; ctx.drawImage(glowSpr(d.col), d.x - d.r, d.y - d.r, d.r * 2, d.r * 2); }
  ctx.globalAlpha = 1;
}
function drawFxBack(sw) {
  ctx.globalCompositeOperation = 'lighter';
  if (!P.dead) { drawGlow(P.x, P.y + 4, 38 + Math.sin(menuT * 3) * 3, '#6ac8ff', 0.3); }
  if (sw && sw.pos) { ctx.lineCap = 'round'; for (let i = 0; i < sw.pos.length; i += 3) { const x = sw.pos[i], y = sw.pos[i + 1], R = Math.hypot(x - P.x, y - P.y), ang = Math.atan2(y - P.y, x - P.x), s = R > 85 * P.area ? 1 : -1;
    for (let k = 0; k < 4; k++) { const a0 = s < 0 ? ang - 0.22 * (k + 1) : ang + 0.22 * k, a1 = s < 0 ? ang - 0.22 * k : ang + 0.22 * (k + 1); ctx.strokeStyle = 'rgba(140,225,255,' + (0.55 - 0.13 * k) + ')'; ctx.lineWidth = 7 - 1.6 * k; ctx.beginPath(); ctx.arc(P.x, P.y, R, a0, a1); ctx.stroke(); } } }
  ctx.globalCompositeOperation = 'source-over';
}

// ===== 角色建模（重绘）=====
function drawPlayer(g, st, pal) {
  pal = pal || { r1: '#ffffff', r2: '#a9c8ee', tr: '#2f6fb8', sash: '#c8322c', au: 'rgba(120,220,255,0.45)' };
  g.fillStyle = rgrad(g, 0, 2, 4, 38, [[0, pal.au], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(0, 2, 38, 0, TAU); g.fill();
  g.strokeStyle = pal.sash; g.lineWidth = 3; g.beginPath(); g.moveTo(-10, 0); g.bezierCurveTo(-26, 6, -22, 22, -30, 32); g.moveTo(10, 0); g.bezierCurveTo(26, 6, 22, 22, 30, 32); g.stroke();
  g.save(); g.rotate(0.55); g.fillStyle = '#2a2f3a'; rr(g, -3, -36, 6, 42, 2); g.fill(); g.fillStyle = '#d4a63a'; g.fillRect(-3, -36, 6, 4); g.fillRect(-3, -8, 6, 2.5); g.fillRect(-6, 6, 12, 3);
  g.fillStyle = '#6b3a1d'; g.fillRect(-1.8, 9, 3.6, 9); g.fillStyle = '#d9322c'; g.fillRect(-1, 18, 2, 12); g.restore();
  g.fillStyle = '#10182a'; rr(g, -10, 23 + st, 8, 7, 3); g.fill(); rr(g, 2, 23 - st, 8, 7, 3); g.fill();
  poly(g, [-11, -2, 11, -2, 17, 27, -17, 27]); g.fillStyle = pal.r2; g.fill();
  g.beginPath(); g.moveTo(-12, -3); g.lineTo(12, -3); g.quadraticCurveTo(19, 12, 18, 27); g.lineTo(-18, 27); g.quadraticCurveTo(-19, 12, -12, -3); g.closePath();
  g.fillStyle = grad(g, 0, -3, 0, 27, [[0, pal.r1], [1, pal.r2]]); g.fill(); g.strokeStyle = pal.tr; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = 'rgba(0,0,60,0.18)'; g.lineWidth = 1; g.beginPath(); for (const x of [-9, -3, 4, 10]) { g.moveTo(x, 14); g.lineTo(x * 1.3, 26); } g.stroke();
  g.strokeStyle = pal.tr; g.lineWidth = 3; g.beginPath(); g.moveTo(-7, -3); g.lineTo(2, 12); g.moveTo(7, -3); g.lineTo(-2, 12); g.stroke();
  g.strokeStyle = '#e6c24a'; g.lineWidth = 1; g.beginPath(); g.moveTo(-5.5, -2); g.lineTo(2.5, 11); g.moveTo(5.5, -2); g.lineTo(-2.5, 11); g.stroke();
  g.fillStyle = pal.sash; g.fillRect(-15, 11, 30, 4.5); g.fillStyle = '#e6c24a'; g.fillRect(-2.5, 10.5, 5, 5.5);
  g.strokeStyle = '#d9322c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(8, 15); g.lineTo(9, 24); g.stroke(); g.fillStyle = '#6fe0b0'; ell(g, 9, 26, 2.4, 3.2); g.fill();
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(s * 11, -1); g.quadraticCurveTo(s * 30, 2, s * 27, 19); g.lineTo(s * 17, 15); g.quadraticCurveTo(s * 17, 6, s * 11, 6); g.closePath();
    g.fillStyle = grad(g, 0, 0, 0, 20, [[0, pal.r1], [1, pal.r2]]); g.fill(); g.strokeStyle = pal.tr; g.lineWidth = 1.3; g.stroke();
    g.fillStyle = pal.tr; poly(g, [s * 27, 19, s * 17, 15, s * 18, 19, s * 26, 23]); g.fill(); g.fillStyle = '#f7dcc0'; ell(g, s * 22, 23, 3, 3); g.fill();
  }
  g.fillStyle = '#14181f'; ell(g, 0, -14, 13.5, 12.5); g.fill(); g.fillStyle = '#f7dcc0'; ell(g, 0, -11, 10.5, 10); g.fill();
  g.fillStyle = grad(g, 0, -20, 0, 0, [[0, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,200,170,0)']]); ell(g, 0, -11, 10.5, 10); g.fill();
  g.fillStyle = '#14181f'; g.beginPath(); g.moveTo(-11.5, -12); g.quadraticCurveTo(-8, -22, 0, -22); g.quadraticCurveTo(8, -22, 11.5, -12); g.quadraticCurveTo(8, -15, 5, -13); g.quadraticCurveTo(2, -17, 0, -13); g.quadraticCurveTo(-3, -17, -5, -13); g.quadraticCurveTo(-8, -15, -11.5, -12); g.fill();
  g.beginPath(); g.arc(0, -26, 5, 0, TAU); g.fill(); g.fillStyle = '#e6c24a'; rr(g, -4, -25, 8, 4, 1.5); g.fill(); g.strokeStyle = '#e6c24a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-8, -27); g.lineTo(8, -24); g.stroke();
  g.fillStyle = '#6fe0b0'; g.beginPath(); g.arc(8, -24, 1.6, 0, TAU); g.fill();
  g.strokeStyle = '#d9322c'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(4, -25); g.bezierCurveTo(16, -24, 20, -12, 17, 0); g.moveTo(-4, -25); g.bezierCurveTo(-16, -24, -20, -14, -18, -4); g.stroke();
  for (const s of [-1, 1]) {
    g.fillStyle = '#fff'; ell(g, s * 4.2, -10, 2.4, 2.9); g.fill(); g.fillStyle = grad(g, 0, -12, 0, -7, [[0, '#2a4a8a'], [1, '#0a1428']]); ell(g, s * 4.2, -9.7, 1.7, 2.3); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 3.7, -10.8, 0.7, 0, TAU); g.fill(); g.strokeStyle = '#14181f'; g.lineWidth = 1; g.beginPath(); g.moveTo(s * 2, -13.2); g.lineTo(s * 7, -12.6); g.stroke();
  }
  g.fillStyle = 'rgba(255,110,110,0.38)'; ell(g, -7, -6, 2.6, 1.7); g.fill(); ell(g, 7, -6, 2.6, 1.7); g.fill();
  g.strokeStyle = '#b0503a'; g.lineWidth = 1; g.beginPath(); g.arc(0, -5.2, 1.6, 0.2, Math.PI - 0.2); g.stroke();
}
// 所有模型统一后处理：受光面高光 + 背光面暗部 + 竖向明暗 + 描边
function finishSpr(s, outline, nobevel) {
  try {
    const c = s.c, g = c.getContext('2d'), w = c.width, h = c.height, id = g.getImageData(0, 0, w, h), d = id.data, a = new Uint8Array(w * h), b = new Uint8Array(w * h), k = Math.round(SS * 1.6);
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 170 ? 1 : 0;
    if (!nobevel) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!a[y * w + x]) continue; const i = (y * w + x) * 4, f = 1.1 - 0.22 * (y / h); let r = d[i] * f, gg = d[i + 1] * f, bb = d[i + 2] * f;
      const lit = (y - k < 0 || x - k < 0 || !a[(y - k) * w + x - k]), dark = (y + k >= h || x + k >= w || !a[(y + k) * w + x + k]);
      if (lit) { r += (255 - r) * 0.4; gg += (255 - gg) * 0.4; bb += (255 - bb) * 0.4; } else if (dark) { r *= 0.7; gg *= 0.7; bb *= 0.74; }
      d[i] = Math.min(255, r); d[i + 1] = Math.min(255, gg); d[i + 2] = Math.min(255, bb);
    }
    if (outline) {
      const rad = SS;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let q = -rad; q <= rad && !v; q++) { const xx = x + q; if (xx >= 0 && xx < w && a[y * w + xx]) v = 1; } b[y * w + x] = v; }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let q = -rad; q <= rad && !v; q++) { const yy = y + q; if (yy >= 0 && yy < h && b[yy * w + x]) v = 1; } if (v && !a[y * w + x]) { const i = (y * w + x) * 4; d[i] = 14; d[i + 1] = 8; d[i + 2] = 20; d[i + 3] = 255; } }
    }
    g.putImageData(id, 0, 0); s.f = null;
  } catch (e) {}
}
function finishSprites() {
  const OUT = ['jiangshi', 'paper', 'fox', 'lion', 'ox', 'horse', 'bossZ', 'bossF', 'bossT', 'bossB', 'bossW', 'bossN', 'bossD', 'bai', 'hei', 'p0', 'p1', 'p0_1', 'p1_1', 'p0_2', 'p1_2', 'p0_3', 'p1_3', 'p0_4', 'p1_4'];
  Object.keys(SPR).forEach((key) => { if (key === 'shadow' || key === 'bagua' || key === 'ice') return; finishSpr(SPR[key], OUT.indexOf(key) >= 0); });
}
// ===== UI 重绘：文字 / 面板 / 按钮 / 选择框 =====
const FONT_UI = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif'; let pressed = null;
function txt(s, x, y, size, col, align, outline) {
  ctx.font = 'bold ' + size + 'px ' + (size >= 22 ? FONT : FONT_UI); ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const gold = col === '#f4d98a' && size >= 20;
  if (outline) { ctx.lineWidth = Math.max(2.5, size / 5); ctx.strokeStyle = outline; ctx.strokeText(s, x, y); }
  if (gold) { const gr = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2); gr.addColorStop(0, '#fff6cf'); gr.addColorStop(0.5, '#f4d98a'); gr.addColorStop(1, '#c8902a'); ctx.fillStyle = gr; ctx.shadowColor = 'rgba(255,190,70,0.65)'; ctx.shadowBlur = size / 3; }
  else ctx.fillStyle = col;
  ctx.fillText(s, x, y); ctx.shadowBlur = 0; ctx.shadowColor = 'rgba(0,0,0,0)';
}
function panel(x, y, w, h, col, a) {
  col = col || '#c9a24a'; a = a || 0.9; rr(ctx, x + 1, y + 4, w, h, 12); ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fill();
  rr(ctx, x, y, w, h, 12); ctx.fillStyle = grad(ctx, 0, y, 0, y + h, [[0, 'rgba(34,50,56,' + a + ')'], [1, 'rgba(8,12,16,' + a + ')']]); ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, 12); ctx.clip(); ctx.fillStyle = grad(ctx, 0, y, 0, y + h * 0.4, [[0, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']]); ctx.fillRect(x, y, w, h * 0.4); ctx.restore();
  ctx.strokeStyle = col; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 12); ctx.stroke(); ctx.strokeStyle = 'rgba(255,230,160,0.2)'; ctx.lineWidth = 1; rr(ctx, x + 4, y + 4, w - 8, h - 8, 9); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = 3; const L = Math.min(14, h / 4), o = 7;
  [[x + o, y + o, 1, 1], [x + w - o, y + o, -1, 1], [x + o, y + h - o, 1, -1], [x + w - o, y + h - o, -1, -1]].forEach((p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1] + p[3] * L); ctx.lineTo(p[0], p[1]); ctx.lineTo(p[0] + p[2] * L, p[1]); ctx.stroke(); });
}
function button(x, y, w, h, label, cb, o) {
  o = o || {}; buttons.push({ x, y, w, h, cb }); const pr = pressed && pressed.x === x && pressed.y === y && menuT - pressed.t < 0.14, r = Math.min(h / 2.6, 16), dy = pr ? 2 : 0;
  rr(ctx, x, y + 4, w, h, r); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  rr(ctx, x, y + dy, w, h, r); ctx.fillStyle = o.dis ? grad(ctx, 0, y, 0, y + h, [[0, '#4a5058'], [1, '#2a2e34']]) : grad(ctx, 0, y, 0, y + h, [[0, o.c1 || '#e0423f'], [0.55, o.c2 || '#8e191c'], [1, o.c2 || '#6a1012']]); ctx.fill();
  ctx.save(); rr(ctx, x, y + dy, w, h, r); ctx.clip(); ctx.fillStyle = grad(ctx, 0, y, 0, y + h * 0.55, [[0, 'rgba(255,255,255,' + (o.dis ? 0.08 : 0.34) + ')'], [1, 'rgba(255,255,255,0)']]); ctx.fillRect(x, y + dy, w, h * 0.55); ctx.restore();
  ctx.strokeStyle = o.dis ? '#707880' : '#f0cf6a'; ctx.lineWidth = 2.5; rr(ctx, x, y + dy, w, h, r); ctx.stroke(); ctx.strokeStyle = 'rgba(255,240,190,0.45)'; ctx.lineWidth = 1; rr(ctx, x + 3.5, y + 3.5 + dy, w - 7, h - 7, Math.max(2, r - 3)); ctx.stroke();
  txt(label, x + w / 2, y + h / 2 + 1 + dy, o.size || Math.round(h * 0.42), o.dis ? '#9aa0a8' : '#fff3cc', 'center', o.dis ? null : 'rgba(40,6,8,0.85)');
}
function icon(x, y, r, ch, col) {
  ctx.globalCompositeOperation = 'lighter'; drawGlow(x, y, r * 1.8, col, 0.25); ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = rgrad(ctx, x - r * 0.3, y - r * 0.35, 1, r * 1.1, [[0, '#3a4c58'], [1, '#0c1218']]); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r - 4, 0, TAU); ctx.stroke();
  txt(ch, x, y + 1, r * 1.05, col, 'center', 'rgba(0,0,0,0.8)');
}
function chip(x, y, w, h, label, sub, on, locked, cb) {
  buttons.push({ x, y, w, h, cb }); const r = Math.min(10, h / 3);
  if (on) { ctx.globalCompositeOperation = 'lighter'; drawGlow(x + w / 2, y + h / 2, Math.max(w, h) * 0.8, '#ff5a3a', 0.28); ctx.globalCompositeOperation = 'source-over'; }
  rr(ctx, x, y, w, h, r); ctx.fillStyle = on ? grad(ctx, 0, y, 0, y + h, [[0, '#d8403c'], [1, '#7a1417']]) : grad(ctx, 0, y, 0, y + h, [[0, 'rgba(34,48,54,0.92)'], [1, 'rgba(10,14,18,0.92)']]); ctx.fill();
  if (on) { ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip(); ctx.fillStyle = grad(ctx, 0, y, 0, y + h * 0.5, [[0, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]); ctx.fillRect(x, y, w, h * 0.5); ctx.restore(); }
  ctx.strokeStyle = on ? '#ffe070' : locked ? '#59606a' : '#9a7a32'; ctx.lineWidth = on ? 2.5 : 1.5; rr(ctx, x, y, w, h, r); ctx.stroke();
  txt(label, x + w / 2, y + (sub ? h * 0.36 : h / 2), Math.min(16, h * 0.36), locked ? '#8a9098' : '#fff', 'center', on ? 'rgba(40,6,8,0.8)' : null);
  if (sub) txt(sub, x + w / 2, y + h * 0.72, Math.min(12, h * 0.26), locked ? '#e0b858' : '#a8bcc6', 'center');
}
function drawCard(x, y, w, h, c, i, cb) {
  panel(x, y, w, h, c.col, 0.95); buttons.push({ x, y, w, h, cb }); ctx.fillStyle = c.col; ctx.globalAlpha = 0.9; rr(ctx, x + 3, y + 12, 4, h - 24, 2); ctx.fill(); ctx.globalAlpha = 1;
  icon(x + 46, y + h / 2, 28, c.ico, c.col); txt(c.name, x + 88, y + h * 0.3, 20, '#ffffff', 'left', 'rgba(0,0,0,0.7)');
  c = Object.assign({ tag: '机缘' }, c); ctx.font = 'bold 12px ' + FONT_UI; const tw = ctx.measureText(c.tag).width + 18, tx = x + w - 16 - tw, ty = y + h * 0.3 - 11;
  ctx.globalAlpha = 0.28; ctx.fillStyle = c.col; rr(ctx, tx, ty, tw, 22, 11); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = c.col; ctx.lineWidth = 1.2; rr(ctx, tx, ty, tw, 22, 11); ctx.stroke(); txt(c.tag, tx + tw / 2, ty + 11.5, 12, '#fff', 'center');
  txt(c.desc, x + 88, y + h * 0.68, 14, '#cfdee6', 'left'); txt(String(i + 1), x + w - 16, y + h - 16, 12, 'rgba(255,255,255,0.35)', 'right');
}
finishSprites();

// ===== 3D 建模：低面数网格 + 软件光栅化，按需渲染 8 方向 × 4 帧精灵 =====
const S3 = 2, M3 = {}, CAM = { th: 0.62 };
const hexRGB = (h) => { if (Array.isArray(h)) return h; const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const E = (rx, ry, rz, p, c, o) => Object.assign({ k: 'ell', d: [rx, ry, rz], p, c }, o);
const Cy = (r1, r2, h, p, c, o) => Object.assign({ k: 'cyl', d: [r1, r2, h], p, c }, o);
const Bx = (w, h, d, p, c, o) => Object.assign({ k: 'box', d: [w, h, d], p, c }, o);
function rotP(v, r) {
  let [x, y, z] = v; if (r[2]) { const c = Math.cos(r[2]), s = Math.sin(r[2]); [x, y] = [x * c - y * s, x * s + y * c]; }
  if (r[0]) { const c = Math.cos(r[0]), s = Math.sin(r[0]); [y, z] = [y * c - z * s, y * s + z * c]; }
  if (r[1]) { const c = Math.cos(r[1]), s = Math.sin(r[1]); [x, z] = [x * c + z * s, -x * s + z * c]; } return [x, y, z];
}
function meshOf(pt) {
  const rot = pt.rot || [0, 0, 0], pos = pt.p || [0, 0, 0], col = hexRGB(pt.c), faces = [], L = [], seg = pt.seg || 10;
  const T = (v) => { const r = rotP(v, rot); return [r[0] + pos[0], r[1] + pos[1], r[2] + pos[2]]; };
  const add = (vs, n) => { const w = vs.map(T); let nn; if (n) nn = rotP(n, rot); else {
      const a = w[0], b = w[1], c = w[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; nn = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const cx = w.reduce((s, q) => s + q[0], 0) / w.length - pos[0], cy = w.reduce((s, q) => s + q[1], 0) / w.length - pos[1], cz = w.reduce((s, q) => s + q[2], 0) / w.length - pos[2]; if (nn[0] * cx + nn[1] * cy + nn[2] * cz < 0) nn = [-nn[0], -nn[1], -nn[2]]; }
    const l = Math.hypot(nn[0], nn[1], nn[2]) || 1; faces.push({ v: w, n: [nn[0] / l, nn[1] / l, nn[2] / l], c: col, e: pt.e, g: pt.g, b: pt.b || 0 }); };
  if (pt.k === 'ell') { const [rx, ry, rz] = pt.d, R = pt.rings || 7, N = pt.seg || 12, q = (i, j) => { const t = Math.PI * i / R, f = TAU * j / N; return [rx * Math.sin(t) * Math.cos(f), ry * Math.cos(t), rz * Math.sin(t) * Math.sin(f)]; };
    for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { const a = q(i, j), b = q(i + 1, j), c = q(i + 1, j + 1), d = q(i, j + 1), m = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
      add(i === 0 ? [a, b, c] : i === R - 1 ? [a, b, d] : [a, b, c, d], [m[0] / (rx * rx), m[1] / (ry * ry), m[2] / (rz * rz)]); } }
  else if (pt.k === 'cyl') { const [r1, r2, h] = pt.d, q = (j, top) => { const f = TAU * j / seg, r = top ? r2 : r1; return [r * Math.cos(f), top ? h / 2 : -h / 2, r * Math.sin(f)]; };
    for (let j = 0; j < seg; j++) { const a = q(j, 0), b = q(j + 1, 0), c = q(j + 1, 1), d = q(j, 1); add(r2 < 0.01 ? [a, b, d] : [a, b, c, d]); }
    const cap = (top) => { const r = top ? r2 : r1; if (r < 0.01) return; const vs = []; for (let j = 0; j < seg; j++) vs.push(q(j, top)); add(vs, [0, top ? 1 : -1, 0]); }; cap(1); cap(0); }
  else if (pt.k === 'box') { const [w, h, d] = pt.d, x = w / 2, y = h / 2, z = d / 2, V = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
    [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]].forEach((f) => add(f.map((i) => V[i]))); }
  return faces;
}
function render3(faces, yaw, g, sz, yc, rim) {
  const ca = Math.cos(yaw), sa = Math.sin(yaw), ct = Math.cos(CAM.th), st = Math.sin(CAM.th), out = [], Lx = -0.45, Ly = 0.78, Lz = 0.55, k = S3, cx = sz * S3 / 2, cy = sz * S3 / 2;
  for (const f of faces) {
    const nx = f.n[0] * ca + f.n[2] * sa, ny = f.n[1], nz = -f.n[0] * sa + f.n[2] * ca, facing = ny * st + nz * ct; if (facing < -0.04) continue;
    let d = 0; const pts = f.v.map((v) => { const x = v[0] * ca + v[2] * sa, z = -v[0] * sa + v[2] * ca, y = v[1]; d += y * st + z * ct; return [cx + x * k, cy + (-(y - yc) * ct + z * st) * k]; });
    let r = f.c[0], gg = f.c[1], b = f.c[2];
    if (!f.e) { const df = Math.max(0, nx * Lx + ny * Ly + nz * Lz); let lum = 0.46 + 0.74 * df + 0.1 * ny; lum = lum * 0.55 + (Math.round(lum * 3) / 3) * 0.45; const rm = Math.pow(Math.max(0, 1 - facing), 2.2) * 0.22;
      r = r * lum + (rim ? rim[0] * rm : 0); gg = gg * lum + (rim ? rim[1] * rm : 0); b = b * lum + (rim ? rim[2] * rm : 0);
      if (f.g) { const hx = Lx, hy = Ly + st, hz = Lz + ct, hl = Math.hypot(hx, hy, hz), sp = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), 22) * 0.7; r += 255 * sp; gg += 255 * sp; b += 255 * sp; } }
    out.push({ pts, d: d / f.v.length + f.b, col: 'rgb(' + Math.min(255, r | 0) + ',' + Math.min(255, gg | 0) + ',' + Math.min(255, b | 0) + ')' });
  }
  out.sort((a, b) => a.d - b.d); g.lineJoin = 'round'; g.lineWidth = 1.2;
  for (const q of out) { g.beginPath(); g.moveTo(q.pts[0][0], q.pts[0][1]); for (let i = 1; i < q.pts.length; i++) g.lineTo(q.pts[i][0], q.pts[i][1]); g.closePath(); g.fillStyle = q.col; g.fill(); g.strokeStyle = q.col; g.stroke(); }
}
function spr3(name, dir, fr) {
  const m = M3[name], key = dir + '_' + fr; m.cache = m.cache || {}; if (m.cache[key]) return m.cache[key];
  const ph = fr / (m.frames || 4); m.faces = m.faces || {}; if (!m.faces[fr]) { m.faces[fr] = []; m.build(ph).forEach((p) => { meshOf(p).forEach((f) => m.faces[fr].push(f)); }); }
  const c = makeCanvas(m.sz * S3, m.sz * S3), g = c.getContext('2d'); if (m.glow) { g.fillStyle = rgrad(g, c.width / 2, c.height / 2, 0, c.width / 2, [[0, m.glow], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, c.width, c.height); }
  render3(m.faces[fr], dir * Math.PI / 4, g, m.sz, m.yc == null ? 30 : m.yc, m.rim); const s = { c, sz: m.sz, f: null }; finishSpr(s, true, true); return m.cache[key] = s;
}
const faceDir = (ang) => ((Math.round((Math.PI / 2 - ang) / (Math.PI / 4)) % 8) + 8) % 8;

// ===== 人形模型工具 + 主角 / 僵尸 / 纸人 =====
function human(o, p) {
  const s = Math.sin(p * TAU), hop = o.hop ? Math.max(0, s) * 7 : 0, bob = o.hop ? hop : Math.abs(s) * 1.4, ls = o.hop ? 0 : s * 6.5, P = [], sk = o.skin || '#f7dcc0';
  for (const sd of [-1, 1]) { const sw = ls * sd; P.push(E(4.4, 3.8, 7, [sd * 5, 3.4 + Math.max(0, -sw) * 0.3 + hop, 1 + sw], o.boot || '#1c2236')); }
  P.push(Cy(o.skirt || 14.5, 9.8, 21, [0, 17.5 + bob, 0], o.robe1, { seg: 12, g: o.gloss }));
  P.push(Cy(10.3, 10.3, 3.4, [0, 27.5 + bob, 0], o.sash, { seg: 12 })); P.push(Bx(3.2, 4, 1.4, [0, 27.5 + bob, 10.6], o.trim, { b: 2 }));
  P.push(E(9.8, 8.4, 7.8, [0, 33.5 + bob, 0], o.robe2 || o.robe1, { g: o.gloss })); P.push(Cy(3.4, 3.8, 3, [0, 40.5 + bob, 0], sk));
  const trimV = [[-4.2, 0], [4.2, 0]]; P.push(Bx(2.2, 12, 1.2, [-3.2, 34 + bob, 7.4], o.trim, { rot: [0, 0, 0.55], b: 2 })); P.push(Bx(2.2, 12, 1.2, [3.2, 34 + bob, 7.4], o.trim, { rot: [0, 0, -0.55], b: 2 }));
  for (const sd of [-1, 1]) {
    if (o.arms === 'forward') { P.push(E(4.2, 4.2, 9.5, [sd * 9, 33 + bob, 9.5], o.sleeve || o.robe2 || o.robe1)); P.push(E(3.2, 3.2, 3.6, [sd * 9, 33 + bob, 19.5], sk)); }
    else { const sw = -ls * sd * 0.07, ay = 29 + bob; P.push(E(4.8, 9, 5, [sd * (12.5 + Math.sin(sw) * 2), ay - Math.cos(sw) * 1, Math.sin(sw) * 8], o.sleeve || o.robe2 || o.robe1, { rot: [sw, 0, sd * 0.2], g: o.gloss })); P.push(E(3, 3, 3, [sd * (14.5 + Math.sin(sw) * 3), ay - 9.5, Math.sin(sw) * 12], sk)); P.push(Cy(5.2, 5.6, 2, [sd * (14.2 + Math.sin(sw) * 3), ay - 8, Math.sin(sw) * 11], o.trim, { rot: [sw, 0, sd * 0.2] })); }
  }
  const hy = 47 + bob; P.push(E(11.2, 10.8, 10.4, [0, hy, 0], sk));
  if (o.hairBack !== false) P.push(E(12, 11.2, 10.8, [0, hy + 1.2, -2.4], o.hair || '#161a22'));
  if (o.bangs !== false) P.push(E(11.4, 5.2, 6.2, [0, hy + 7.2, 4.4], o.hair || '#161a22', { rot: [0.35, 0, 0] }));
  for (const sd of [-1, 1]) {
    if (o.eyes !== false) { P.push(E(2.5, 3.1, 1, [sd * 4.4, hy - 0.4, 9.8], '#ffffff', { e: 1, b: 3 })); P.push(E(1.8, 2.5, 1, [sd * 4.4, hy - 0.5, 10.1], o.iris || '#1a2c5a', { e: 1, b: 4 })); P.push(E(0.7, 0.7, 0.6, [sd * 4.0 - 0.3, hy + 0.7, 10.5], '#ffffff', { e: 1, b: 5 })); }
    P.push(E(2.7, 1.6, 0.8, [sd * 7.2, hy - 4.2, 8.6], o.blush || '#f2a090', { e: 1, b: 2 }));
  }
  P.push(E(1.8, 0.8, 0.6, [0, hy - 6.2, 9.7], o.mouth || '#b0503a', { e: 1, b: 3 }));
  if (o.hat === 'topknot') { P.push(E(4.8, 4.8, 4.8, [0, hy + 12.2, -1], o.hair || '#161a22')); P.push(Cy(3.4, 3.4, 3, [0, hy + 9.6, -1], '#e6c24a', { g: 1 })); P.push(Cy(0.9, 0.9, 17, [0, hy + 11.5, -1], '#e6c24a', { rot: [0, 0, Math.PI / 2 - 0.12], g: 1 })); P.push(E(1.7, 1.7, 1.7, [8, hy + 10.4, -1], '#6fe0b0', { g: 1 })); }
  if (o.hat === 'official') { P.push(Cy(13.6, 13.6, 2, [0, hy + 6, 0], o.hatc)); P.push(Cy(11.6, 9.2, 11, [0, hy + 12.5, 0], o.hatc)); P.push(Cy(11.8, 11.8, 1.8, [0, hy + 9, 0], o.trim, { g: 1 })); P.push(E(2.6, 2.6, 2.6, [0, hy + 19.5, 0], '#d6231f', { g: 1 })); }
  if (o.hat === 'tall') { P.push(Cy(15, 15, 1.8, [0, hy + 6, 0], o.hatc)); P.push(Bx(15, 28, 15, [0, hy + 20, 0], o.hatc)); for (let i = 0; i < 4; i++) P.push(Bx(10, 2.6, 0.8, [0, hy + 12 + i * 6, 7.8], o.mark, { e: 1, b: 3 })); }
  if (o.hat === 'buns') for (const sd of [-1, 1]) { P.push(E(4.6, 4.6, 4.6, [sd * 10.5, hy + 7, -1], o.hair || '#161a22')); P.push(E(2, 2, 2, [sd * 10.5, hy + 9, 1], '#e8403a', { g: 1 })); }
  if (o.talisman) { P.push(Bx(8.6, 20, 0.8, [0, hy + 1, 10.6], '#f3d85a', { e: 1, b: 6 })); for (let i = 0; i < 4; i++) P.push(Bx(5, 1, 0.5, [0, hy + 7 - i * 4.2, 11.1], '#c8322c', { e: 1, b: 7 })); }
  if (o.back === 'sword') { P.push(Cy(1.8, 1.8, 38, [-5, 38 + bob, -9.5], '#2a2f3a', { rot: [0, 0, 0.55] })); P.push(Cy(2.6, 2.6, 3, [-1.5, 22 + bob, -9.5], '#e6c24a', { rot: [0, 0, 0.55], g: 1 })); P.push(Cy(1, 1, 8, [0.6, 19 + bob, -9.5], '#d9322c', { rot: [0, 0, 0.55] })); }
  if (o.ribbon) for (const sd of [-1, 1]) P.push(Bx(2.2, 15, 1.2, [sd * 5.5, hy - 2, -11.5 - Math.abs(Math.sin(p * TAU)) * 1.5], o.ribbon, { rot: [-0.3 - Math.abs(Math.sin(p * TAU)) * 0.2, 0, sd * 0.12] }));
  return P;
}
const PAL3 = [
  { robe1: '#e8f0ff', robe2: '#f6f9ff', trim: '#2f6fb8', sash: '#c8322c', ribbon: '#d9322c' }, { robe1: '#f5dd8a', robe2: '#fff0b8', trim: '#8a2a8a', sash: '#6a2aa0', ribbon: '#8a2a8a' },
  { robe1: '#e8805a', robe2: '#ffb090', trim: '#7a1c14', sash: '#2a2a2a', ribbon: '#2a2a2a' }, { robe1: '#2a3a5a', robe2: '#f5e6a0', trim: '#c8a020', sash: '#2a2a2a', ribbon: '#e6c24a' }, { robe1: '#a8e8b8', robe2: '#eaffea', trim: '#1f7a3a', sash: '#e8c050', ribbon: '#58b878' }];
PAL3.forEach((pal, i) => { M3['hero' + i] = { sz: 96, yc: 31, rim: [120, 200, 255], glow: 'rgba(120,200,255,0.22)', build: (p) => human(Object.assign({ hat: 'topknot', back: 'sword', gloss: 1 }, pal), p) }; });
M3.jiangshi = { sz: 100, yc: 33, sc: 0.68, rim: [255, 220, 120], build: (p) => human({ hop: 1, arms: 'forward', robe1: '#2f4f86', robe2: '#3a5f9a', sleeve: '#2f4f86', trim: '#d4a63a', sash: '#d4a63a', skin: '#a9cf9a', hat: 'official', hatc: '#1b2233', hair: '#1b2233', bangs: false, hairBack: false, talisman: 1, iris: '#d02020', mouth: '#4a6a40', blush: '#a9cf9a' }, p) };
M3.paper = { sz: 96, yc: 31, sc: 0.66, rim: [255, 120, 100], build: (p) => human({ robe1: '#d63a32', robe2: '#e8504a', trim: '#f3cf5a', sash: '#f3cf5a', skin: '#fbf4e2', hat: 'buns', blush: '#ef4a3f', iris: '#111', mouth: '#d6231f', boot: '#f6efdc', hair: '#17110f' }, p) };

// ===== 其余怪物 3D 模型 =====
function tails3(P, n, fur, tip, p, base) {
  for (let i = 0; i < n; i++) { const a = n === 1 ? 0.5 : (i - (n - 1) / 2) * (n > 3 ? 0.36 : 0.5) + Math.sin(p * TAU + i) * 0.08, b = n === 1 ? 0.8 : 0.55 + (i % 2) * 0.12, rot = [b, a, 0], c = rotP([0, 0, -(n > 3 ? 14 : 10)], rot);
    P.push(E(4.2, 4.2, n > 3 ? 14 : 11, [base[0] + c[0], base[1] + c[1], base[2] + c[2]], fur, { rot, seg: 8, rings: 5 })); const t = rotP([0, 0, -(n > 3 ? 26 : 20)], rot); P.push(E(3.4, 3.4, 4.5, [base[0] + t[0], base[1] + t[1], base[2] + t[2]], tip, { rot, seg: 8, rings: 5 })); }
}
function fox3(p, o) {
  const s = Math.sin(p * TAU), P = [], fur = o.fur || '#f08a2a', cream = '#fff4e6';
  [[-1, 1], [1, -1], [-1, -1], [1, 1]].forEach((q, i) => { const sw = s * 4.5 * q[1]; P.push(Cy(2.4, 2, 8, [q[0] * 5.2, 4 + Math.max(0, sw) * 0.4, (i < 2 ? 6.5 : -6.5) + sw], i % 2 ? cream : fur)); });
  P.push(E(8.6, 8, 12.5, [0, 12.5 + Math.abs(s) * 0.8, 0], fur)); P.push(E(5.4, 5, 5.5, [0, 10.5, 9.5], cream));
  const hy = 19 + Math.abs(s) * 0.8; P.push(E(8.8, 7.8, 8.2, [0, hy, 11.5], fur)); P.push(E(3.6, 3, 4.4, [0, hy - 1.8, 18.6], cream, { seg: 8 })); P.push(E(1.3, 1.1, 1.1, [0, hy - 0.6, 22.8], '#1a1010', { e: 1, b: 3 }));
  for (const sd of [-1, 1]) { P.push(Cy(4.2, 0.3, 10, [sd * 5.2, hy + 9, 10], fur, { rot: [0, 0, -sd * 0.2], seg: 6 })); P.push(Cy(2.4, 0.2, 7, [sd * 5.2, hy + 8, 11.2], '#ff9ab5', { rot: [0, 0, -sd * 0.2], seg: 6, b: 1 })); P.push(E(2, 2.5, 1, [sd * 4.6, hy + 1.2, 18.5], o.eye || '#ffe04a', { e: 1, b: 3 })); P.push(E(0.7, 2, 0.6, [sd * 4.6, hy + 1.2, 19.2], '#111', { e: 1, b: 4 })); }
  P.push(E(1.5, 2.2, 0.7, [0, hy + 6, 19.3], o.mark || '#ff4fa0', { e: 1, b: 3 })); tails3(P, o.tails || 1, fur, o.tip || '#ffffff', p, [0, 14, -9]); return P;
}
M3.fox = { sz: 90, yc: 14, sc: 0.78, rim: [255, 200, 140], glow: 'rgba(200,100,255,0.16)', build: (p) => fox3(p, {}) };
M3.bossF = { sz: 130, yc: 16, sc: 1.2, rim: [255, 200, 255], glow: 'rgba(255,140,220,0.2)', build: (p) => fox3(p, { tails: 9, fur: '#f4f0ff', mark: '#ff3a8a', eye: '#ff8aa0' }) };
M3.wisp = { sz: 60, yc: 18, sc: 0.95, glow: 'rgba(60,240,190,0.5)', frames: 4, build: (p) => { const s = Math.sin(p * TAU), P = [E(10, 11, 10, [0, 14, 0], '#3ee8b8', { g: 1 }), E(6.5, 7, 6.5, [0, 14, 0], '#d8fff0', { e: 1, b: 1 }), Cy(8.5, 0.4, 20, [s * 1.5, 30, 0], '#3ee8b8', { rot: [0, 0, s * 0.2], seg: 8, g: 1 }), Cy(5, 0.3, 12, [-s * 2, 37, 0], '#d8fff0', { e: 1, seg: 8 })];
  for (const sd of [-1, 1]) P.push(E(2, 3.2, 1, [sd * 3.8, 15.5, 9.3], '#06382f', { e: 1, b: 3 })); P.push(E(2.2, 1.1, 0.8, [0, 9, 9.4], '#06382f', { e: 1, b: 3 })); return P; } };
M3.bat = { sz: 70, yc: 20, sc: 0.8, glow: 'rgba(170,90,255,0.3)', rim: [200, 140, 255], build: (p) => { const f = Math.sin(p * TAU) * 0.85 + 0.1, P = [E(6.5, 7.5, 6.5, [0, 20, 0], '#2b1646'), E(5, 5, 5, [0, 27, 3], '#2b1646')];
  for (const sd of [-1, 1]) { P.push(E(15, 1.3, 8, [sd * 13 * Math.cos(f), 20 + 13 * Math.sin(f), -1], '#5b3490', { rot: [0, 0, sd * f] })); P.push(Cy(2.4, 0.2, 7, [sd * 3, 33, 2], '#2b1646', { seg: 5 })); P.push(E(1.3, 1.5, 0.8, [sd * 2.4, 27.5, 7.3], '#ff3030', { e: 1, b: 3 })); }
  P.push(Bx(1, 2.5, 0.6, [-1.2, 23.5, 7.4], '#fff', { e: 1, b: 3 })); P.push(Bx(1, 2.5, 0.6, [1.2, 23.5, 7.4], '#fff', { e: 1, b: 3 })); return P; } };
M3.lion = { sz: 90, yc: 16, sc: 0.8, rim: [200, 220, 210], build: (p) => { const s = Math.sin(p * TAU), P = [], st = '#a3afa9', dk = '#6f7d77';
  for (const sd of [-1, 1]) P.push(E(5, 4, 6.5, [sd * 8, 3.5, 7 + s * sd * 2.5], '#7d8a84')); P.push(E(12.5, 10.5, 13, [0, 14, -3], st));
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; P.push(E(5.6, 5.6, 5.6, [Math.cos(a) * 13, 24 + Math.sin(a) * 11, 6], i % 2 ? dk : '#84928b', { seg: 8, rings: 5 })); }
  P.push(E(12, 11, 10, [0, 24, 8], st, { g: 0 })); P.push(Bx(11, 6, 6, [0, 20, 16], '#8f9c96')); P.push(Bx(6, 3.4, 3, [0, 24, 19.2], dk)); P.push(Bx(14, 3, 1.5, [0, 15.5, 17.2], '#262c2a', { b: 2 }));
  for (const sd of [-1, 1]) { P.push(E(3, 3.4, 1.2, [sd * 5.6, 28, 16.6], '#ff4030', { e: 1, b: 3 })); P.push(Bx(8, 2.4, 2, [sd * 5.6, 31.5, 15.5], dk, { rot: [0, 0, -sd * 0.15], b: 1 })); P.push(Bx(1.6, 2.6, 1, [sd * 3, 14.6, 17.6], '#eef3ee', { e: 1, b: 3 })); }
  P.push(E(5, 2.2, 3, [-5, 33, 8], '#4f9a5a', { e: 0 })); return P; } };
function ox3(p, o) {
  const P = human(Object.assign({ eyes: false, hairBack: false, bangs: false, blush: o.skin, mouth: '#222' }, o), p), hy = 47 + Math.abs(Math.sin(p * TAU)) * 1.4;
  if (o.horse) { P.push(E(8.5, 12, 8.5, [0, hy - 5, 8], o.skin2)); for (let i = 0; i < 5; i++) P.push(Bx(3.6, 3.4, 5, [0, hy + 10 - i * 4.5, -4 - i * 0.6], '#c0392b', { rot: [-0.3, 0, 0] })); for (const sd of [-1, 1]) P.push(Cy(3.2, 0.3, 9, [sd * 6, hy + 13, 1], o.skin, { seg: 6 })); }
  else { P.push(E(7, 5.6, 6, [0, hy - 3.4, 10], o.skin2)); P.push(E(2.4, 2.4, 0.7, [0, hy - 6.5, 15.6], '#e6c24a', { g: 1, b: 2 })); for (const sd of [-1, 1]) { P.push(Cy(3, 0.5, 14, [sd * 10.5, hy + 8, 1], '#efe6c8', { rot: [0, 0, -sd * 0.55], seg: 7 })); P.push(Cy(2, 0.3, 9, [sd * 16.4, hy + 16.5, 1], '#efe6c8', { rot: [0, 0, -sd * 0.12], seg: 7 })); P.push(E(5.4, 2.4, 3.2, [sd * 12.6, hy + 1, 0], o.skin, { rot: [0, 0, sd * 0.3] })); } }
  for (const sd of [-1, 1]) { P.push(E(2.2, 2.6, 1, [sd * 5.4, hy + 1.6, 9.2], '#ff3a30', { e: 1, b: 3 })); P.push(Bx(1.4, 3.4, 1, [sd * 2.6, hy - 9.5, 11.2], '#fff', { e: 1, b: 3 })); }
  P.push(Cy(1.1, 1.1, 54, [24, 27, 8], '#6b4a2a')); [-5, 0, 5].forEach((x) => P.push(Cy(0.9, 0.2, 11, [24 + x, 59, 8], '#e0c060', { seg: 5, g: 1 }))); P.push(Bx(11, 1.6, 1.6, [24, 54, 8], '#e0c060')); return P;
}
M3.ox = { sz: 110, yc: 33, sc: 0.82, rim: [140, 190, 255], build: (p) => ox3(p, { robe1: '#2a3550', robe2: '#34425f', trim: '#d4a63a', sash: '#8a1f1f', skin: '#3d5a8a', skin2: '#6d8fc0' }) };
M3.horse = { sz: 110, yc: 33, sc: 0.82, rim: [255, 190, 150], build: (p) => ox3(p, { horse: 1, robe1: '#4a2a2a', robe2: '#5e3434', trim: '#d4a63a', sash: '#d4a63a', skin: '#8a5a44', skin2: '#a87a60' }) };
const wuch = (white) => (p) => { const P = human({ hat: 'tall', hatc: white ? '#f2f2f8' : '#16161e', mark: white ? '#c8322c' : '#e8e8f0', robe1: white ? '#f2f2f8' : '#1a1a24', robe2: white ? '#e8e8f2' : '#24242e', trim: white ? '#8a8aa0' : '#6a6a86', sash: '#c8322c', skin: white ? '#e8e4f0' : '#6a6a86', hair: '#111', blush: white ? '#e8e4f0' : '#6a6a86', iris: '#111', mouth: '#111' }, p), hy = 47 + Math.abs(Math.sin(p * TAU)) * 1.4;
  P.push(Bx(1.8, 10, 0.8, [0, hy - 11, 10.6], '#d6231f', { e: 1, b: 4 })); P.push(Cy(1.1, 1.1, 54, [24, 27, 8], '#6b4a2a')); P.push(Bx(8, 8, 1.4, [24, 55, 8], white ? '#14141c' : '#e8e8f0')); return P; };
M3.bai = { sz: 120, yc: 36, sc: 0.78, rim: [220, 220, 255], glow: 'rgba(220,220,255,0.18)', build: wuch(true) }; M3.hei = { sz: 120, yc: 36, sc: 0.78, rim: [140, 140, 200], glow: 'rgba(90,90,140,0.25)', build: wuch(false) };

// ===== 妖王 3D 模型 =====
M3.bossZ = { sz: 110, yc: 34, sc: 1.35, rim: [255, 200, 90], glow: 'rgba(255,200,60,0.16)', build: (p) => human({ hop: 1, arms: 'forward', robe1: '#6a2a8a', robe2: '#7a3a9a', sleeve: '#5a2078', trim: '#ffd54a', sash: '#ffd54a', skin: '#c8e0b0', hat: 'official', hatc: '#2a1030', hair: '#2a1030', bangs: false, hairBack: false, talisman: 1, iris: '#ff2020', mouth: '#4a6a40', blush: '#c8e0b0', gloss: 1 }, p) };
M3.bossW = { sz: 120, yc: 34, sc: 1.2, rim: [200, 255, 210], glow: 'rgba(120,255,140,0.2)', build: (p) => { const P = human({ robe1: '#e8dff0', robe2: '#f6eef2', trim: '#7a5a90', sash: '#9a80b0', skin: '#ece6d0', hair: '#0e0e16', eyes: false, bangs: false, blush: '#ece6d0', mouth: '#2a2a2a', hat: 'none', gloss: 1 }, p), hy = 47 + Math.abs(Math.sin(p * TAU)) * 1.4;
  P.push(E(15, 30, 7, [0, 34, -10], '#0e0e16', { rot: [0.06, 0, 0] })); P.push(E(12, 7, 8, [0, hy + 8, 3], '#0e0e16'));
  for (const sd of [-1, 1]) { P.push(E(3.2, 3.8, 1.2, [sd * 4.4, hy + 0.5, 9.6], '#10140e', { e: 1, b: 3 })); P.push(E(1.7, 2, 1, [sd * 4.4, hy + 0.5, 10.2], '#a8ffb0', { e: 1, b: 4 })); P.push(Cy(0.8, 0.1, 8, [sd * 15.5, 18, 6], '#ece6d0', { rot: [1.2, 0, 0], seg: 5 })); P.push(Cy(0.8, 0.1, 8, [sd * 13.5, 18, 7], '#ece6d0', { rot: [1.2, 0, 0], seg: 5 })); }
  P.push(Bx(2, 2.4, 1, [0, hy - 2.4, 10.4], '#2a2a2a', { e: 1, b: 3 })); for (let i = -2; i <= 2; i++) P.push(Bx(1, 3, 0.8, [i * 1.6, hy - 6, 10], '#2a2a2a', { e: 1, b: 3 })); P.push(E(3, 3, 1.4, [8.5, hy + 5.5, 9.5], '#d6231f', { e: 1, b: 4 })); return P; } };
M3.bossN = { sz: 130, yc: 36, sc: 1.4, rim: [255, 150, 90], glow: 'rgba(255,110,40,0.22)', build: (p) => { const P = ox3(p, { robe1: '#8a1f1f', robe2: '#a02828', trim: '#ffd54a', sash: '#ffd54a', skin: '#3a2a6a', skin2: '#5a4a8a', gloss: 1 }), hy = 47 + Math.abs(Math.sin(p * TAU)) * 1.4; for (let i = -2; i <= 2; i++) P.push(Cy(2.4, 0.3, 8 - Math.abs(i), [i * 4.5, hy + 13, 0], '#ffd54a', { g: 1, seg: 6 })); return P; } };
M3.bossD = { sz: 176, yc: 22, sc: 1.02, rim: [200, 245, 255], glow: 'rgba(120,230,255,0.22)', build: (p) => { const s = Math.sin(p * TAU), P = [];
  for (let i = 0; i < 6; i++) { const r = 15 - i * 1.4; P.push(E(r, r, r, [Math.sin(i * 0.9 + p * TAU) * 6, 15 + Math.sin(i * 0.7 + p * TAU) * 3, -16 - i * 13], i % 2 ? '#5fb8e0' : '#8fd8f8', { g: 1, seg: 10, rings: 6 })); }
  for (let i = 0; i < 9; i++) { const a = -0.2 + i / 8 * (Math.PI + 0.4); P.push(Cy(5, 0.3, 15, [Math.cos(a) * 21, 26 + Math.sin(a) * 15, -4], i % 2 ? '#bff4ff' : '#6ac8f0', { rot: [0, 0, a - Math.PI / 2], seg: 6 })); }
  P.push(E(20, 17, 19, [0, 24 + s, 4], '#7fd8f0', { g: 1 })); P.push(E(10.5, 7, 10, [0, 19 + s, 21], '#a8ecff', { g: 1 })); P.push(Bx(15, 2.2, 2, [0, 15 + s, 28.5], '#10243a', { e: 1, b: 3 }));
  for (const sd of [-1, 1]) { P.push(E(4, 3.4, 1.3, [sd * 10.5, 29 + s, 20], '#ffe070', { e: 1, b: 3 })); P.push(E(0.8, 3.2, 1, [sd * 10.5, 29 + s, 20.6], '#000', { e: 1, b: 4 })); P.push(E(1.6, 1.4, 1, [sd * 3.2, 21 + s, 30.5], '#134060', { e: 1, b: 3 })); P.push(Cy(3.2, 0.4, 22, [sd * 12, 44 + s, 0], '#dff8ff', { rot: [0, 0, -sd * 0.5], seg: 6, g: 1 })); P.push(Cy(1.8, 0.3, 11, [sd * 20, 47 + s, 0], '#dff8ff', { rot: [0, 0, -sd * 1.0], seg: 6 })); P.push(Cy(0.8, 0.3, 30, [sd * 14, 17 + s, 26], '#8fe8ff', { rot: [1.35, 0, sd * 0.5 + Math.sin(p * TAU) * 0.1], seg: 5 })); P.push(Cy(1.4, 0.1, 6, [sd * 6, 13.6 + s, 28.5], '#fff', { rot: [Math.PI, 0, 0], seg: 5, b: 2 })); }
  P.push(E(5, 5, 5, [0, 8, 34], '#ffffff', { e: 1, b: 2 })); return P; } };
M3.bossT = { sz: 140, yc: 34, sc: 1.2, rim: [200, 255, 200], glow: 'rgba(100,255,120,0.16)', build: (p) => { const s = Math.sin(p * TAU), P = [Cy(17, 22, 44, [0, 22, 0], '#6b4a2e', { seg: 9 })];
  for (let i = 0; i < 6; i++) P.push(Bx(4, 40, 3, [Math.cos(i * 1.05) * 17.5, 22, Math.sin(i * 1.05) * 17.5], '#4a3220', { rot: [0, -i * 1.05, 0] })); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; P.push(Cy(6, 0.5, 18, [Math.cos(a) * 22, 4, Math.sin(a) * 22], '#4a3220', { rot: [Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0], seg: 5 })); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P.push(E(16, 14, 16, [Math.cos(a) * 17, 60 + Math.sin(i * 2) * 4 + s * 0.8, Math.sin(a) * 17], i % 2 ? '#1f6a3a' : '#2f8a52', { seg: 9, rings: 6 })); } P.push(E(20, 15, 20, [0, 68 + s, 0], '#3a9a5c', { seg: 10, rings: 6 }));
  for (const sd of [-1, 1]) { P.push(Cy(4.4, 3, 30, [sd * 24, 38 + s * 2, 4], '#5b3a22', { rot: [0, 0, sd * 1.15 + s * 0.1], seg: 6 })); P.push(E(8, 5, 8, [sd * 36, 52 + s * 2, 4], '#2f8a52', { seg: 8, rings: 5 })); P.push(E(3.8, 5, 1.6, [sd * 7.5, 38, 17], '#6bff7a', { e: 1, b: 3 })); P.push(Bx(1.6, 22, 1, [sd * 12 + sd * 6, 52, 15], '#d6231f', { e: 1, b: 2, rot: [0, 0, sd * 0.05] })); }
  P.push(Bx(14, 5, 2, [0, 28, 17.5], '#1a0d06', { e: 1, b: 3 })); for (let i = -2; i <= 2; i++) P.push(Cy(1.4, 0.1, 4, [i * 2.8, 30.5, 18], '#e8d8b0', { rot: [Math.PI, 0, 0], seg: 4, b: 4 })); return P; } };
M3.bossB = { sz: 150, yc: 26, sc: 1.2, rim: [255, 200, 120], glow: 'rgba(255,90,60,0.22)', build: (p) => { const s = Math.sin(p * TAU), br = 1 + s * 0.02, P = [E(26, 16, 22, [0, 13, -16], '#256a5a', { g: 1 })];
  for (const sd of [-1, 1]) { P.push(E(7, 5, 10, [sd * 15, 5, 8 + s * sd * 2], '#2f7a6a')); P.push(E(7, 5, 10, [sd * 15, 5, -26 - s * sd * 2], '#2f7a6a')); }
  P.push(E(25 * br, 20 * br, 19, [0, 28, 0], '#2f8a78', { g: 1 })); P.push(Bx(24, 6, 6, [0, 20, 15], '#1c5a4c')); P.push(Bx(34, 6, 4, [0, 14.5, 16], '#4a0d0d', { e: 1, b: 3 }));
  for (const sd of [-1, 1]) { P.push(Bx(20, 5, 6, [sd * 11.5, 38, 13], '#10332d', { rot: [0, 0, sd * 0.35], b: 1 })); P.push(E(7, 7, 2, [sd * 11.5, 31, 17.2], '#fff7d0', { e: 1, b: 3 })); P.push(E(4, 4, 1.2, [sd * 11.5, 31, 18.4], '#e0261c', { e: 1, b: 4 })); P.push(E(1.6, 1.6, 1, [sd * 11.5, 31, 19.2], '#000', { e: 1, b: 5 }));
    P.push(Cy(6, 0.6, 28, [sd * 17, 49, 0], '#d4a63a', { rot: [0, 0, -sd * 0.6], seg: 7, g: 1 })); P.push(Cy(3, 0.4, 14, [sd * 27, 59, 0], '#d4a63a', { rot: [0, 0, -sd * 0.9], seg: 7, g: 1 })); P.push(Cy(2.4, 0.2, 10, [sd * 11, 11.5, 17.5], '#fff3d0', { rot: [Math.PI, 0, 0], seg: 5, b: 4 }));
    for (let i = 0; i < 4; i++) P.push(Bx(5, 1, 1, [sd * (22 + (i % 2) * 1.5), 22 + i * 3, 11], '#e6be50', { e: 1, b: 2, rot: [0, 0, i * 0.5] })); }
  P.push(E(8, 5.6, 5, [0, 22.5, 19], '#10332d', { e: 0, b: 2 })); P.push(Cy(2.4, 0.2, 10, [0, 11, 18], '#fff3d0', { rot: [Math.PI, 0, 0], seg: 5, b: 4 })); return P; } };

// ===== 精灵预热：空闲时逐帧渲染，避免首次出现时卡顿 =====
const warmQ = [];
function queueWarm(name) { const m = M3[name]; if (!m) return; for (let f = 0; f < (m.frames || 4); f++) for (let d = 0; d < 8; d++) warmQ.push([name, d, f]); }
function warmFront(name) { const m = M3[name]; if (!m) return; const q = []; for (let f = 0; f < (m.frames || 4); f++) for (let d = 0; d < 8; d++) q.push([name, d, f]); warmQ.unshift.apply(warmQ, q); }
function warmStep() { const w = warmQ.shift(); if (w) spr3(w[0], w[1], w[2]); }
['hero0', 'wisp', 'bat', 'jiangshi', 'paper', 'fox', 'lion', 'ox', 'bai', 'horse', 'hei'].forEach(queueWarm);

// ===== 第二批内容：新地图 / 新法宝 / 新功法 / 大招与瞬步 / 共鸣 / 词缀 =====
(function () {
  const V = (p, o) => Object.assign({}, p, o);
  const PF = { base: '#2a1410', lt: 'rgba(210,100,55,0.24)', dk: 'rgba(12,2,0,0.4)', cloud: 'rgba(255,140,60,0.1)', grass: 'rgba(255,120,50,0.4)', flower: 'rgba(255,220,80,0.7)' };
  const PS = { base: '#26323f', lt: 'rgba(235,245,255,0.26)', dk: 'rgba(10,20,40,0.3)', cloud: 'rgba(255,255,255,0.14)', grass: 'rgba(255,240,200,0.4)', flower: 'rgba(255,230,140,0.7)' };
  const PD = { base: '#0e2a3a', lt: 'rgba(60,200,220,0.22)', dk: 'rgba(0,10,20,0.4)', cloud: 'rgba(120,230,255,0.1)', grass: 'rgba(90,230,200,0.45)', flower: 'rgba(255,150,170,0.7)' };
  MAPS.push(
    { name: '火焰山', hp: 1.8, coin: 2, need: '通关「雪域寒潭」解锁', ok: () => save.mapWins[2], gim: 'lava', tip: '地火喷发，留意红色预警', mix: { fox: 2.5, paper: 2 }, bosses: ['bossZ', 'bossF', 'bossW', 'bossN'], pal: PF,
      grounds: [PF, V(PF, { style: 'crack', base: '#1e0e0a', glow: 'rgba(255,110,30,0.9)' }), V(PF, { style: 'brick', base: '#2e1a14', lt: 'rgba(210,120,80,0.24)' }), V(PF, { style: 'cobble', base: '#2a1812' })] },
    { name: '天宫云海', hp: 2.1, coin: 2.4, need: '通关「火焰山」解锁', ok: () => save.mapWins[3], gim: 'wind', tip: '天风猎猎：妖魔更快，经验 +25%', mix: { bat: 3, wisp: 1.5 }, bosses: ['bossT', 'bossW', 'bossF', 'bossB'], pal: PS,
      grounds: [PS, V(PS, { style: 'brick', base: '#2c3a48', lt: 'rgba(240,248,255,0.26)' }), V(PS, { style: 'meadow', base: '#2a4a46', lt: 'rgba(200,255,230,0.22)' }), V(PS, { style: 'cobble', base: '#30404e' })] },
    { name: '龙宫海渊', hp: 2.5, coin: 2.8, need: '通关「天宫云海」解锁', ok: () => save.mapWins[4], gim: 'storm', tip: '海眼惊雷，敌我皆伤', mix: { jiangshi: 2, lion: 2 }, bosses: ['bossF', 'bossT', 'bossZ', 'bossD'], pal: PD,
      grounds: [PD, V(PD, { style: 'cobble', base: '#10303c' }), V(PD, { style: 'crack', base: '#0c2430', glow: 'rgba(80,255,230,0.85)' }), V(PD, { style: 'meadow', base: '#0e3a3a', lt: 'rgba(80,230,190,0.24)' })] }
  );
})();
function ultNeed() { return 100 + 6 * P.lv; }
function applyAffix(e) {
  const k = pick(['rage', 'bomb', 'tough']); e.aff = k;
  if (k === 'rage') { e.affCol = '#ff3a3a'; e.spd *= 1.4; e.hp *= 1.3; e.mhp = e.hp; e.dmg *= 1.2; e.xp *= 2; }
  else if (k === 'bomb') { e.affCol = '#ff9a3a'; e.xp *= 1.5; }
  else { e.affCol = '#c0c8d0'; e.hp *= 3; e.mhp = e.hp; e.xp *= 2.5; e.dmg *= 1.1; }
  showTip('aff', '带光环的妖魔更强：红=狂暴 橙=死亡自爆 灰=厚甲');
}
function killHooks(e) {
  P.ult = Math.min(ultNeed(), P.ult + (e.boss ? 40 : e.elite ? 10 : 1));
  const v = pl('vamp'); if (v) { P.vk = (P.vk || 0) + 1; if (P.vk >= 13 - 2 * v) { P.vk = 0; P.hp = Math.min(P.maxhp, P.hp + 2); } }
  if (e.aff === 'bomb') { for (let i = 0; i < 8; i++) ebullet(e.x, e.y, i / 8 * TAU, 170, e.dmg * 0.6, '#ff9a3a'); G.fx.push({ t: 'ring', x: e.x, y: e.y, r0: 8, r1: 70, life: 0.35, max: 0.35, col: '#ff9a3a', w: 4 }); }
}
// 共鸣
function calcSyn(silent) {
  const L = (id) => { const w = ownedW(id); return w ? w.lv : 0; };
  const sy = { ts: L('sword') >= 4 && L('thunder') >= 4, fb: L('fire') >= 4 && L('bagua') >= 4, ib: L('ice') >= 4 && L('bell') >= 4, all: P.weapons.filter((w) => w.lv >= 5).length >= 4 };
  const names = { ts: '雷剑共鸣：飞剑引雷', fb: '火阵共鸣：八卦阵灼烧 +60%', ib: '冰封共鸣：钟声冻结', all: '万法归宗：全伤害 +12%' };
  const key = Object.keys(sy).filter((k) => sy[k]).join(',');
  if (!silent && key !== P.synS) { const nw = Object.keys(sy).filter((k) => sy[k] && !(P.syn && P.syn[k])); if (nw.length) banner('法宝共鸣', names[nw[0]], '#ffd45a'); }
  P.syn = sy; P.synS = key;
}
// 地图机制
function updateMapGimmick(dt) {
  const m = MAPS[G.map]; if (G.winT > 0) return;
  if (!G.gb) { G.gb = 1; if (m.tip) banner(m.name, m.tip, '#ffd45a'); }
  if (m.gim === 'lava' || m.gim === 'storm') {
    G.gk = (G.gk === undefined ? 6 : G.gk) - dt;
    if (G.gk <= 0) { G.gk = m.gim === 'lava' ? rnd(5, 7) : rnd(7, 9);
      for (let i = 0; i < (m.gim === 'lava' ? 3 : 2); i++) { const lf = 1.2 + i * 0.15; G.fx.push(m.gim === 'lava' ? { t: 'warn', boss: 1, x: P.x + rnd(-220, 220), y: P.y + rnd(-220, 220), r: 62, life: lf, max: lf, dmg: 14 + G.T / 25 } : { t: 'warn', x: P.x + rnd(-200, 200), y: P.y + rnd(-200, 200), r: 60, life: lf, max: lf }); } }
  }
}
// 大招 / 瞬步
function castUlt() {
  if (state !== 'play' || !G || P.dead || P.ult < ultNeed()) return; P.ult = 0; const dmg = (120 + 25 * P.lv) * P.might;
  G.fx.push({ t: 'wave', x: P.x, y: P.y, r: 10, max: 760, spd: 1500, dmg, kb: 600, hit: {}, col: '#ffe08a' });
  const c = G.enemies.filter((e) => !e.dead && Math.abs(e.x - P.x) < VW && Math.abs(e.y - P.y) < VH); shuffle(c);
  for (let i = 0; i < Math.min(10, c.length); i++) { bolt(c[i].x, c[i].y - 420, c[i].x, c[i].y, '#fff6a0', 0.35); hurt(c[i], dmg * 0.8, 0, 0, 0); }
  G.eb.length = 0; P.inv = Math.max(P.inv, 1.2); shake(24); vib(true); sfx('ult'); banner('天罡诛邪', '万邪俯首', '#ffe08a'); G.redFlash = 0;
}
function castDash() {
  if (state !== 'play' || !G || P.dead || P.dashCd > 0) return; let [ix, iy] = moveVec(); if (!ix && !iy) { ix = Math.cos(P.fa); iy = Math.sin(P.fa); } const l = Math.hypot(ix, iy) || 1, v = 700 + 80 * pl('dash');
  P.dvx = ix / l * v; P.dvy = iy / l * v; P.dashT = 0.17; P.inv = Math.max(P.inv, 0.4); P.dashCd = Math.max(1.2, 3.2 - 0.4 * pl('dash')); sfx('dash'); burst(P.x, P.y, '#9fe8ff', 12, 180);
}
SFX.dash = () => { noise(0.12, 0.12, 3000); tone(500, 0.12, 'triangle', 0.1, 900); };
SFX.ult = () => { noise(0.6, 0.35, 2500); tone(110, 0.7, 'sawtooth', 0.25, 40); [523, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, null, i * 0.08)); };
if (!WX) window.addEventListener('keydown', (e) => { if (state !== 'play' || !G) return; if (e.code === 'Space') { castDash(); e.preventDefault(); } else if (e.key.toLowerCase() === 'e') castUlt(); });
function drawSkillBtns() {
  if (state !== 'play') return;
  const mkb = (cx, cy, r, cb) => buttons.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, cb });
  const ub = Math.max(H * 0.2, 150) > 0 ? H - 150 : H - 150, ux = W - 54, uy = ub, dx = W - 128, dy = H - 98, rdy = P.ult >= ultNeed();
  mkb(ux, uy, 38, castUlt); mkb(dx, dy, 32, castDash);
  ctx.save();
  // 大招
  if (rdy) { ctx.globalCompositeOperation = 'lighter'; drawGlow(ux, uy, 62, '#ffd45a', 0.55 + 0.25 * Math.sin(menuT * 8)); ctx.globalCompositeOperation = 'source-over'; }
  ctx.beginPath(); ctx.arc(ux, uy, 34, 0, TAU); ctx.fillStyle = rdy ? '#8a1f1f' : 'rgba(10,16,22,0.78)'; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(ux, uy, 34, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rdy ? '#ffd45a' : '#6ab0ff'; ctx.beginPath(); ctx.arc(ux, uy, 34, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, P.ult / ultNeed())); ctx.stroke();
  txt('诛', ux, uy + 1, 26, rdy ? '#ffe9a8' : '#8fa0aa', 'center', '#000');
  // 瞬步
  const rd = P.dashCd <= 0; ctx.beginPath(); ctx.arc(dx, dy, 28, 0, TAU); ctx.fillStyle = 'rgba(10,16,22,0.78)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(dx, dy, 28, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rd ? '#9fe8ff' : '#556'; ctx.beginPath(); ctx.arc(dx, dy, 28, -Math.PI / 2, -Math.PI / 2 + TAU * (rd ? 1 : 1 - P.dashCd / 3.2)); ctx.stroke();
  txt('闪', dx, dy + 1, 22, rd ? '#dff8ff' : '#778', 'center', '#000');
  ctx.restore();
}
// 新功法
Object.assign(PDEF, {
  vamp: { name: '噬魂珠', ico: '噬', col: '#c04aff', desc: '斩杀妖魔回复生命，等级越高越快' },
  thorn: { name: '荆棘甲', ico: '棘', col: '#ff9a5a', desc: '受击时释放冲击波' },
  critd: { name: '破军诀', ico: '破', col: '#ff5a7a', desc: '暴击伤害 +30%' },
  luck: { name: '福缘', ico: '福', col: '#ffd45a', desc: '元宝、蟠桃、聚灵掉落更多' },
  rage: { name: '狂战血脉', ico: '狂', col: '#ff4a4a', desc: '生命低于一半时伤害 +15%' },
  dash: { name: '凌波步', ico: '凌', col: '#9fe8ff', desc: '瞬步冷却 -0.4 秒，距离更远' },
});
PLIST.push('vamp', 'thorn', 'critd', 'luck', 'rage', 'dash');
// 新法宝
Object.assign(WDEF, {
  lotus: { name: '青莲剑歌', ico: '莲', col: '#8fe8ff', desc: ['剑气斩出，穿透一线', '剑气 +1', '伤害 +30%', '剑气更长更宽', '伤害 +30%', '剑气 +1', '冷却缩短', '大成：四向剑气交织'] },
  tal: { name: '追魂符', ico: '符', col: '#ffe27a', desc: ['符箓飞出，追踪敌人', '符 +1', '伤害 +30%', '符 +1', '追踪更灵，命中爆裂', '符 +2', '伤害 +30%', '大成：符 +2，爆裂更大'] },
  poison: { name: '腐骨毒雾', ico: '毒', col: '#7aff5a', desc: ['抛出毒瓶，留下毒雾', '毒雾范围 +15%', '伤害 +30%', '毒瓶 +1', '毒雾持续更久', '伤害 +30%', '毒瓶 +1', '大成：毒雾扩散，伤害大增'] },
  flag: { name: '聚魂幡', ico: '幡', col: '#c07aff', desc: ['布下幡阵，吸聚妖魔后爆裂', '吸力范围 +10%', '爆裂伤害 +30%', '冷却缩短', '持续时间 +1 秒', '爆裂伤害 +30%', '双幡齐立', '大成：爆裂范围大增'] },
  pet: { name: '灵狐守护', ico: '狐', col: '#ff9ac8', desc: ['灵狐一只，自动扑咬', '灵狐 +1', '伤害 +30%', '扑击更快', '灵狐 +1', '伤害 +30%', '灵狐 +1', '大成：灵狐 +2'] },
});
WLIST.push('lotus', 'tal', 'poison', 'flag', 'pet');
const NEWPJ = {
  beam(p) {
    for (const e of G.enemies) { if (e.dead || p.hit.indexOf(e.id) >= 0) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r; if (dx * dx + dy * dy > rr * rr) continue; p.hit.push(e.id); const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 90); burst(e.x, e.y, '#9fe8ff', 3, 120); }
    return p.life <= 0;
  },
  tal(p, dt) {
    const t = nearest(p.x, p.y, 600);
    if (t) { const a = Math.atan2(t.y - p.y, t.x - p.x); p.vx += Math.cos(a) * p.hom * dt; p.vy += Math.sin(a) * p.hom * dt; }
    const m = 420 / (Math.hypot(p.vx, p.vy) || 1); p.vx *= m; p.vy *= m; p.rot = Math.atan2(p.vy, p.vx);
    for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - p.x, dy = e.y - p.y, rr = e.r + p.r; if (dx * dx + dy * dy > rr * rr) continue;
      const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, p.dmg, dx / d, dy / d, 60); burst(p.x, p.y, '#ffe27a', 4, 140);
      if (p.expl) { G.fx.push({ t: 'ring', x: p.x, y: p.y, r0: 6, r1: p.expl, life: 0.25, max: 0.25, col: '#ffe27a', w: 3 });
        for (const o of G.enemies) { if (o.dead || o === e) continue; const ox = o.x - p.x, oy = o.y - p.y, r2 = p.expl + o.r; if (ox * ox + oy * oy < r2 * r2) hurt(o, p.dmg * 0.6, 0, 0, 0); } }
      return true; }
    return p.life <= 0;
  },
  pbot(p) {
    if (p.life > 0) return false; sfx('boom'); burst(p.x, p.y, '#8aff6a', 14, 200);
    G.fx.push({ t: 'zone', x: p.x, y: p.y, r: p.R, life: p.dur, tick: 0.1, dmg: p.dmg, col: '#7aff5a', pc: '#8aff6a', slow: 0.65 }); return true;
  },
};
const NEWDRAW = {
  beam(p) { ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang); ctx.strokeStyle = 'rgba(150,240,255,0.9)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(-p.r * 0.9, 0, p.r * 1.7, -1.0, 1.0); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore(); drawGlow(p.x, p.y, p.r * 1.8, '#6ae0ff', 0.45); ctx.globalCompositeOperation = 'source-over'; },
  tal(p) { ctx.globalCompositeOperation = 'lighter'; drawGlow(p.x, p.y, 20, '#ffd45a', 0.6); ctx.globalCompositeOperation = 'source-over'; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot || 0); ctx.fillStyle = '#ffe27a'; ctx.fillRect(-8, -4.5, 16, 9); ctx.strokeStyle = '#c8261f'; ctx.lineWidth = 1.5; ctx.strokeRect(-8, -4.5, 16, 9); ctx.fillStyle = '#c8261f'; ctx.fillRect(-3, -3, 2, 6); ctx.fillRect(1, -3, 2, 6); ctx.restore(); },
  pbot(p) { ctx.globalCompositeOperation = 'lighter'; drawGlow(p.x, p.y, 24, '#7aff5a', 0.9); drawGlow(p.x, p.y, 10, '#fff', 1); ctx.globalCompositeOperation = 'source-over'; },
};
const near = (r) => G.enemies.filter((e) => !e.dead && (e.x - P.x) * (e.x - P.x) + (e.y - P.y) * (e.y - P.y) < r * r);
WUPD.lotus = (w, dt) => {
  w.t -= dt; if (w.t > 0) return; const lv = w.lv, t = nearest(P.x, P.y, 520); if (!t) { w.t = 0.3; return; }
  w.t = (2.2 - 0.09 * lv) * P.cdMul; const n = [1, 2, 2, 2, 2, 3, 3, 3][lv - 1], a0 = Math.atan2(t.y - P.y, t.x - P.x), dmg = (30 + 10 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 5 ? 1.3 : 1), big = lv >= 4 ? 1.4 : 1;
  const dirs = []; for (let i = 0; i < n; i++) dirs.push(a0 + (i - (n - 1) / 2) * 0.4); if (lv >= 8) for (let k = 1; k < 4; k++) dirs.push(a0 + k * Math.PI / 2);
  for (const a of dirs) G.pj.push({ k: 'beam', x: P.x, y: P.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, r: 18 * big * Math.max(1, P.area * 0.9), dmg, life: 0.85 * (lv >= 4 ? 1.25 : 1), hit: [], ang: a });
};
WUPD.tal = (w, dt) => {
  w.t -= dt; if (w.t > 0) return; const lv = w.lv; if (!nearest(P.x, P.y, 520)) { w.t = 0.3; return; } w.t = (1.7 - 0.05 * lv) * P.cdMul; const n = [2, 3, 3, 4, 4, 6, 6, 8][lv - 1];
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU); G.pj.push({ k: 'tal', x: P.x, y: P.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, r: 9, life: 3, hom: lv >= 5 ? 4500 : 2800, dmg: (13 + 4 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 7 ? 1.3 : 1), expl: lv >= 5 ? (38 + (lv >= 8 ? 22 : 0)) * P.area : 0 }); }
};
WUPD.poison = (w, dt) => {
  w.t -= dt; if (w.t > 0) return; const lv = w.lv, c = near(380); if (!c.length) { w.t = 0.4; return; } shuffle(c); w.t = (3.0 - 0.1 * lv) * P.cdMul; const n = [1, 1, 1, 2, 2, 2, 3, 4][lv - 1];
  for (let i = 0; i < n; i++) { const t = c[i % c.length], a = Math.atan2(t.y - P.y, t.x - P.x), dd = Math.hypot(t.x - P.x, t.y - P.y);
    G.pj.push({ k: 'pbot', x: P.x, y: P.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, r: 8, life: Math.max(0.15, dd / 320), R: (62 + (lv >= 2 ? 10 : 0) + (lv >= 8 ? 24 : 0)) * P.area, dur: 3 + (lv >= 5 ? 1.5 : 0) + (lv >= 8 ? 1 : 0), dmg: (7 + 2.4 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 6 ? 1.3 : 1) * (lv >= 8 ? 1.4 : 1) }); }
};
WUPD.flag = (w, dt) => {
  w.holes = w.holes || [];
  for (let i = w.holes.length - 1; i >= 0; i--) {
    const h = w.holes[i]; h.t += dt;
    for (const e of G.enemies) { if (e.dead) continue; const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy) || 1; if (d > h.R) continue; const s = Math.min(d, (e.boss ? 40 : e.elite ? 90 : 190) * dt); e.x += dx / d * s; e.y += dy / d * s; }
    if (h.t >= h.dur) {
      G.fx.push({ t: 'ring', x: h.x, y: h.y, r0: 10, r1: h.bR, life: 0.4, max: 0.4, col: '#c07aff', w: 6 }); burst(h.x, h.y, '#c07aff', 24, 300); shake(8); sfx('boom');
      for (const e of G.enemies) { if (e.dead) continue; const dx = e.x - h.x, dy = e.y - h.y, rr = h.bR + e.r; if (dx * dx + dy * dy < rr * rr) { const d = Math.sqrt(dx * dx + dy * dy) || 1; hurt(e, h.dmg, dx / d, dy / d, 220); } }
      w.holes.splice(i, 1);
    }
  }
  w.t -= dt; if (w.t > 0) return; const lv = w.lv, c = near(400); if (!c.length) { w.t = 0.4; return; } shuffle(c); w.t = (7.0 - 0.25 * lv) * P.cdMul;
  const smp = c.slice(0, 25); let best = smp[0], bn = -1; for (const a of smp) { let k = 0; for (const o of c) { const dx = o.x - a.x, dy = o.y - a.y; if (dx * dx + dy * dy < 100 * 100) k++; } if (k > bn) { bn = k; best = a; } }
  const spots = [best]; if (lv >= 7 && c.length > 1) spots.push(c[c.length - 1] === best ? c[0] : c[c.length - 1]);
  for (const t of spots) w.holes.push({ x: t.x, y: t.y, t: 0, dur: 2.2 + (lv >= 5 ? 1 : 0), R: (110 + 10 * lv * (lv >= 2 ? 1 : 0)) * P.area, bR: 70 * (lv >= 8 ? 1.7 : 1) * P.area, dmg: (60 + 18 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 6 ? 1.3 : 1) });
};
WUPD.pet = (w, dt) => {
  w.pets = w.pets || []; const lv = w.lv, n = [1, 2, 2, 2, 3, 3, 4, 6][lv - 1], dmg = (14 + 5 * lv) * P.might * (lv >= 3 ? 1.3 : 1) * (lv >= 6 ? 1.3 : 1);
  while (w.pets.length < n) w.pets.push({ x: P.x, y: P.y, st: 'orbit', cd: rnd(0.2, 1), tgt: null, a: 0, dt: 0 });
  w.pets.forEach((p, i) => {
    const mv = (tx, ty, sp) => { const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, sp * dt); p.x += dx / d * s; p.y += dy / d * s; p.a = Math.atan2(dy, dx); return d; };
    p.cd -= dt;
    if (p.st === 'orbit') { const a = i * TAU / n + G.T * 2; mv(P.x + Math.cos(a) * 54, P.y + Math.sin(a) * 54, 420);
      if (p.cd <= 0) { const t = nearest(p.x, p.y, 300); if (t) { p.st = 'dash'; p.tgt = t; p.dt = 0; } else p.cd = 0.3; } }
    else if (p.st === 'dash') { p.dt += dt; const t = p.tgt; if (!t || t.dead || p.dt > 1.2) { p.st = 'back'; }
      else { const d = mv(t.x, t.y, 640); if (d < t.r + 12) { const dx = t.x - p.x, dy = t.y - p.y, l = Math.hypot(dx, dy) || 1; hurt(t, dmg, dx / l, dy / l, 140); burst(t.x, t.y, '#ff9ac8', 5, 160); if (lv >= 8) G.fx.push({ t: 'ring', x: t.x, y: t.y, r0: 6, r1: 50, life: 0.25, max: 0.25, col: '#ff9ac8', w: 3 }); p.st = 'back'; p.cd = (1.2 - 0.07 * lv) * P.cdMul; } } }
    else { if (mv(P.x, P.y, 560) < 64) p.st = 'orbit'; }
  });
};
function drawNew() {
  for (const w of P.weapons) {
    if (w.id === 'flag' && w.holes) for (const h of w.holes) {
      const k = h.t / h.dur; ctx.fillStyle = rgrad(ctx, h.x, h.y, 0, h.R * 0.7, [[0, 'rgba(8,0,18,0.9)'], [0.6, 'rgba(60,20,110,0.45)'], [1, 'rgba(90,30,150,0)']]); ctx.beginPath(); ctx.arc(h.x, h.y, h.R * 0.7, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(200,140,255,' + (0.5 + 0.4 * k) + ')'; ctx.lineWidth = 2.5;
      for (let j = 0; j < 3; j++) { const r = h.R * (0.25 + 0.22 * j) * (1 - 0.15 * k), a = h.t * (5 - j) + j * 2; ctx.beginPath(); ctx.arc(h.x, h.y, r, a, a + 2.2); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over';
    }
    if (w.id === 'pet' && w.pets) for (const p of w.pets) {
      ctx.globalCompositeOperation = 'lighter'; drawGlow(p.x, p.y, 26, '#ff9ac8', 0.55); ctx.globalCompositeOperation = 'source-over';
      dspr(spr3('fox', faceDir(p.a), Math.floor(G.T * 8) % 4), p.x, p.y - 4, 0.4, false, 0, 0.95);
    }
  }
}
