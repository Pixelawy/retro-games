const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
ctx.scale(canvas.width / BW, canvas.height / BH);
const game = new SnakeGame(), art = new Art();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let playing = false, paused = false, last = 0, wait = 0, hold = 0, audio = null, action = null, shownScore = 0;

// Storage can be blocked when the game is embedded in another site
let saved = { open: 0, best: 0, stars: [], mute: false };
try { saved = { ...saved, ...JSON.parse(localStorage.getItem('neon-snake-save')) }; } catch {}
const save = () => { try { localStorage.setItem('neon-snake-save', JSON.stringify(saved)); } catch {} };
const icon = (name, on) => `<svg class="${on ? 'on' : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

function beep(from, to, length, type = 'triangle', delay = 0, volume = 0.12) {
  if (!audio || saved.mute) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + length);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + length);
}
const sounds = {
  eat: () => { beep(420 + game.combo * 90, 900 + game.combo * 140, 0.13); beep(180, 90, 0.08, 'sine', 0, 0.2); },
  item: () => [520, 660, 880].forEach((f, i) => beep(f, f, 0.14, 'triangle', i * 0.07)),
  shield: () => beep(900, 200, 0.25, 'sawtooth', 0, 0.07),
  crash: () => { beep(300, 45, 0.5, 'sawtooth', 0, 0.08); navigator.vibrate?.(120); },
  clear: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, f, 0.24, 'triangle', i * 0.1))
};

function hud() {
  const w = worldOf(game.level);
  document.documentElement.style.setProperty('--glow', w.glow);
  $('num').textContent = game.level + 1;
  $('level').textContent = w.name;
  $('goal').textContent = `${game.eaten} من ${game.rules.goal}`;
  $('fill').style.width = game.eaten / game.rules.goal * 100 + '%';
  $('lives').setAttribute('aria-label', `القلوب: ${game.lives}`);
  $('lives').innerHTML = $('lives').innerHTML || icon('heart').repeat(3);
  [...$('lives').children].forEach((h, i) => h.classList.toggle('lost', i >= game.lives));
}

// One panel for every screen: home, pause, level cleared, game over
function show({ title, text, button, next, map, stats, stars, more }) {
  $('title').textContent = title;
  $('text').textContent = text;
  $('play').textContent = button;
  $('stars').hidden = stars === undefined;
  $('stars').innerHTML = [0, 1, 2].map(i => icon('star', i < stars)).join('');
  $('stats').hidden = !stats;
  $('s-score').textContent = game.score;
  $('s-best').textContent = saved.best;
  $('again').parentNode.hidden = !more;
  $('map').hidden = !map;
  $('keys').hidden = !!stats;
  if (map) drawMap();
  action = next;
  $('overlay').hidden = false;
  if (!calm) { $('panel').style.animation = 'none'; void $('panel').offsetWidth; $('panel').style.animation = ''; }
}

function drawMap() {
  $('map').replaceChildren(...LEVELS.map((_, i) => {
    const b = document.createElement('button'), stars = saved.stars[i] || 0;
    b.disabled = i > saved.open;
    b.style.setProperty('--c', worldOf(i).glow);
    b.setAttribute('aria-label', `مرحلة ${i + 1}: ${worldOf(i).name}${b.disabled ? '، مقفولة' : ''}`);
    b.innerHTML = `<b>${i + 1}</b><span>${b.disabled ? icon('lock') : [0, 1, 2].map(s => icon('star', s < stars)).join('')}</span>`;
    b.onclick = () => begin(() => game.newRun(i));
    return b;
  }));
}

function begin(setup) {
  try { audio = audio || new AudioContext(); audio.resume(); } catch {}
  setup();
  playing = true;
  paused = false;
  wait = 0;
  hold = 1.2;
  art.bulges = [];
  shownScore = game.score;
  $('overlay').hidden = true;
  $('banner').textContent = `مرحلة ${game.level + 1}: ${worldOf(game.level).name}`;
  hud();
}

function home() {
  playing = paused = false;
  show({ title: 'تعبان النيون', text: 'كل أكلة بتحرك الحيطان. هتوصل لأنهي مرحلة؟', map: true,
    button: saved.open ? `كمّل من مرحلة ${saved.open + 1}` : 'ابدأ اللعب', next: () => begin(() => game.newRun(saved.open)) });
}

function finish() {
  playing = false;
  const n = game.level, record = game.score > saved.best;
  saved.best = Math.max(saved.best, game.score);
  if (game.state === 'clear') {
    saved.stars[n] = Math.max(saved.stars[n] || 0, game.lives);
    saved.open = Math.max(saved.open, Math.min(n + 1, LEVELS.length - 1));
    const end = n + 1 === LEVELS.length;
    show({ title: end ? 'خلصت اللعبة كلها!' : 'عدّيت المرحلة!', text: record ? 'رقم قياسي جديد!' : `${worldOf(n).name} خلصت`,
      stars: game.lives, stats: true, map: true, button: end ? 'العب من الأول' : 'المرحلة الجاية',
      next: () => begin(() => end ? game.newRun(0) : game.startLevel(n + 1)) });
  } else show({ title: record ? 'رقم قياسي جديد!' : 'خسرت المرة دي', text: `فاضلك ${game.rules.goal - game.eaten} وكنت هتعدّي`,
    stats: true, map: true, button: 'حاول تاني', next: () => begin(() => game.newRun(n)) });
  save();
}

function pause(on) {
  if (!playing) return;
  paused = on;
  if (on) show({ title: 'وقفة', text: `مرحلة ${game.level + 1}: ${worldOf(game.level).name}`, stats: true, more: true, button: 'كمّل', next: () => pause(false) });
  else $('overlay').hidden = true;
}
$('play').addEventListener('click', () => action());
$('pause').addEventListener('click', () => pause(!paused));
$('again').addEventListener('click', () => begin(() => game.newRun(game.level)));
$('home').addEventListener('click', home);
const showSound = () => { $('sound').classList.toggle('off', saved.mute); $('sound').setAttribute('aria-pressed', !saved.mute); };
$('sound').addEventListener('click', () => { saved.mute = !saved.mute; showSound(); save(); });

const keys = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0]
};
addEventListener('keydown', e => {
  if (keys[e.code]) {
    e.preventDefault();
    if (playing && !paused) game.turn(...keys[e.code]);
  } else if (e.code === 'Space' || e.code === 'Escape') {
    e.preventDefault();
    if (e.repeat) return;
    if (playing) pause(!paused); else if (e.code === 'Space') action();
  }
});

// Swipe: turns as soon as the finger has moved far enough
let from = null;
addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { from = null; });
addEventListener('pointercancel', () => { from = null; });
addEventListener('pointermove', e => {
  if (!from || !playing || paused) return;
  const dx = e.clientX - from.x, dy = e.clientY - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  if (Math.abs(dx) > Math.abs(dy)) game.turn(Math.sign(dx), 0);
  else game.turn(0, Math.sign(dy));
  from = { x: e.clientX, y: e.clientY };
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

let chipKey = '';
function chips() {
  const list = !playing ? [] : [
    game.combo > 1 && ['double', `كومبو ×${game.combo}`, '#ff9d5c', game.comboTime / 40],
    game.effects.shield && ['shield', 'درع', ITEM_COLORS.shield, game.effects.shield / 80],
    game.effects.slow && ['slow', 'بطء', ITEM_COLORS.slow, game.effects.slow / 80],
    game.effects.double && ['double', 'دبل سكور', ITEM_COLORS.double, game.effects.double / 80]
  ].filter(Boolean);
  const key = list.map(c => c[1]).join();
  if (key !== chipKey) {
    chipKey = key;
    $('effects').innerHTML = list.map(c => `<div class="chip" style="--k:${c[2]}">${icon(c[0])}${c[1]}<i></i></div>`).join('');
  }
  list.forEach((c, i) => { $('effects').children[i].lastChild.style.transform = `scaleX(${c[3]})`; });
}

function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (playing && !paused) {
    hold = Math.max(0, hold - dt);
    if (!hold) wait += dt * 1000;
    while (playing && wait >= game.delay()) {
      wait -= game.delay();
      game.step();
      const events = game.events.splice(0);
      if (events.length) {
        art.play(events);
        if (calm) art.shake = art.flash = 0;
        events.forEach(e => sounds[e.type]());
        if (events.some(e => e.type === 'crash')) { wait = 0; hold = 0.6; }
        if (events.some(e => e.type === 'eat')) {
          const p = $('score').parentNode.classList;
          p.remove('hit'); void $('score').offsetWidth; p.add('hit');
        }
        hud();
      }
      if (game.state !== 'play') finish();
    }
  }
  shownScore = Math.min(game.score, shownScore + Math.max(1, (game.score - shownScore) * dt * 12));
  if (shownScore > game.score || !playing) shownScore = game.score;
  $('score').textContent = Math.floor(shownScore);
  $('banner').hidden = !(playing && hold > 0.6);
  chips();
  if (!paused) art.animate(dt);
  art.draw(ctx, game, playing ? Math.min(1, wait / game.delay()) : 1, now / 1000);
  requestAnimationFrame(loop);
}
hud();
showSound();
home();
requestAnimationFrame(loop);
