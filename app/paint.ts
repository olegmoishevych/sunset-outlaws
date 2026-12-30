import { center, clamp, dashDelay, dashTime, height, hz, reloadTime, sides, width } from './duel';
import type { Battle, Cactus, Cover, Point, Seat } from './duel';
import { effect } from './effects';

type Context = CanvasRenderingContext2D;
type Particle = Point & { dx: number; dy: number; size: number; life: number; color: string };
const colors = ['#ff5140', '#38fff8'];
const ink = '#351312';

function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  return image;
}

function oval(ctx: Context, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fill();
}

function cover(ctx: Context, img: HTMLImageElement, box: Cover) {
  const { x, y, w, h, hp } = box;
  const cols = w > 100 ? 2 : 1;
  const rows = h > 90 ? 2 : 1;
  const bw = w / cols;
  const bh = h / rows;
  const barrel = hp < 0;
  ctx.save();
  ctx.translate(x - w / 2, y - h / 2);
  ctx.shadowColor = '#642413ac';
  ctx.shadowOffsetY = 8;
  ctx.shadowOffsetX = 5;
  ctx.shadowBlur = 5;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (img.naturalWidth) {
        if (barrel) ctx.drawImage(img, 797, 20, 560, 690, 0, -7, w, h + 8);
        else ctx.drawImage(img, 99, 46, 592, 646, i * bw - 1, j * bh - 8, bw + 2, bh + 9);
      } else {
        ctx.fillStyle = barrel ? '#532917' : '#a4481c';
        ctx.fillRect(i * bw, j * bh, bw, bh);
      }
    }
  }
  ctx.shadowColor = 'transparent';
  if (hp > 0 && hp < 4) {
    ctx.strokeStyle = '#41100a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * .45, -2);
    ctx.lineTo(w * .38, h * .23);
    ctx.lineTo(w * .55, h * .29);
    if (hp < 3) {
      ctx.lineTo(w * .31, h * .54);
      ctx.lineTo(w * .53, h * .59);
    }
    if (hp === 1) ctx.lineTo(w * .44, h);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillRect(w / 2 - 19, h - 3, 38, 7);
    ctx.fillStyle = '#ffbe41';
    ctx.fillRect(w / 2 - 17, h - 1, 8.5 * hp, 3);
  }
  ctx.restore();
}

function revolver(ctx: Context, age: number, angle: number) {
  ctx.save();
  ctx.rotate(angle);
  if (Math.cos(angle) < 0) ctx.scale(1, -1);
  ctx.translate(age < 5 ? -4 : 0, 0);
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink;
  ctx.fillStyle = '#7c4431';
  ctx.beginPath();
  ctx.roundRect(6, -2, 21, 10, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bdc7cd';
  ctx.beginPath();
  ctx.roundRect(19, -7, 23, 7, 2);
  ctx.roundRect(16, -6, 13, 11, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#554453';
  ctx.fillRect(19, -3, 7, 3);
  ctx.fillStyle = '#fffce4';
  ctx.fillRect(29, -6, 11, 2);
  if (age < 5) {
    ctx.fillStyle = '#fffbb2';
    ctx.strokeStyle = '#ff8d0d';
    ctx.shadowColor = '#ff9d00';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(42, -3);
    ctx.lineTo(54, -15);
    ctx.lineTo(52, -6);
    ctx.lineTo(70, -3);
    ctx.lineTo(52, -1);
    ctx.lineTo(54, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function actor(ctx: Context, img: HTMLImageElement, b: Battle, side: Seat, me: boolean, pos: Point) {
  const p = b.cowboys[side];
  const input = b.inputs[side];
  const dash = b.tick - p.lastDash;
  const hurt = b.tick - p.lastHit;
  const running = b.tick > 0 && (input.x || input.y || dash < dashTime);
  const frame = running ? [1, 2, 3, 2][Math.floor(b.tick / 5) % 4] : 0;
  const face = Math.cos(p.angle) >= 0 ? 1 : -1;
  const boost = b.tick < p.boost && p.boost > 0;
  const lift = running && frame !== 2 ? 3 : 0;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  oval(ctx, 3, 26, 33, 10, '#52170780');
  oval(ctx, 0, 25, 29, 10, colors[side]);
  oval(ctx, 0, 25, 25, 7, '#451d1a');
  if (boost) {
    ctx.shadowColor = '#ffff51';
    ctx.shadowBlur = 20;
    oval(ctx, 0, 0, 31, 34, '#ffed436e');
    ctx.shadowBlur = 0;
  }
  if (me && input.aim !== null && b.tick > 0) {
    ctx.save();
    ctx.rotate(p.angle);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = '#fffce6c9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(52, 0);
    ctx.lineTo(126, 0);
    ctx.stroke();
    ctx.restore();
  }
  const behind = Math.sin(p.angle) < -.55;
  if (behind) revolver(ctx, b.tick - p.lastShot, p.angle);
  ctx.save();
  ctx.scale(face, 1);
  if (hurt < 9 && hurt % 4 < 3) ctx.filter = 'brightness(2)';
  if (img.naturalWidth) {
    ctx.drawImage(img, frame * 384, side * 512, 384, 512, -41, -51 - lift, 72, 90);
  } else {
    oval(ctx, 0, 0, 23, 23, colors[side]);
  }
  ctx.restore();
  if (!behind) revolver(ctx, b.tick - p.lastShot, p.angle);
  if (hurt < 23) {
    ctx.font = '22px Russo, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = ink;
    ctx.fillStyle = '#fff4ce';
    ctx.strokeText('−1', 25, -36 - hurt);
    ctx.fillText('−1', 25, -36 - hurt);
  }
  const top = pos.y < 153 ? 43 : -56;
  ctx.fillStyle = '#37100ce6';
  ctx.beginPath();
  ctx.roundRect(-26, top - 5, 52, me ? 14 : 10, 4);
  ctx.fill();
  ctx.fillStyle = colors[side];
  for (let i = 0; i < p.hp; i++) ctx.fillRect(-24 + i * 9.8, top - 3, 8.7, 6);
  if (me) {
    ctx.fillStyle = '#fff3ba';
    ctx.fillRect(-23, top + 5, 46 * Math.min(1, dash / dashDelay), 2);
  }
  if (me && b.tick < hz) {
    ctx.font = '16px Russo, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 5;
    ctx.fillStyle = '#fff5ce';
    ctx.strokeText('ВЫ', 0, top - 11);
    ctx.fillText('ВЫ', 0, top - 11);
  }
  if (!p.ammo || boost) {
    const ratio = !p.ammo ? 1 - (p.reload - b.tick) / reloadTime : (p.boost - b.tick) / (5 * hz);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffed77';
    ctx.beginPath();
    ctx.arc(0, 0, 36, -Math.PI / 2, Math.PI * 2 * ratio - Math.PI / 2);
    ctx.stroke();
  }
  ctx.restore();
}

function cactus(ctx: Context, img: HTMLImageElement, c: Cactus, tick: number) {
  const age = tick - c.active;
  ctx.save();
  ctx.translate(c.x, c.y);
  if (age < 0) {
    ctx.strokeStyle = '#ffef9b';
    ctx.lineWidth = 3;
    oval(ctx, 0, 0, 28, 28, '#981a0bbf');
    ctx.beginPath();
    ctx.arc(0, 0, 28, -Math.PI / 2, (1 + age / hz) * 2 * Math.PI - Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = '#fff4cc';
    ctx.font = '32px Russo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 11);
  } else {
    const bounce = Math.sin(age * .32);
    oval(ctx, 2, 16, 21, 7, '#632a15a1');
    ctx.translate(0, -3 - Math.abs(bounce) * 5);
    ctx.rotate(bounce * .22);
    if (img.naturalWidth) ctx.drawImage(img, -26, -26, 52, 52);
    else oval(ctx, 0, 0, 20, 20, '#5b9a22');
  }
  ctx.restore();
}

export function createPainter(canvas: HTMLCanvasElement, scenery: HTMLCanvasElement, initial: Battle) {
  const ctx = canvas.getContext('2d');
  const coverLayer = scenery.getContext('2d');
  if (!ctx || !coverLayer) throw new Error('Canvas недоступен');
  const runners = loadImage('/runners.webp');
  const props = loadImage('/props.webp');
  const monster = loadImage('/cactus.webp');
  const ratio = clamp(canvas.clientWidth / width * (window.devicePixelRatio || 1), 1, 2);
  canvas.width = scenery.width = Math.round(width * ratio);
  canvas.height = scenery.height = Math.round(height * ratio);
  coverLayer.scale(ratio, ratio);
  coverLayer.imageSmoothingQuality = 'high';
  ctx.scale(ratio, ratio);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.imageSmoothingQuality = 'high';
  const positions = initial.cowboys.map(p => ({ x: p.x, y: p.y }));
  let particles: Particle[] = [];
  let lastTick = initial.tick;
  const lastPlayers = initial.cowboys.map(p => ({ ...p }));
  let lastCover: Cover[] = [];
  let lastCacti: Cactus[] = [];
  let propsReady = false;
  let lastFrame = performance.now();
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function scatter(p: Point, count: number, color: string, spread: number) {
    if (!motion) return;
    for (let i = 0; i < count; i++) {
      particles.push({ x: p.x, y: p.y, color, size: 2 + Math.random() * 5, life: 1,
        dx: (Math.random() - .5) * spread, dy: (Math.random() - .5) * spread });
    }
  }

  return function draw(b: Battle, me: Seat | null, silent: boolean, now: number) {
    const dt = clamp((now - lastFrame) / 16.67, 0, 4);
    lastFrame = now;
    const fresh = b.tick !== lastTick;
    ctx.clearRect(0, 0, width, height);
    if (b.tick >= b.nextStar && props.naturalWidth) {
      const size = 53 + Math.sin(b.tick / 8) * 3;
      ctx.save();
      ctx.shadowColor = '#ffe735';
      ctx.shadowBlur = 18;
      oval(ctx, center.x, center.y, 34, 34, '#fff3b48f');
      ctx.drawImage(props, 1450, 34, 660, 630, center.x - size / 2, center.y - size / 2, size, size);
      ctx.restore();
    }
    if (propsReady !== !!props.naturalWidth || b.cover.length !== lastCover.length ||
      b.cover.some((box, i) => box.hp !== lastCover[i].hp)) {
      coverLayer.clearRect(0, 0, width, height);
      for (const box of b.cover) cover(coverLayer, props, box);
      propsReady = !!props.naturalWidth;
      for (const box of lastCover) {
        const next = b.cover.find(c => c.x === box.x && c.y === box.y);
        if (next && next.hp === box.hp) continue;
        scatter(box, next ? 6 : 28, '#783919', next ? 4 : 10);
        if (!next && !silent) effect('break');
      }
      lastCover = b.cover.map(box => ({ ...box }));
    }
    if (fresh) {
      for (const old of lastCacti) {
        if (b.cacti.some(c => c.active === old.active && c.target === old.target)) continue;
        scatter(old, 16, '#629318', 6);
        scatter(old, 8, '#ffdd52', 6);
      }
      lastCacti = b.cacti.map(c => ({ ...c }));
    }
    for (const c of b.cacti) cactus(ctx, monster, c, b.tick);
    for (const side of sides) {
      const p = b.cowboys[side];
      const old = lastPlayers[side];
      const pos = positions[side];
      const remote = me !== null && side !== me;
      const gap = Math.hypot(p.x - pos.x, p.y - pos.y);
      const limit = b.tick - p.lastDash < dashTime ? 15 : remote ? 7 : 9;
      const smooth = Math.min(1 - Math.pow(remote ? .66 : .27, dt), limit * dt / (gap || 1));
      pos.x += (p.x - pos.x) * smooth;
      pos.y += (p.y - pos.y) * smooth;
      if (!fresh) continue;
      if (p.lastHit > old.lastHit) scatter(p, 14, '#fff4a2', 7);
      if (p.boost > old.boost) scatter(p, 34, '#ffed54', 9);
      const dashing = b.tick - p.lastDash < dashTime;
      if (dashing) scatter(pos, 4, colors[side], 3);
      if (b.tick % 4 === 0 && (old.x !== p.x || old.y !== p.y)) {
        scatter({ x: pos.x, y: pos.y + 23 }, 3, '#ffe2ae', 2);
      }
      if (!silent) {
        if (p.lastShot - old.lastShot > 8) effect('fire');
        if (p.lastDash - old.lastDash > 15) effect('dash');
        if (p.lastHit - old.lastHit > 10) effect('hit');
        if (p.boost > old.boost) effect('boost');
        if (old.ammo && !p.ammo) effect('reload');
      }
      Object.assign(old, p);
    }
    particles = particles.filter(p => {
      p.life -= dt * .047;
      if (p.life <= 0) return false;
      p.x += p.dx * dt;
      p.y += p.dy * dt;
      ctx.globalAlpha = p.life;
      oval(ctx, p.x, p.y, p.size * p.life, p.size * .8 * p.life, p.color);
      return true;
    });
    ctx.globalAlpha = 1;
    for (const side of sides) actor(ctx, runners, b, side, me === side, positions[side]);
    for (const s of b.bullets) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      const glow = ctx.createLinearGradient(-35, 0, 6, 0);
      glow.addColorStop(0, 'transparent');
      glow.addColorStop(.8, colors[s.side]);
      ctx.fillStyle = glow;
      ctx.fillRect(-35, -4, 39, 8);
      oval(ctx, 0, 0, 9, 6, ink);
      oval(ctx, 0, 0, 7, 4.5, colors[s.side]);
      oval(ctx, 1, -1, 5, 2.5, '#fffedf');
      ctx.restore();
    }
    lastTick = b.tick;
  };
}
