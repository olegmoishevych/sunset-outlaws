import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Room } from '../app/api/duel/room';

export const duels = sqliteTable('duels', {
  id: text('id').primaryKey(),
  revision: integer('revision').notNull(),
  updatedAt: integer('updated_at').notNull(),
  room: text('room', { mode: 'json' }).$type<Room>().notNull()
}, table => [index('duels_updated').on(table.updatedAt)]);
