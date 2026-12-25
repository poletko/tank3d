// V2: touch controls, one set in every view that is played by touch (so two players can share an iPad side by side).
// Left thumb: a stick that appears where it lands. Right thumb: drag to aim. Buttons: fire (can be dragged too), sight, view, pause.
export function makeTouch({ canvas, views, players, playing, onAct, onPause, look }) {
  const hands = new Map();        // pointer id -> what that finger holds
  const state = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, dx: 0, dy: 0, fire: false, tap: false, zoom: false, stick: null }));
  const buttons = v => {
    const u = Math.min(v.w, v.h) / 100, k = Math.max(u, Math.min(7.6, v.w / 62)), R = v.x + v.w, B = v.y + v.h;
    return { fire: [R - 17 * k, B - 21 * k, 10 * k], zoom: [R - 36 * k, B - 11 * k, 6 * k], view: [R - 9 * k, B - 40 * k, 5 * k], pause: [v.x + 8 * k, v.y + 19 * k, 4.2 * k], map: [v.x + 19 * k, v.y + 19 * k, 4.2 * k], ammo: [R - 35 * k, B - 26 * k, 5 * k], item: [R - 23 * k, B - 40 * k, 5 * k] };
  };
  const seat = (x, y) => players().findIndex((t, i) => { const v = views()[i]; return v && t.input === 'touch' && x >= v.x && x < v.x + v.w && y >= v.y && y < v.y + v.h; });
  const reach = v => Math.max(44, Math.min(90, Math.min(v.w, v.h) * .13));
  function down(e) {
    if (e.pointerType === 'mouse' || !playing()) return;
    const i = seat(e.clientX, e.clientY); if (i < 0) return;
    e.preventDefault();
    const v = views()[i], s = state[i], x = e.clientX, y = e.clientY, b = buttons(v);
    const on = Object.keys(b).find(n => Math.hypot(x - b[n][0], y - b[n][1]) < b[n][2] * 1.2);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* the finger is gone already */ }
    if (on === 'pause') return onPause();
    if (on === 'view' || on === 'map' || on === 'ammo' || on === 'item') return onAct(i, on);
    if (on === 'zoom') { s.zoom = !s.zoom; return; }
    if (on === 'fire') { s.fire = s.tap = true; hands.set(e.pointerId, { i, kind: 'fire', x, y }); return; }
    if (x < v.x + v.w * .45 && !s.stick) { s.stick = { x, y, px: x, py: y }; hands.set(e.pointerId, { i, kind: 'stick' }); }
    else hands.set(e.pointerId, { i, kind: 'aim', x, y });
  }
  function move(e) {
    const h = hands.get(e.pointerId); if (!h) return;
    e.preventDefault();
    const s = state[h.i], v = views()[h.i];
    if (h.kind === 'stick') {
      const k = s.stick, r = v ? reach(v) : 60; let dx = e.clientX - k.x, dy = e.clientY - k.y; const d = Math.hypot(dx, dy);
      if (d > r * 1.35) { k.x += dx * (1 - r * 1.35 / d); k.y += dy * (1 - r * 1.35 / d); dx = e.clientX - k.x; dy = e.clientY - k.y; }     // the stick follows a far finger
      k.px = e.clientX; k.py = e.clientY;
      const n = q => { const a = Math.min(1, Math.abs(q) / r); return a < .16 ? 0 : Math.sign(q) * (a - .16) / .84; };
      s.x = n(dx); s.y = n(dy);
    } else { const f = v ? 700 / Math.max(420, Math.min(v.w, 900)) : 1; s.dx += (e.clientX - h.x) * f; s.dy += (e.clientY - h.y) * f; h.x = e.clientX; h.y = e.clientY; }
  }
  function up(e) {
    const h = hands.get(e.pointerId); if (!h) return;
    hands.delete(e.pointerId); const s = state[h.i];
    if (h.kind === 'stick') { s.stick = null; s.x = s.y = 0; }
    if (h.kind === 'fire') s.fire = false;
  }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, up);
  for (const n of ['touchstart', 'touchmove']) canvas.addEventListener(n, e => { if (playing()) e.preventDefault(); }, { passive: false });
  function disc(g, x, y, r, on, col = '200,255,160') {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = on ? `rgba(${col},.42)` : 'rgba(10,18,14,.34)'; g.fill(); g.lineWidth = Math.max(2, r * .06); g.strokeStyle = `rgba(${col},.8)`; g.stroke();
  }
  return {
    // what the player's thumbs say; aim movement is handed over once
    read(i) { const s = state[i], o = { x: s.x, y: s.y, dx: s.dx, dy: s.dy, fire: s.fire || s.tap, zoom: s.zoom }; s.dx = s.dy = 0; s.tap = false; return o; },
    reset() { hands.clear(); for (const s of state) Object.assign(s, { x: 0, y: 0, dx: 0, dy: 0, fire: false, tap: false, zoom: false, stick: null }); },
    buttons,
    draw(g, i, v, ready) {
      const s = state[i], b = buttons(v), r = reach(v);
      g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
      if (s.stick) { disc(g, s.stick.x, s.stick.y, r, false); disc(g, s.stick.x + Math.max(-r, Math.min(r, s.stick.px - s.stick.x)), s.stick.y + Math.max(-r, Math.min(r, s.stick.py - s.stick.y)), r * .45, true); }
      else { g.globalAlpha = .45; disc(g, v.x + r * 1.9, v.y + v.h - r * 2.6, r, false); disc(g, v.x + r * 1.9, v.y + v.h - r * 2.6, r * .4, false); g.globalAlpha = 1; }
      const label = (q, t, size) => { g.font = `700 ${size}px Rajdhani, sans-serif`; g.fillStyle = '#f2f8e8'; g.fillText(t, q[0], q[1] + size * .06); };
      disc(g, ...b.fire, s.fire, ready ? '255,120,90' : '255,200,90'); label(b.fire, 'FIRE', b.fire[2] * .52);
      disc(g, ...b.zoom, s.zoom); label(b.zoom, 'SIGHT', b.zoom[2] * .5);
      disc(g, ...b.view, false); label(b.view, 'VIEW', b.view[2] * .52);
      const q = look(i); disc(g, ...b.ammo, !!q.ammo, q.ammo ? '255,179,64' : undefined); label(b.ammo, q.ammo ? 'EXPL' : 'AP', b.ammo[2] * .55); disc(g, ...b.item, false); label(b.item, q.item || '–', b.item[2] * .75); disc(g, ...b.map, false); label(b.map, 'MAP', b.map[2] * .6);
      disc(g, ...b.pause, false); label(b.pause, 'II', b.pause[2] * .8);
      g.restore();
    },
  };
}
