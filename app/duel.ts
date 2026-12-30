import { approach, clearPath } from './path';
import type { Batch, Frame } from './protocol';

export type Seat = 0 | 1;
export type Pair<T> = [T, T];
export type Point = { x: number; y: number };
export type Input = Point & {
  aim: number | null;
  fire: boolean;
  press: number;
  dash: number;
};
export type Cowboy = Point & {
  hp: number;
  ammo: number;
  angle: number;
  dashAngle: number;
  lastDash: number;
  lastHit: number;
  lastShot: number;
  reload: number;
  boost: number;
  press: number;
  dash: number;
};
type Bullet = Point & { side: Seat; vx: number; vy: number };
export type Cover = Point & { w: number; h: number; hp: number };
export type Cactus = Point & { target: Seat; active: number; goal: Point };
export type Battle = {
  cacti: Cactus[];
  match: number;
  score: Pair<number>;
  tick: number;
  cowboys: Pair<Cowboy>;
  inputs: Pair<Input>;
  bullets: Bullet[];
  cover: Cover[];
  nextStar: number;
  winner: Seat | 'draw' | null;
};
export type Timeline = {
  target: number;
  through: Pair<number>;
  changes: Pair<Frame[]>;
};
export type Snapshot = {
  timeline?: Timeline;
  link?: { id: string; sdp?: string };
  revision: number;
  seat: Seat;
  battle: Battle;
  paired: boolean;
  paused: boolean;
  rematch: Pair<boolean>;
};
export type Command =
  | Batch
  | { kind: 'enter' }
  | { kind: 'sync' }
  | { kind: 'input'; match: number; input: Input }
  | { kind: 'again'; match: number };

export const names = ['Лис', 'Енот'];
export const sides: Seat[] = [0, 1];
export const width = 1200;
export const height = 675;
export const center = { x: width / 2, y: 370 };
export const hz = 60;
export const duration = 75 * hz;
export const dashTime = 10;
export const dashDelay = 135;
export const reloadTime = 78;
export const maxHp = 5;
export const capacity = 6;
export const speed = 230;
export const bulletSpeed = 640;
const radius = 21;

export function idle(): Input {
  return { x: 0, y: 0, aim: null, fire: false, press: 0, dash: 0 };
}

function spawn(side: Seat): Cowboy {
  return {
    x: side ? width - 155 : 155, y: center.y, angle: side * Math.PI,
    hp: maxHp, ammo: capacity, press: 0, dash: 0, dashAngle: 0,
    lastDash: -500, lastHit: -500, lastShot: -500, reload: 0, boost: 0
  };
}

// Positive hp represents wooden crates. Iron-bound barrels are permanent.
function layout(match: number): Cover[] {
  const half: Cover[] = [];
  const box = (x: number, y: number, w: number, h: number, hp = 4) =>
    half.push({ x, y, w, h, hp });
  switch (match % 3) {
    case 1:
      box(322, 284, 74, 116);
      box(322, 475, 62, 66, -1);
      box(525, 481, 114, 62);
      box(538, 265, 58, 60, -1);
      break;
    case 2:
      box(290, 370, 62, 66, -1);
      box(407, 211, 120, 62);
      box(407, 524, 120, 62);
      box(553, 315, 68, 62);
      break;
    default:
      box(244, 245, 110, 60);
      box(335, 487, 116, 62);
      box(444, 362, 70, 96);
      box(610, 211, 64, 68, -1);
  }
  return [...half, ...half.map(item => ({ ...item, x: width - item.x, y: 2 * center.y - item.y }))];
}

export function newBattle(previous?: Pick<Battle, 'match' | 'score'>): Battle {
  const match = (previous?.match ?? 0) + 1;
  return {
    match, score: previous ? [...previous.score] : [0, 0],
    tick: -3 * hz, cowboys: [spawn(0), spawn(1)],
    inputs: [idle(), idle()], bullets: [], cacti: [], cover: layout(match),
    nextStar: 7 * hz, winner: null
  };
}

export function clamp(n: number, low: number, high: number) {
  return Math.max(low, Math.min(high, n));
}

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function overlaps(p: Point, box: Cover, margin: number) {
  return Math.abs(p.x - box.x) < box.w / 2 + margin &&
    Math.abs(p.y - box.y) < box.h / 2 + margin;
}

function constrain(p: Point, cover: Cover[], size = radius) {
  p.x = clamp(p.x, 41 + size, width - 41 - size);
  p.y = clamp(p.y, 108 + size, 636 - size);
  for (const box of cover) {
    if (!overlaps(p, box, size)) continue;
    const dx = p.x - box.x - clamp(p.x - box.x, -box.w / 2, box.w / 2);
    const dy = p.y - box.y - clamp(p.y - box.y, -box.h / 2, box.h / 2);
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < size) {
      p.x += dx * (size / d - 1);
      p.y += dy * (size / d - 1);
    }
  }
}

function move(b: Battle, side: Seat) {
  const p = b.cowboys[side];
  const input = b.inputs[side];
  const length = Math.hypot(input.x, input.y);
  if (p.dash !== input.dash && b.tick - p.lastDash >= dashDelay) {
    p.lastDash = b.tick;
    p.dashAngle = length ? Math.atan2(input.y, input.x) : input.aim ?? p.angle;
  }
  p.dash = input.dash;
  if (b.tick - p.lastDash < dashTime) {
    p.x += Math.cos(p.dashAngle) * 12;
    p.y += Math.sin(p.dashAngle) * 12;
  } else if (length) {
    p.x += input.x / length * speed / hz;
    p.y += input.y / length * speed / hz;
  }
  constrain(p, b.cover);
}

function shoot(b: Battle, side: Seat) {
  const p = b.cowboys[side];
  const input = b.inputs[side];
  let enemy: Point = b.cowboys[1 - side];
  if (input.aim === null) {
    for (const c of b.cacti) {
      if (b.tick >= c.active && distance(p, c) < Math.min(155, distance(p, enemy)) && clearPath(b, p, c, 4)) enemy = c;
    }
  }
  p.angle = input.aim ?? Math.atan2(enemy.y - p.y, enemy.x - p.x);
  if (!p.ammo && b.tick >= p.reload) p.ammo = capacity;
  const trigger = input.fire || input.press !== p.press;
  p.press = input.press;
  if (!trigger || !p.ammo || b.tick - p.lastShot < 17) return;
  p.lastShot = b.tick;
  if (--p.ammo === 0) p.reload = b.tick + reloadTime;
  for (const offset of p.boost > b.tick ? [0, -.19, .19] : [0]) {
    const angle = p.angle + offset;
    b.bullets.push({ side, x: p.x, y: p.y,
      vx: Math.cos(angle) * bulletSpeed / hz, vy: Math.sin(angle) * bulletSpeed / hz });
  }
}

function advanceBullets(b: Battle) {
  b.bullets = b.bullets.filter(shot => {
    shot.x += shot.vx;
    shot.y += shot.vy;
    if (shot.x < 32 || shot.x > width - 32 || shot.y < 88 || shot.y > 647) return false;
    const box = b.cover.find(item => item.hp && overlaps(shot, item, 4));
    if (box) {
      if (box.hp > 0) box.hp--;
      return false;
    }
    const cactus = b.cacti.findIndex(c => b.tick >= c.active && distance(shot, c) < 25);
    if (cactus >= 0) {
      b.cacti.splice(cactus, 1);
      return false;
    }
    const target = b.cowboys[1 - shot.side];
    if (distance(shot, target) > radius + 5 || b.tick - target.lastDash < dashTime) return true;
    if (b.tick - target.lastHit >= 23) {
      target.hp--;
      target.lastHit = b.tick;
    }
    return false;
  });
  if (b.cover.some(item => item.hp === 0)) b.cover = b.cover.filter(item => item.hp !== 0);
}

function chase(b: Battle) {
  const wave = 12 * hz;
  if (b.tick % wave === 4 * hz) {
    const left: Seat = b.cowboys[0].x <= b.cowboys[1].x ? 0 : 1;
    for (const target of sides) {
      const x = target === left ? 208 : width - 208;
      const y = b.cowboys[target].y < center.y ? 605 : 135;
      b.cacti.push({ x, y, target, active: b.tick + hz, goal: { x, y } });
    }
  }
  for (let i = b.cacti.length - 1; i >= 0; i--) {
    const c = b.cacti[i];
    const age = b.tick - c.active;
    if (age < 0) continue;
    if (age >= 2 * wave - hz) {
      b.cacti.splice(i, 1);
      continue;
    }
    if (age % 12 === 0 || distance(c, c.goal) < 3) {
      const goal = approach(b, c, b.cowboys[c.target], 14);
      c.goal = { x: goal.x, y: goal.y };
    }
    const length = distance(c, c.goal) || 1;
    const travel = Math.min(length, (120 + 70 * b.tick / duration) / hz);
    c.x += (c.goal.x - c.x) / length * travel;
    c.y += (c.goal.y - c.y) / length * travel;
    constrain(c, b.cover, 14);
    const hit = b.cowboys.find(p => distance(p, c) < 37);
    if (hit) {
      if (b.tick - hit.lastDash >= dashTime && b.tick - hit.lastHit >= 23) {
        hit.hp--;
        hit.lastHit = b.tick;
      }
      b.cacti.splice(i, 1);
    }
  }
}

// One fixed step, shared by server simulation, client prediction and offline games.
export function step(b: Battle) {
  if (b.winner !== null || ++b.tick <= 0) return;
  for (const side of sides) move(b, side);
  const [a, c] = b.cowboys;
  const d = distance(a, c);
  if (d < radius * 2) {
    const angle = Math.atan2(c.y - a.y, c.x - a.x);
    const push = radius - d / 2;
    for (const side of sides) {
      const p = b.cowboys[side];
      p.x += Math.cos(angle) * push * (side ? 1 : -1);
      p.y += Math.sin(angle) * push * (side ? 1 : -1);
      constrain(p, b.cover);
    }
  }
  if (b.tick >= b.nextStar) {
    const closest = distance(a, center) < distance(c, center) ? a : c;
    if (distance(closest, center) < 40) {
      closest.boost = b.tick + 5 * hz;
      closest.ammo = capacity;
      b.nextStar = b.tick + 13 * hz;
    }
  }
  for (const side of sides) shoot(b, side);
  advanceBullets(b);
  chase(b);
  if (!a.hp || !c.hp || b.tick >= duration) {
    b.winner = a.hp === c.hp ? 'draw' : a.hp > c.hp ? 0 : 1;
    if (b.winner !== 'draw') b.score[b.winner]++;
  }
}
