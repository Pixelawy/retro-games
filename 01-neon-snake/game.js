// Game 1: Neon Snake
const COLS = 18, ROWS = 24, CELL = 40;
const LEVELS = [
  { goal: 6, speed: 150, walls: 2, drones: 0, gates: 0 },
  { goal: 8, speed: 140, walls: 3, drones: 0, gates: 0 },
  { goal: 8, speed: 135, walls: 3, drones: 0, gates: 2 },
  { goal: 10, speed: 130, walls: 4, drones: 1, gates: 2 },
  { goal: 10, speed: 125, walls: 4, drones: 1, gates: 0 },
  { goal: 12, speed: 120, walls: 5, drones: 2, gates: 2 },
  { goal: 12, speed: 115, walls: 5, drones: 2, gates: 0 },
  { goal: 14, speed: 110, walls: 6, drones: 2, gates: 2 },
  { goal: 14, speed: 105, walls: 6, drones: 3, gates: 2 },
  { goal: 18, speed: 100, walls: 7, drones: 3, gates: 2 }
];
const same = (a, b) => a.x === b.x && a.y === b.y;
const gap = (a, b) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

class SnakeGame {
  constructor(random = Math.random) {
    this.random = random;
    this.newRun(0);
  }

  newRun(level) {
    this.score = 0;
    this.lives = 3;
    this.startLevel(level);
  }

  startLevel(level) {
    this.level = level;
    this.rules = LEVELS[level];
    this.state = 'play';
    this.events = [];
    this.ticks = this.eaten = 0;
    this.combo = this.comboTime = this.warning = 0;
    this.effects = { shield: 0, slow: 0, double: 0 };
    this.walls = [];
    this.nextWalls = [];
    this.gates = [];
    this.drones = [];
    this.item = this.food = null;
    this.spawn();
    while (this.gates.length < this.rules.gates)
      this.gates.push(this.freeCell(6));
    this.walls = this.planWalls();
    while (this.drones.length < this.rules.drones)
      this.drones.push(this.newDrone());
    this.food = this.freeCell();
  }

  spawn() {
    this.snake = [14, 15, 16].map(y => ({ x: 9, y }));
    this.tail = { x: 9, y: 17 };
    this.dir = { x: 0, y: -1 };
    this.turns = [];
    this.safe = 12;
  }

  delay() {
    return this.rules.speed * (this.effects.slow ? 1.5 : 1);
  }

  pick(n) {
    return Math.floor(this.random() * n);
  }

  freeCell(away = 2) {
    const used = [
      ...this.snake, ...this.walls, ...this.nextWalls,
      ...this.gates, this.food, this.item
    ].filter(Boolean);
    let c;
    do c = { x: this.pick(COLS), y: this.pick(ROWS) };
    while (used.some(u => same(u, c)) ||
      gap(c, this.snake[0]) < away);
    return c;
  }

  turn(x, y) {
    const last = this.turns.at(-1) || this.dir;
    if (x === last.x || y === last.y) return;
    if (this.turns.length < 2) this.turns.push({ x, y });
  }

  // The next cell, including screen edges and gates
  ahead(from, d) {
    const c = {
      x: (from.x + d.x + COLS) % COLS,
      y: (from.y + d.y + ROWS) % ROWS
    };
    const g = this.gates.findIndex(k => same(k, c));
    return g < 0 ? c : { ...this.gates[1 - g] };
  }

  step() {
    if (this.state !== 'play') return;
    this.ticks++;
    this.dir = this.turns.shift() || this.dir;
    const head = this.ahead(this.snake[0], this.dir);
    const danger = [
      ...this.snake.slice(0, -1), ...this.walls, ...this.drones
    ];
    if (danger.some(c => same(c, head)) && this.crash(head))
      return;

    this.snake.unshift(head);
    if (same(head, this.food)) {
      this.tail = this.snake.at(-1);
      this.eat(head);
    } else this.tail = this.snake.pop();
    if (this.item && same(head, this.item)) this.useItem();
    if (this.state === 'play') this.updateWorld();
  }

  updateWorld() {
    if (this.safe) this.safe--;
    if (this.comboTime && !--this.comboTime) this.combo = 0;
    for (const k in this.effects)
      if (this.effects[k]) this.effects[k]--;
    if (this.item && !--this.item.life) this.item = null;
    if (this.warning && !--this.warning) this.moveWalls();
    if (this.ticks % 2 === 0) this.moveDrones();
  }

  eat(cell) {
    this.eaten++;
    this.combo = Math.min(this.combo + 1, 5);
    this.comboTime = 40;
    const points =
      10 * this.combo * (this.effects.double ? 2 : 1);
    this.score += points;
    this.emit('eat', cell, points);
    if (this.eaten >= this.rules.goal) {
      this.state = 'clear';
      this.emit('clear', cell);
      return;
    }
    this.nextWalls = this.planWalls();
    this.warning = 12;
    this.food = this.freeCell();
    if (this.eaten % 3 === 0) {
      const kinds = ['shield', 'slow', 'double'];
      if (this.lives < 3) kinds.push('life');
      const kind = kinds[this.pick(kinds.length)];
      this.item = { ...this.freeCell(), kind, life: 70 };
    }
  }

  useItem() {
    const { kind } = this.item;
    if (kind === 'life') this.lives = Math.min(3, this.lives + 1);
    else this.effects[kind] = 80;
    this.emit('item', this.item);
    this.item = null;
  }

  // Returns true when the snake really loses a life
  crash(cell) {
    if (this.safe) return false;
    if (this.effects.shield) {
      this.effects.shield = 0;
      this.safe = 4;
      this.walls = this.walls.filter(w => !same(w, cell));
      this.drones = this.drones.filter(d => !same(d, cell));
      this.emit('shield', cell);
      return false;
    }
    this.emit('crash', cell);
    this.combo = this.comboTime = 0;
    if (--this.lives === 0) this.state = 'over';
    else this.spawn();
    return true;
  }

  // The twist: every bite moves the walls
  planWalls() {
    const plan = [];
    const keep = [...this.snake, ...this.gates];
    const { walls } = this.rules;
    for (let t = 0; t < 300 && plan.length < walls; t++) {
      const flat = this.random() < 0.5;
      const x = this.pick(COLS - 4), y = this.pick(ROWS - 4);
      const line = [0, 1, 2, 3].map(i =>
        flat ? { x: x + i, y } : { x, y: y + i });
      const crowded = line.some(c =>
        keep.some(k => gap(k, c) < 2) ||
        gap(c, this.snake[0]) < 5 ||
        plan.flat().some(p =>
          Math.abs(p.x - c.x) < 3 &&
          Math.abs(p.y - c.y) < 3));
      if (!crowded) plan.push(line);
    }
    return plan.flat();
  }

  moveWalls() {
    this.walls = this.nextWalls.filter(c =>
      !this.snake.some(s => same(s, c)) &&
      gap(c, this.snake[0]) > 3);
    this.nextWalls = [];
  }

  newDrone() {
    const c = this.freeCell(9);
    const side = this.random() < 0.5 ? -1 : 1;
    const flat = this.random() < 0.5;
    return {
      ...c, px: c.x, py: c.y,
      dx: flat ? side : 0, dy: flat ? 0 : side
    };
  }

  moveDrones() {
    for (const d of this.drones) {
      d.px = d.x;
      d.py = d.y;
      const c = { x: d.x + d.dx, y: d.y + d.dy };
      const inside =
        c.x >= 0 && c.y >= 0 && c.x < COLS && c.y < ROWS;
      if (inside && !this.walls.some(w => same(w, c)))
        Object.assign(d, c);
      else {
        d.dx *= -1;
        d.dy *= -1;
      }
      if (same(d, this.snake[0]) && this.crash(d)) return;
    }
  }

  emit(type, cell, points = 0) {
    this.events.push({ type, x: cell.x, y: cell.y, points });
  }
}
