import { and, eq, lt } from 'drizzle-orm';
import { z } from 'zod';
import { duels } from '../../../db/schema';
import { getDb } from '../../../db';
import { control, frames, match } from '../../protocol';
import { createRoom, applyMove, snapshot } from './room';

const schema = z.object({
  id: z.string().uuid(),
  secret: z.string().uuid(),
  command: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('enter') }),
    z.object({ kind: z.literal('sync') }),
    z.object({ kind: z.literal('again'), match }),
    z.object({ kind: z.literal('input'), match, input: control }),
    frames
  ])
});

function json(payload: unknown, status = 200) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function processCommand({ id, secret, command }: z.infer<typeof schema>) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const key = btoa(String.fromCharCode(...new Uint8Array(digest)));
  const db = getDb();
  const byId = eq(duels.id, id);
  for (let retry = 0; retry < 5; retry++) {
    const row = await db.select().from(duels).where(byId).get();
    if (!row) {
      if (command.kind !== 'enter') return json({ error: 'Комната закрыта' }, 404);
      const room = createRoom(key);
      const inserted = await db.insert(duels).values({
        id, revision: 1, updatedAt: Date.now(), room
      }).onConflictDoNothing().returning({ id: duels.id });
      if (!inserted.length) continue;
      if (Math.random() < 0.05) {
        const cutoff = Date.now() - 7 * 86400000;
        await db.delete(duels).where(lt(duels.updatedAt, cutoff));
      }
      return json(snapshot(room, 0, 1));
    }
    const { room, revision } = row;
    const joining = !room.keys.includes(key);
    if (joining) {
      if (command.kind !== 'enter') return json({ error: 'Войди в комнату заново' }, 403);
      if (room.keys[1]) return json({ error: 'Оба места заняты. Создай новую дуэль.' }, 409);
      room.keys[1] = key;
    }
    const seat = room.keys[0] === key ? 0 : 1;
    if (!applyMove(room, seat, command) && !joining) return json(snapshot(room, seat, revision));

    const updated = await db.update(duels).set({ room, revision: revision + 1, updatedAt: Date.now() })
      .where(and(byId, eq(duels.revision, revision))).returning({ id: duels.id });
    if (updated.length) return json(snapshot(room, seat, revision + 1));
  }
  return json({ error: 'Комната занята, повторяем запрос' }, 503);
}

export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return json({ error: 'Требуется JSON' }, 415);
  }
  if (Number(request.headers.get('content-length')) > 49152) return json({ error: 'Запрос слишком большой' }, 413);
  const body = await request.text().catch(() => '');
  if (body.length > 49152) return json({ error: 'Запрос слишком большой' }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return json({ error: 'Требуется JSON' }, 400);
  }
  const data = schema.safeParse(raw);
  if (!data.success) return json({ error: 'Проверь ссылку на дуэль' }, 400);
  try {
    return await processCommand(data.data);
  } catch (error) {
    console.error('Duel transaction failed', data.data.command.kind, error instanceof Error ? error.name : 'Unknown');
    return json({ error: 'Связь прервалась' }, 503);
  }
}
