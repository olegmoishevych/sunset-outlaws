import { z } from 'zod';
import { duration, hz } from './duel';

const axis = z.number().min(-1).max(1);
const counter = z.number().int().min(0).max(1_000_000_000);
export const match = z.number().int().positive();
export const tick = z.number().int().min(-3 * hz).max(duration);
export const control = z.object({
  x: axis, y: axis, aim: z.number().min(-Math.PI).max(Math.PI).nullable(),
  fire: z.boolean(), press: counter, dash: counter
});
export const frame = z.object({ tick, input: control });
export const direct = z.object({ match, frame });
export const frames = z.object({
  kind: z.literal('frames'), match, through: tick, changes: z.array(frame).max(150),
  link: z.object({ id: z.string().uuid(), sdp: z.string().max(12288).optional(), open: z.boolean() }).optional()
});
export type Frame = z.infer<typeof frame>;
export type Batch = z.infer<typeof frames>;
