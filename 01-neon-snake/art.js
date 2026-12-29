// Everything you see on the board: worlds, the snake's skin, fruit, enemies, particles
const WORLDS = [
  { name: 'مدينة النيون', kind: 'city', top: '#231a4d', low: '#0b0a1f', glow: '#8b5cff', wall: 318, fruit: 354,
    skin: { dark: '#0b3b2a', edge: '#137a4e', base: '#23b06b', light: '#8df0ae', mark: '#0a4a35', spot: '#d8f26a' } },
  { name: 'الغابة المضيئة', kind: 'forest', top: '#1d4a35', low: '#071a14', glow: '#2ee6a0', wall: 28, fruit: 24,
    skin: { dark: '#3a2208', edge: '#8a5a1e', base: '#c98f3c', light: '#f7d998', mark: '#54300d', spot: '#e9b65c' } },
  { name: 'مملكة الجليد', kind: 'ice', top: '#1f5a86', low: '#08213a', glow: '#5fd4ff', wall: 200, fruit: 340,
    skin: { dark: '#4a0a10', edge: '#a81f27', base: '#e2453f', light: '#ffb09a', mark: '#2a0a10', spot: '#fff1d6' } },
  { name: 'قلب البركان', kind: 'lava', top: '#4a1a14', low: '#150606', glow: '#ff6a2a', wall: 14, fruit: 46,
    skin: { dark: '#1a0f05', edge: '#9a5a08', base: '#f2a516', light: '#ffe69a', mark: '#1f1208', spot: '#ffcf4d' } },
  { name: 'آخر الفضاء', kind: 'space', top: '#321a63', low: '#090516', glow: '#ff5fd8', wall: 262, fruit: 300,
    skin: { dark: '#06323c', edge: '#0f8a96', base: '#25c9c9', light: '#c4fff4', mark: '#4a1d8f', spot: '#ff8be6' } }
];
const ITEM_COLORS = { shield: '#45b8ff', slow: '#a983ff', double: '#ffc531', life: '#ff4f7b' };
const worldOf = level => WORLDS[Math.floor(level / 2) % WORLDS.length];
const TAU = Math.PI * 2, BW = COLS * CELL, BH = ROWS * CELL;
const center = c => ({ x: (c.x + 0.5) * CELL, y: (c.y + 0.5) * CELL });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const clamp01 = v => Math.max(0, Math.min(1, v));
const popIn = t => { t = clamp01(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };

class Art {
  constructor(random = Math.random) {
    this.random = random;
    this.sparks = []; this.floats = []; this.rings = []; this.bulges = [];
    this.shake = this.flash = this.mouth = 0;
    this.wallAge = this.foodAge = this.itemAge = 1;
    this.dust = Array.from({ length: 46 }, () => ({ x: random() * BW, y: random() * BH, z: 0.3 + random() * 0.7, p: random() * TAU }));
  }

  // Turns what happened in the game into effects
  play(events) {
    for (const e of events) {
      const { x, y } = center(e);
      if (e.type === 'eat') {
        this.burst(x, y, ['#ff5a4d', '#ffd98a', '#8fe07a'], 22, 260);
        this.ring(x, y, '#ffe7b0', 70);
        this.floats.push({ x, y, text: '+' + e.points, life: 1 });
        this.bulges.push(0);
      }
      if (e.type === 'item') { this.burst(x, y, ['#ffffff', '#ffe7b0'], 28, 300); this.ring(x, y, '#ffffff', 110); }
      if (e.type === 'shield') { this.burst(x, y, ['#45b8ff', '#d6f1ff'], 44, 420); this.ring(x, y, '#45b8ff', 150); this.shake = 9; }
      if (e.type === 'crash') { this.burst(x, y, ['#ff3b5c', '#ff9a6b'], 60, 480); this.ring(x, y, '#ff3b5c', 200); this.shake = 16; this.flash = 1; this.bulges = []; }
      if (e.type === 'clear') { this.burst(x, y, ['#35f5c4', '#ffd23f', '#ff6fdc', '#ffffff'], 120, 640); this.ring(x, y, '#ffffff', 340); }
    }
  }

  burst(x, y, colors, n, power) {
    for (let i = 0; i < n; i++) {
      const a = this.random() * TAU, v = power * (0.2 + this.random() * 0.8);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, size: 2 + this.random() * 4, color: colors[i % colors.length] });
    }
  }
  ring(x, y, color, size) { this.rings.push({ x, y, color, size, life: 1 }); }

  animate(dt) {
    for (const s of this.sparks) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 1 - 2.4 * dt; s.vy = s.vy * (1 - 2.4 * dt) + 260 * dt;
      s.life -= dt * 1.6;
    }
    for (const f of this.floats) { f.y -= 55 * dt; f.life -= dt * 1.1; }
    for (const r of this.rings) r.life -= dt * 2.2;
    for (const d of this.dust) { d.y -= 16 * d.z * dt; if (d.y < 0) d.y += BH; }
    this.bulges = this.bulges.map(b => b + 330 * dt).filter(b => b < 2200);
    for (const k of ['sparks', 'floats', 'rings']) this[k] = this[k].filter(o => o.life > 0);
    this.shake = Math.max(0, this.shake - 38 * dt);
    this.flash = Math.max(0, this.flash - 2.5 * dt);
    this.wallAge += dt * 2.6; this.foodAge += dt * 2.8; this.itemAge += dt * 2.8;
    this.mouth += ((this.hungry ? 1 : 0) - this.mouth) * Math.min(1, dt * 14);
  }

  // Restarts the entrance animations when something new appears
  watch(game) {
    if ((this.hadNext && !game.nextWalls.length) || this.seenLevel !== game.level) this.wallAge = 0;
    if (this.seenFood !== game.food) this.foodAge = 0;
    if (this.seenItem !== game.item) this.itemAge = 0;
    this.hadNext = game.nextWalls.length > 0;
    this.seenLevel = game.level; this.seenFood = game.food; this.seenItem = game.item;
    this.hungry = game.state === 'play' && gap(game.snake[0], game.food) <= 2;
  }

  draw(ctx, game, alpha, time) {
    const w = worldOf(game.level);
    this.watch(game);
    ctx.save();
    if (this.floorOf !== w) this.makeFloor(w);
    ctx.drawImage(this.floor, 0, 0, BW, BH);
    this.air(ctx, w, time);
    ctx.translate(Math.sin(time * 90) * this.shake, Math.cos(time * 77) * this.shake);
    game.gates.forEach((c, i) => this.gate(ctx, c, time, i));
    this.warnings(ctx, game, w, time);
    if (game.state !== 'clear') this.fruit(ctx, game.food, w, time);
    if (game.item && (game.item.life > 18 || game.item.life % 4 < 2)) this.item(ctx, game.item, time);
    this.walls(ctx, game.walls, w, time);
    this.snake(ctx, game, w, alpha, time);
    const half = (game.ticks % 2 + alpha) / 2;
    game.drones.forEach(d => this.drone(ctx, d, half, time));
    this.effects(ctx);
    ctx.restore();
    if (this.flash) { ctx.fillStyle = `rgba(255,40,70,${this.flash * 0.35})`; ctx.fillRect(0, 0, BW, BH); }
  }

  effects(ctx) {
    for (const r of this.rings) {
      const t = 1 - r.life;
      ctx.globalAlpha = r.life * 0.8; ctx.strokeStyle = r.color; ctx.lineWidth = 1 + r.life * 6;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.size * (1 - (1 - t) ** 3), 0, TAU); ctx.stroke();
    }
    for (const s of this.sparks) {
      ctx.globalAlpha = clamp01(s.life * 1.5); ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size * s.life, 0, TAU); ctx.fill();
    }
    ctx.textAlign = 'center'; ctx.font = '900 34px Cairo, "Segoe UI", sans-serif'; ctx.lineJoin = 'round';
    for (const f of this.floats) {
      const k = popIn((1 - f.life) * 5);
      ctx.save(); ctx.translate(f.x, f.y - 26); ctx.scale(k, k);
      ctx.globalAlpha = clamp01(f.life * 2);
      ctx.strokeStyle = '#1a0d05cc'; ctx.lineWidth = 7; ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = '#ffe28a'; ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- worlds ----------
  makeFloor(w) {
    this.floorOf = w;
    this.floor = Object.assign(document.createElement('canvas'), { width: BW * 1.5, height: BH * 1.5 });
    const c = this.floor.getContext('2d');
    c.scale(1.5, 1.5);
    let seed = 11;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const g = c.createLinearGradient(0, 0, BW * 0.4, BH);
    g.addColorStop(0, w.top); g.addColorStop(1, w.low);
    c.fillStyle = g; c.fillRect(0, 0, BW, BH);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      c.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.07)';
      c.beginPath(); c.roundRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2, 7); c.fill();
    }
    c.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = rnd() * BW, y = rnd() * BH, a = rnd() * TAU, s = 0.6 + rnd();
      c.save(); c.translate(x, y); c.rotate(a);
      c.globalAlpha = 0.1 + rnd() * 0.12;
      c.fillStyle = c.strokeStyle = w.glow; c.lineWidth = 1.5;
      c.beginPath();
      if (w.kind === 'forest') { for (const k of [-0.7, 0, 0.7]) { c.moveTo(0, 0); c.quadraticCurveTo(k * 14 * s, -10 * s, k * 20 * s, -20 * s); } c.stroke(); }
      else if (w.kind === 'ice') { for (let k = 0; k < 3; k++) { const b = k * Math.PI / 3; c.moveTo(-Math.cos(b) * 12 * s, -Math.sin(b) * 12 * s); c.lineTo(Math.cos(b) * 12 * s, Math.sin(b) * 12 * s); } c.stroke(); }
      else if (w.kind === 'lava') { c.moveTo(-26 * s, 0); c.lineTo(-8 * s, 7 * s); c.lineTo(6 * s, -5 * s); c.lineTo(26 * s, 6 * s); c.lineWidth = 2.5; c.stroke(); }
      else if (w.kind === 'space') { c.arc(0, 0, 1 + 1.6 * s, 0, TAU); c.fill(); }
      else { c.rotate(-a); c.moveTo(0, 0); c.lineTo(34 * s, 0); c.lineTo(44 * s, 10 * s); c.stroke(); c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill(); }
      c.restore();
    }
    const v = c.createRadialGradient(BW / 2, BH / 2, BH * 0.25, BW / 2, BH / 2, BH * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = v; c.fillRect(0, 0, BW, BH);
  }

  air(ctx, w, time) {
    const x = BW / 2 + Math.cos(time * 0.3) * 200, y = BH / 2 + Math.sin(time * 0.4) * 300;
    const o = ctx.createRadialGradient(x, y, 0, x, y, 380);
    o.addColorStop(0, w.glow + '2e'); o.addColorStop(1, w.glow + '00');
    ctx.fillStyle = o; ctx.fillRect(0, 0, BW, BH);
    ctx.fillStyle = w.kind === 'ice' ? '#ffffff' : w.glow;
    for (const d of this.dust) {
      ctx.globalAlpha = d.z * (0.3 + 0.25 * Math.sin(time * 2 + d.p));
      ctx.beginPath(); ctx.arc(d.x + Math.sin(time + d.p) * 12, d.y, d.z * 2.6, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- walls ----------
  runs(cells) {
    const key = c => c.x + ',' + c.y, left = new Map(cells.map(c => [key(c), c])), out = [];
    for (const [dx, dy] of [[1, 0], [0, 1]])
      for (const c of [...left.values()].sort((a, b) => a.y - b.y || a.x - b.x)) {
        if (!left.has(key(c))) continue;
        let n = 1;
        while (left.has(key({ x: c.x + dx * n, y: c.y + dy * n }))) n++;
        if (n === 1 && dx) continue;
        for (let i = 0; i < n; i++) left.delete(key({ x: c.x + dx * i, y: c.y + dy * i }));
        out.push({ x: c.x * CELL + 3, y: c.y * CELL + 3, w: (dx ? n : 1) * CELL - 6, h: (dx ? 1 : n) * CELL - 6, n, flat: !!dx });
      }
    return out;
  }

  walls(ctx, cells, w, time) {
    const h = w.wall, low = w.kind === 'forest' || w.kind === 'lava';
    this.runs(cells).forEach((r, i) => {
      const k = popIn(this.wallAge - i * 0.06), lift = 7 * k;
      if (this.wallAge - i * 0.06 <= 0) return;
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.scale(k, k); ctx.translate(-r.w / 2, -r.h / 2);
      const block = (dx, dy, pad, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(dx + pad, dy + pad, r.w - pad * 2, r.h - pad * 2, 9 - pad); ctx.fill(); };
      ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 9;
      block(0, 3, 0, `hsl(${h} ${low ? 45 : 60}% ${low ? 13 : 20}%)`);
      ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
      const top = ctx.createLinearGradient(0, -lift, r.flat ? r.w * 0.3 : r.w, r.h);
      top.addColorStop(0, `hsl(${h} ${low ? 48 : 82}% ${low ? 48 : 74}%)`); top.addColorStop(1, `hsl(${h} ${low ? 50 : 62}% ${low ? 24 : 42}%)`);
      block(0, 3 - lift, 0, top);
      ctx.translate(0, 3 - lift);
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, r.w, r.h, 9); ctx.clip();
      this.wallDetail(ctx, r, w, h, time);
      const sweep = ((time * 0.35 + i * 0.23) % 1) * (r.w + r.h + 160) - 80;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.moveTo(sweep, 0); ctx.lineTo(sweep + 22, 0); ctx.lineTo(sweep + 22 - r.h, r.h); ctx.lineTo(sweep - r.h, r.h); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(1, 1, r.w - 2, r.h - 2, 8); ctx.stroke();
      ctx.restore();
    });
  }

  wallDetail(ctx, r, w, h, time) {
    const each = f => { for (let i = 0; i < r.n; i++) { const o = i * CELL + 17; f(r.flat ? o : 17, r.flat ? 17 : o, i); } };
    if (w.kind === 'city') each((x, y, i) => {
      ctx.fillStyle = '#1a0f33'; ctx.beginPath(); ctx.roundRect(x - 10, y - 10, 20, 20, 5); ctx.fill();
      ctx.fillStyle = `hsl(${h} 100% ${62 + 14 * Math.sin(time * 4 + i)}%)`; ctx.beginPath(); ctx.roundRect(x - 6, y - 6, 12, 12, 3); ctx.fill();
    });
    if (w.kind === 'forest') {
      ctx.strokeStyle = 'rgba(40,18,4,0.55)'; ctx.lineWidth = 2;
      each((x, y, i) => {
        ctx.beginPath(); ctx.ellipse(x, y, r.flat ? 11 : 7, r.flat ? 7 : 11, 0, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(x, y, r.flat ? 5 : 3, r.flat ? 3 : 5, 0, 0, TAU); ctx.stroke();
        ctx.fillStyle = i % 2 ? '#5fae4a' : '#3f8a3c';
        ctx.beginPath(); ctx.ellipse(x + 12, y - 13, 9, 5, 0.6 + Math.sin(time * 2 + i) * 0.12, 0, TAU); ctx.fill();
      });
    }
    if (w.kind === 'ice') each((x, y, i) => {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.moveTo(x - 20, y + 20); ctx.lineTo(x - 4, y - 18); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 4, y + 20); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - 4, y - 18); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 20, y - 8); ctx.stroke();
    });
    if (w.kind === 'lava') {
      ctx.strokeStyle = `hsl(${24 + 8 * Math.sin(time * 3)} 100% 58%)`; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      each((x, y, i) => { ctx.beginPath(); ctx.moveTo(x - 20, y + (i % 2 ? 6 : -6)); ctx.lineTo(x - 6, y + 3); ctx.lineTo(x + 3, y - 8); ctx.lineTo(x + 20, y + (i % 2 ? -6 : 6)); ctx.stroke(); });
    }
    if (w.kind === 'space') each((x, y, i) => {
      ctx.strokeStyle = 'rgba(20,8,50,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(x - 11, y - 11, 22, 22);
      ctx.fillStyle = Math.sin(time * 5 + i * 1.7) > 0 ? '#7dffea' : '#27565a';
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
    });
  }

  warnings(ctx, game, w, time) {
    if (!game.nextWalls.length) return;
    const near = 1 - game.warning / 12;
    for (const r of this.runs(game.nextWalls)) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.4 * near + 0.15 * Math.sin(time * 14);
      ctx.strokeStyle = '#ff6b5c'; ctx.fillStyle = '#ff4b3e'; ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]); ctx.lineDashOffset = -time * 40;
      ctx.beginPath(); ctx.roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 8); ctx.stroke();
      ctx.globalAlpha *= 0.45;
      const pw = r.flat ? (r.w - 4) * near : r.w - 4, ph = r.flat ? r.h - 4 : (r.h - 4) * near;
      ctx.beginPath(); ctx.roundRect(r.x + 2, r.y + 2, pw, ph, 8); ctx.fill();
      ctx.restore();
    }
  }

  // ---------- things to pick up ----------
  fruit(ctx, c, w, time) {
    const { x, y } = center(c), bob = Math.sin(time * 3.2) * 2.5, k = popIn(this.foodAge) * 1.12, h = w.fruit;
    const halo = ctx.createRadialGradient(x, y, 4, x, y, 40);
    halo.addColorStop(0, `hsl(${h} 100% 65% / 0.5)`); halo.addColorStop(1, `hsl(${h} 100% 65% / 0)`);
    ctx.fillStyle = halo; ctx.fillRect(x - 40, y - 40, 80, 80);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 17, 13 - bob * 0.5, 4.5, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(x, y + bob - 1); ctx.scale(k, k); ctx.rotate(Math.sin(time * 1.7) * 0.09);
    const g = ctx.createRadialGradient(-6, -5, 1, 0, 2, 19);
    g.addColorStop(0, `hsl(${h + 12} 100% 78%)`); g.addColorStop(0.4, `hsl(${h} 88% 54%)`); g.addColorStop(1, `hsl(${h - 10} 85% 26%)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, -8);
    ctx.bezierCurveTo(8, -15, 18, -9, 16, 2); ctx.bezierCurveTo(14, 13, 6, 17, 0, 13.5);
    ctx.bezierCurveTo(-6, 17, -14, 13, -16, 2); ctx.bezierCurveTo(-18, -9, -8, -15, 0, -8); ctx.fill();
    ctx.strokeStyle = '#5a3414'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(0, -14, 3, -17); ctx.stroke();
    ctx.fillStyle = '#62b445'; ctx.beginPath(); ctx.moveTo(2, -13); ctx.quadraticCurveTo(8, -22, 16, -17); ctx.quadraticCurveTo(11, -9, 2, -13); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-8, -3, 2.6, 5, 0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  item(ctx, it, time) {
    const p = center(it), color = ITEM_COLORS[it.kind], k = popIn(this.itemAge) * (1 + Math.sin(time * 4) * 0.04);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 21, 14, 4, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(time * 3) * 3 - 2); ctx.scale(k, k);
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(0, 0, 25, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + TAU * it.life / 70); ctx.stroke();
    const g = ctx.createRadialGradient(-7, -8, 2, 0, 0, 21);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, color); g.addColorStop(1, '#0d1026');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.fill();
    ctx.fillStyle = ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.8;
    ctx.beginPath();
    if (it.kind === 'shield') { ctx.moveTo(0, -11); ctx.lineTo(9, -7); ctx.quadraticCurveTo(9, 6, 0, 11); ctx.quadraticCurveTo(-9, 6, -9, -7); ctx.fill(); }
    else if (it.kind === 'life') { ctx.moveTo(0, 10); ctx.bezierCurveTo(-17, -2, -8, -14, 0, -5); ctx.bezierCurveTo(8, -14, 17, -2, 0, 10); ctx.fill(); }
    else if (it.kind === 'slow') { ctx.arc(0, 0, 9, 0, TAU); ctx.moveTo(0, -5); ctx.lineTo(0, 0); ctx.lineTo(4, 3); ctx.stroke(); }
    else { ctx.font = '900 19px Cairo, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('2x', 0, 7); }
    ctx.restore();
  }

  gate(ctx, c, time, i) {
    const { x, y } = center(c), color = i ? '#ffa14a' : '#4cc4ff';
    ctx.save(); ctx.translate(x, y);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    g.addColorStop(0, '#02020a'); g.addColorStop(0.45, color + 'aa'); g.addColorStop(1, color + '00');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
    ctx.fillStyle = '#03030c'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill();
    ctx.lineCap = 'round'; ctx.strokeStyle = color;
    for (let arm = 0; arm < 5; arm++) {
      ctx.globalAlpha = 0.9 - arm * 0.08; ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) { const a = arm * TAU / 5 + k * 0.17 + time * 3.2, r = 4 + k * 1.6; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 6; k++) {
      const t = (time * 0.7 + k / 6) % 1, a = k * 1.9 + t * 4, r = 32 * (1 - t);
      ctx.globalAlpha = t; ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 1.8, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drone(ctx, d, t, time) {
    const p = center({ x: d.px + (d.x - d.px) * t, y: d.py + (d.y - d.py) * t }), hover = Math.sin(time * 5 + d.x) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 12, 18, 11, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(p.x, p.y + hover - 2);
    ctx.save(); ctx.rotate(time * 7);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      ctx.fillStyle = '#9aa3b8'; ctx.beginPath(); ctx.moveTo(11, -5); ctx.lineTo(23, 2); ctx.lineTo(11, 5); ctx.fill();
      ctx.fillStyle = '#e8ecf5'; ctx.beginPath(); ctx.moveTo(11, -5); ctx.lineTo(23, 2); ctx.lineTo(11, 0); ctx.fill();
    }
    ctx.restore();
    const g = ctx.createRadialGradient(-5, -6, 1, 0, 0, 15);
    g.addColorStop(0, '#8b93a8'); g.addColorStop(0.5, '#3a4055'); g.addColorStop(1, '#12141f');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, TAU); ctx.fill();
    const glow = 0.75 + 0.25 * Math.sin(time * 9);
    const e = ctx.createRadialGradient(d.dx * 4, d.dy * 4, 0, d.dx * 4, d.dy * 4, 10);
    e.addColorStop(0, '#fff2ee'); e.addColorStop(0.35, `rgba(255,60,60,${glow})`); e.addColorStop(1, 'rgba(255,30,40,0)');
    ctx.fillStyle = e; ctx.beginPath(); ctx.arc(d.dx * 4, d.dy * 4, 10, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ---------- the snake ----------
  // How the body leaves one cell and enters another through an edge or a gate
  jump(game, newer, older) {
    if (gap(newer, older) <= 1) return null;
    const dx = newer.x - older.x, dy = newer.y - older.y;
    if (!dy && Math.abs(dx) === COLS - 1) { const s = -Math.sign(dx); return { out: { x: older.x + s, y: older.y }, into: { x: newer.x - s, y: newer.y } }; }
    if (!dx && Math.abs(dy) === ROWS - 1) { const s = -Math.sign(dy); return { out: { x: older.x, y: older.y + s }, into: { x: newer.x, y: newer.y - s } }; }
    const other = game.gates.find(k => !same(k, newer));
    return { out: other && gap(other, older) <= 1 ? other : older, into: newer };
  }

  chains(game, alpha) {
    const s = game.snake, list = [];
    let cur, j = this.jump(game, s[0], s[1]);
    if (j) { list.push([lerp(j.into, s[0], alpha), j.into]); cur = [lerp(s[1], j.out, alpha), s[1]]; }
    else cur = [lerp(s[1], s[0], alpha), s[1]];
    for (let i = 1; i < s.length - 1; i++) {
      j = this.jump(game, s[i], s[i + 1]);
      if (j) { cur.push(j.into); list.push(cur); cur = [j.out]; }
      cur.push(s[i + 1]);
    }
    const last = s.at(-1);
    j = this.jump(game, last, game.tail);
    cur.push(lerp(j ? j.into : game.tail, last, alpha));
    list.push(cur);
    return list.map(c => c.map(center));
  }

  // Rounds the corners, then places points every few pixels along the body
  trace(chain, from) {
    let pts = chain;
    for (let k = 0; k < 3; k++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) next.push(lerp(pts[i], pts[i + 1], 0.25), lerp(pts[i], pts[i + 1], 0.75));
      next.push(pts.at(-1)); pts = next;
    }
    const out = [];
    let s = 0, want = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!len) continue;
      const tx = (b.x - a.x) / len, ty = (b.y - a.y) / len;
      while (want <= s + len) { const p = lerp(a, b, (want - s) / len); out.push({ x: p.x, y: p.y, tx, ty, s: from + want }); want += 4; }
      s += len;
    }
    if (!out.length) out.push({ ...pts[0], tx: 0, ty: 1, s: from });
    return out;
  }

  snake(ctx, game, w, alpha, time) {
    const skin = w.skin, body = [];
    let total = 0;
    const heads = this.chains(game, alpha).map(c => { const t = this.trace(c, total); total = t.at(-1).s + 4; body.push(...t); return t; });
    for (const p of body) {
      const sway = Math.sin(p.s * 0.05 + time * 5) * 3 * clamp01((p.s - 14) / 60);
      p.x -= p.ty * sway; p.y += p.tx * sway;
      const t = p.s / total, neck = 0.7 + 0.3 * clamp01(p.s / 38);
      p.r = 15.5 * neck * (t > 0.5 ? 1 - ((t - 0.5) / 0.5) ** 1.8 * 0.88 : 1);
      for (const b of this.bulges) p.r += 5.5 * Math.exp(-(((p.s - b) / 15) ** 2)) * clamp01((total - b) / 60);
    }
    ctx.save();
    if (game.safe && game.ticks > 12 && Math.sin(time * 26) > 0) ctx.globalAlpha = 0.45;
    const layer = (scale, shift, color) => {
      ctx.fillStyle = color; ctx.beginPath();
      for (const p of body) { const r = p.r * scale, x = p.x + shift * p.r, y = p.y + shift * p.r; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
      ctx.fill();
    };
    layer(1.02, 0.42, 'rgba(0,0,0,0.38)');
    layer(1, 0, skin.dark);
    layer(0.9, -0.03, skin.edge);
    layer(0.74, -0.09, skin.base);

    // Saddle marks along the back, then small scales over everything
    let mark = 0, row = 0;
    const scales = new Path2D();
    for (const p of body) {
      const a = Math.atan2(p.ty, p.tx);
      if (p.s >= 34 + mark * 27) {
        mark++;
        const k = p.r / 15.5;
        ctx.fillStyle = skin.mark; ctx.beginPath(); ctx.ellipse(p.x, p.y, 10 * k, p.r * 0.72, a, 0, TAU); ctx.fill();
        ctx.fillStyle = skin.spot; ctx.beginPath(); ctx.ellipse(p.x, p.y, 4.6 * k, p.r * 0.38, a, 0, TAU); ctx.fill();
      }
      if (p.s >= row * 5.5) {
        row++;
        for (let n = -2; n <= 2; n++) {
          const o = (n + (row % 2) * 0.5) * p.r * 0.36, r = p.r * 0.2, x = p.x - p.ty * o, y = p.y + p.tx * o;
          if (Math.abs(o) > p.r * 0.85) continue;
          scales.moveTo(x + Math.cos(a - 1.6) * r, y + Math.sin(a - 1.6) * r); scales.arc(x, y, r, a - 1.6, a + 1.6);
        }
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; ctx.stroke(scales);
    ctx.save(); ctx.globalAlpha *= 0.3; layer(0.2, -0.4, skin.light); ctx.restore();

    const front = heads[0], a0 = front[0], a1 = front[Math.min(4, front.length - 1)];
    const moved = Math.hypot(a0.x - a1.x, a0.y - a1.y) > 2;
    this.head(ctx, a0, moved ? Math.atan2(a0.y - a1.y, a0.x - a1.x) : Math.atan2(game.dir.y, game.dir.x), skin, game, time);
    ctx.restore();
  }

  head(ctx, p, angle, skin, game, time) {
    ctx.save(); ctx.translate(p.x, p.y);
    if (game.effects.shield) {
      const g = ctx.createRadialGradient(0, 0, 18, 0, 0, 38);
      g.addColorStop(0, 'rgba(90,190,255,0)'); g.addColorStop(0.85, 'rgba(90,190,255,0.4)'); g.addColorStop(1, 'rgba(200,240,255,0.9)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 36 + Math.sin(time * 6) * 1.5, 0, TAU); ctx.fill();
    }
    ctx.rotate(angle); ctx.scale(1.12, 1.12);
    const flick = (time * (this.hungry ? 2.2 : 0.9)) % 1;
    if (flick < 0.4) {
      const n = Math.sin(flick / 0.4 * Math.PI) * 17, wave = Math.sin(time * 40) * 2.5;
      ctx.strokeStyle = '#e0304a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.quadraticCurveTo(19 + n / 2, wave, 19 + n, wave);
      ctx.lineTo(24 + n, wave - 4); ctx.moveTo(19 + n, wave); ctx.lineTo(24 + n, wave + 4); ctx.stroke();
    }
    const open = this.mouth * 5;
    if (open > 0.3) {
      ctx.fillStyle = '#7a1526'; ctx.beginPath(); ctx.ellipse(9, 0, 13 + open, 10 + open * 0.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8788a'; ctx.beginPath(); ctx.ellipse(10, 0, 9 + open, 5 + open * 0.4, 0, 0, TAU); ctx.fill();
    }
    const shape = k => {
      ctx.beginPath(); ctx.moveTo(-17, -9 * k);
      ctx.bezierCurveTo(-10, -13 * k, -6, -17 * k, 0, -15.5 * k); ctx.bezierCurveTo(8, -13 * k, 14, -9 * k, 18 - open * 0.6, -6 * k);
      ctx.quadraticCurveTo(23 - open, 0, 18 - open * 0.6, 6 * k); ctx.bezierCurveTo(14, 9 * k, 8, 13 * k, 0, 15.5 * k);
      ctx.bezierCurveTo(-6, 17 * k, -10, 13 * k, -17, 9 * k); ctx.closePath();
    };
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 5;
    ctx.fillStyle = skin.dark; shape(1.06); ctx.fill();
    ctx.shadowColor = 'transparent';
    const g = ctx.createRadialGradient(3, -2, 2, 0, 0, 22);
    g.addColorStop(0, skin.light); g.addColorStop(0.4, skin.base); g.addColorStop(1, skin.edge);
    ctx.fillStyle = g; shape(0.94); ctx.fill();
    ctx.fillStyle = skin.mark;
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-8, -7, 4, 0); ctx.quadraticCurveTo(-8, 7, -16, 0); ctx.fill();
    for (const k of [-1, 1]) {
      ctx.strokeStyle = skin.mark; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 11 * k); ctx.quadraticCurveTo(-7, 13.5 * k, -13, 10 * k); ctx.stroke();
      ctx.fillStyle = '#0c0a08'; ctx.beginPath(); ctx.ellipse(5, 9 * k, 5.4, 4.4, 0.35 * k, 0, TAU); ctx.fill();
      const e = ctx.createRadialGradient(5, 9 * k, 0.5, 5, 9 * k, 4.4);
      e.addColorStop(0, '#fff3a0'); e.addColorStop(0.6, '#f4b51e'); e.addColorStop(1, '#a85a08');
      ctx.fillStyle = e; ctx.beginPath(); ctx.ellipse(5, 9 * k, 4.4, 3.5, 0.35 * k, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0c0a08'; ctx.beginPath(); ctx.ellipse(5.4, 9 * k, 3.2, 1.1, 0.35 * k, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(3.6, 9 * k - 1.3, 1, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.ellipse(16, 3.2 * k, 1.5, 0.9, 0.4 * k, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}
