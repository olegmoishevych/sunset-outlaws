import type { Battle, Point } from './duel';

// Segment against expanded boxes. A path is blocked when the x and y
// intersection intervals overlap somewhere between the two endpoints.
export function clearPath(b: Battle, a: Point, end: Point, margin: number) {
  const dx = end.x - a.x;
  const dy = end.y - a.y;
  for (const box of b.cover) {
    const x = box.x - a.x;
    const y = box.y - a.y;
    const w = box.w / 2 + margin;
    const h = box.h / 2 + margin;
    if ((!dx && Math.abs(x) >= w) || (!dy && Math.abs(y) >= h)) continue;
    const x1 = dx ? (x - w) / dx : -Infinity;
    const x2 = dx ? (x + w) / dx : Infinity;
    const y1 = dy ? (y - h) / dy : -Infinity;
    const y2 = dy ? (y + h) / dy : Infinity;
    if (Math.max(0, Math.min(x1, x2), Math.min(y1, y2)) <
        Math.min(1, Math.max(x1, x2), Math.max(y1, y2))) return false;
  }
  return true;
}

// Shortest visible route around corners, recomputed only at steering ticks.
export function approach(b: Battle, from: Point, to: Point, margin = 19): Point {
  if (clearPath(b, from, to, margin)) return to;
  const points: Point[] = [to];
  for (const box of b.cover) {
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      const x = box.x + dx * (box.w / 2 + margin + 4);
      const y = box.y + dy * (box.h / 2 + margin + 4);
      if (y >= 108 + margin && y <= 636 - margin) points.push({ x, y });
    }
  }
  const costs = points.map(() => Infinity);
  const first = points.map(() => to);
  const visited = new Set<Point>();
  let current = from;
  let cost = 0;
  let next = to;
  while (current !== to) {
    visited.add(current);
    let best = Infinity;
    let chosen = -1;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (visited.has(p)) continue;
      const total = cost + Math.hypot(p.x - current.x, p.y - current.y);
      if (total < costs[i] && clearPath(b, current, p, margin)) {
        costs[i] = total;
        first[i] = current === from ? p : next;
      }
      const estimate = costs[i] + Math.hypot(p.x - to.x, p.y - to.y);
      if (estimate < best) {
        chosen = i;
        best = estimate;
      }
    }
    if (chosen < 0) return to;
    current = points[chosen];
    cost = costs[chosen];
    next = first[chosen];
  }
  return next;
}
