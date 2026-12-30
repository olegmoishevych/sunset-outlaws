import { bulletSpeed, center, clamp, distance, speed, width } from './duel';
import { approach, clearPath } from './path';
import type { Battle } from './duel';

export function steerBot(b: Battle) {
  if (b.tick < 15 || b.tick % 10) return;
  const [fox, bot] = b.cowboys;
  const [other, input] = b.inputs;
  const range = distance(fox, bot);
  const angle = Math.atan2(fox.y - bot.y, fox.x - bot.x);
  const visible = clearPath(b, bot, fox, 4);
  const chaseStar = b.nextStar <= b.tick + 50;
  if (chaseStar || !visible || range > 455) {
    const goal = approach(b, bot, chaseStar ? center : fox);
    input.x = goal.x - bot.x;
    input.y = goal.y - bot.y;
  } else {
    const strafe = Math.sin(b.tick / 52) > 0 ? 1 : -1;
    const forward = clamp((range - 280) / 140, -1, 1);
    input.x = Math.cos(angle) * forward - Math.sin(angle) * strafe;
    input.y = Math.sin(angle) * forward + Math.cos(angle) * strafe;
    if (bot.y < 165 || bot.y > 580) input.y = Math.sign(center.y - bot.y);
    if (bot.x < 100 || bot.x > width - 100) input.x = Math.sign(center.x - bot.x);
  }
  const danger = b.bullets.find(s => !s.side && distance(s, bot) < 145 &&
    Math.hypot(s.x + s.vx * 8 - bot.x, s.y + s.vy * 8 - bot.y) < 52);
  if (danger && Math.random() < .5) {
    input.x = -danger.vy;
    input.y = danger.vx;
    if (input.y * (center.y - bot.y) < 0) {
      input.x *= -1;
      input.y *= -1;
    }
    input.dash++;
  }
  const cactus = b.cacti.find(c => c.active <= b.tick && distance(c, bot) < 150 && clearPath(b, bot, c, 4));
  if (cactus) {
    input.aim = Math.atan2(cactus.y - bot.y, cactus.x - bot.x);
    input.fire = true;
    return;
  }
  const lead = Math.random() * speed * range / bulletSpeed / (Math.hypot(other.x, other.y) || 1);
  input.aim = Math.atan2(fox.y + other.y * lead - bot.y, fox.x + other.x * lead - bot.x)
    + (Math.random() - .5) * .18;
  input.fire = visible && Math.random() < .8;
}
