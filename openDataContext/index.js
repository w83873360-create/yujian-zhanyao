/* 开放数据域：好友排行榜（按「最长坚持秒数」排序） */
const sc = wx.getSharedCanvas();
const cx = sc.getContext('2d');
const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
let cfg = { w: 375, h: 667, top: 20 };
function mmss(t) { t = Math.floor(t); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function draw(list) {
  const dpr = wx.getSystemInfoSync().pixelRatio || 2;
  sc.width = cfg.w * dpr; sc.height = cfg.h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, cfg.w, cfg.h);
  const pw = Math.min(cfg.w - 24, 440), px = (cfg.w - pw) / 2, y0 = cfg.top + 92, rh = 54;
  if (!list.length) { cx.fillStyle = '#9fb0b8'; cx.font = '16px ' + FONT; cx.textAlign = 'center'; cx.fillText('暂无好友数据', cfg.w / 2, y0 + 60); return; }
  list.slice(0, Math.floor((cfg.h - y0 - 80) / rh)).forEach((u, i) => {
    const y = y0 + i * rh;
    cx.fillStyle = 'rgba(14,20,24,0.85)'; cx.fillRect(px, y, pw, rh - 6); cx.strokeStyle = i < 3 ? '#e8c050' : '#6a5a2a'; cx.lineWidth = 1.5; cx.strokeRect(px, y, pw, rh - 6);
    cx.fillStyle = i < 3 ? '#ffd45a' : '#cfe0e8'; cx.font = 'bold 18px ' + FONT; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(String(i + 1), px + 22, y + (rh - 6) / 2);
    if (u.avatarUrl) { const img = wx.createImage(); img.onload = () => cx.drawImage(img, px + 44, y + 5, rh - 16, rh - 16); img.src = u.avatarUrl; }
    cx.fillStyle = '#fff'; cx.font = '15px ' + FONT; cx.textAlign = 'left'; cx.fillText((u.nickname || '').slice(0, 8), px + 44 + rh - 6, y + (rh - 6) / 2);
    cx.fillStyle = '#ffd9a0'; cx.font = 'bold 17px ' + FONT; cx.textAlign = 'right'; cx.fillText(mmss(u.score), px + pw - 14, y + (rh - 6) / 2);
  });
}
function load() {
  wx.getFriendCloudStorage({
    keyList: ['best'],
    success(res) {
      const list = (res.data || []).map((u) => { let s = 0; try { s = Number(JSON.parse(u.KVDataList[0].value).wxgame.score) || 0; } catch (e) {} return { nickname: u.nickname, avatarUrl: u.avatarUrl, score: s }; }).sort((a, b) => b.score - a.score);
      draw(list);
    },
    fail() { draw([]); },
  });
}
wx.onMessage((m) => { if (m && m.type === 'rank') { cfg = { w: m.w, h: m.h, top: m.top || 20 }; load(); } });
