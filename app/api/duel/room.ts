import { duration, hz, idle, newBattle, sides, step } from '../../duel';
import type { Battle, Command, Pair, Seat, Snapshot, Timeline } from '../../duel';
import type { Frame } from '../../protocol';

export type Room = {
  keys: [string, string | null];
  battle: Battle;
  clock: number;
  seen: Pair<number>;
  rematch: Pair<boolean>;
  timeline?: Timeline;
  link?: { id: string; sdp: Pair<string | null>; expires: number };
};

export function createRoom(key: string): Room {
  return {
    keys: [key, null], battle: newBattle(), clock: 0,
    seen: [0, 0], rematch: [false, false]
  };
}

function ready(room: Room, now: number) {
  return room.seen.every(t => t > 0 && now - t < 2 * hz);
}

function suspend(room: Room) {
  // Both clients will resume at the last tick they have actually played.
  const { battle } = room;
  delete room.timeline;
  room.seen = [0, 0];
  for (const side of sides) {
    const { press, dash } = battle.cowboys[side];
    battle.inputs[side] = { ...idle(), press, dash };
  }
}

function beginLink(room: Room) {
  room.link = { id: crypto.randomUUID(), sdp: [null, null], expires: Date.now() + 20000 };
}

export function snapshot(room: Room, seat: Seat, revision: number): Snapshot {
  const link = room.link;
  return {
    revision, seat, battle: room.battle, paired: !!room.keys[1],
    paused: room.battle.winner === null && !ready(room, room.clock),
    rematch: room.rematch, timeline: room.timeline,
    link: link && link.expires > Date.now() ?
      { id: link.id, sdp: link.sdp[1 - seat] ?? undefined } : undefined
  };
}

// Each seat seals an immutable prefix of its own inputs. An overlapping retry
// can only append new ticks, and neither seat can advance the server clock.
function append(line: Timeline, seat: Seat, through: number, changes: Frame[]) {
  const end = Math.min(through, line.target + 8, duration);
  if (end <= line.through[seat]) return;
  let last = line.through[seat];
  for (const change of changes) {
    if (change.tick <= last || change.tick > end) continue;
    line.changes[seat].push(change);
    last = change.tick;
  }
  line.through[seat] = end;
}

function commit(b: Battle, line: Timeline) {
  const end = Math.min(line.target, ...line.through);
  for (let t = b.tick + 1; t <= end && b.winner === null; t++) {
    for (const seat of sides) {
      const queue = line.changes[seat];
      if (queue[0]?.tick === t) {
        b.inputs[seat] = queue[0].input;
        queue.shift();
      }
    }
    step(b);
  }
}

// The caller persists this copy only if the D1 revision still matches.
export function applyMove(room: Room, seat: Seat, command: Command): boolean {
  const legacy = !room.seen;
  if (legacy) {
    room.battle = newBattle(room.battle);
    room.rematch = [false, false];
    room.clock = 0;
    room.seen = [0, 0];
  }
  const upgrade = !room.battle.cacti;
  if (upgrade) room.battle.cacti = [];
  if (!room.keys[1] || command.kind === 'sync') return legacy || upgrade;
  if (command.kind === 'enter') {
    beginLink(room);
    suspend(room);
    return true;
  }
  const { battle } = room;
  if (battle.match !== command.match) return false;
  if (command.kind === 'again') {
    if (battle.winner === null || room.rematch[seat]) return false;
    room.rematch[seat] = true;
    if (room.rematch.every(Boolean)) {
      room.battle = newBattle(battle);
      room.rematch = [false, false];
      room.seen = [0, 0];
      delete room.timeline;
      beginLink(room);
    }
    return true;
  }
  if (battle.winner !== null) return false;
  const now = Math.max(room.clock, Math.floor(Date.now() * hz / 1000));
  if (room.seen.every(Boolean) && !ready(room, now)) suspend(room);
  const line: Timeline = room.timeline ??= {
    target: battle.tick, through: [battle.tick, battle.tick], changes: [[], []]
  };
  const playing = ready(room, now);
  if (playing) {
    line.target = Math.min(duration, line.target + now - room.clock, battle.tick + 135);
  }
  room.seen[seat] = now;
  room.clock = now;
  if (room.link && room.link.expires <= Date.now()) delete room.link;
  if (command.kind === 'frames') {
    const link = command.link;
    if (link && room.link?.id === link.id) {
      if (link.open && seat === 0) delete room.link;
      else if (link.sdp) room.link.sdp[seat] = link.sdp;
    }
    if (playing) append(line, seat, command.through, command.changes);
  } else if (playing) {
    // Existing tabs still send a single control sample.
    append(line, seat, line.target, [{ tick: line.through[seat] + 1, input: command.input }]);
  }
  commit(battle, line);
  if (battle.winner !== null) delete room.link;
  return true;
}
