import { clamp, duration, hz, sides, step } from './duel';
import type { Battle, Input, Pair, Snapshot } from './duel';
import type { Batch, Frame } from './protocol';
import { connectPeer } from './peer';

const interval = 1000 / hz;
const quantize = (value: number) => Math.round(value * 1000) / 1000;

// The local clock keeps moving between server checkpoints. Inputs are immutable
// per tick, so replaying late remote changes does not shift local key presses.
export class OnlineGame {
  private anchor: Snapshot;
  private world: Battle;
  private tick: number;
  private fraction = 0;
  private rate = 1;
  private received = 0;
  private dirty = false;
  private changes: Pair<Map<number, Input>> = [new Map(), new Map()];
  private previous?: Input;
  private peer?: ReturnType<typeof connectPeer>;
  private linkId?: string;

  constructor(packet: Snapshot, sent: number) {
    this.anchor = packet;
    this.world = structuredClone(packet.battle);
    this.tick = packet.battle.tick;
    this.update(packet, sent);
  }

  get connected() {
    return !!this.peer?.connected;
  }

  get stalled() {
    return performance.now() - this.received > 1500;
  }

  close() {
    this.peer?.close();
  }

  private receive(frame: Frame) {
    const side = 1 - this.anchor.seat;
    const sealed = this.anchor.timeline?.through[side] ?? this.anchor.battle.tick;
    if (this.anchor.paused || frame.tick <= sealed || frame.tick > this.tick + 60 || this.changes[side].has(frame.tick)) return;
    this.changes[side].set(frame.tick, frame.input);
    if (frame.tick <= this.tick) this.dirty = true;
  }

  update(packet: Snapshot, sent: number, deliveredId?: string) {
    const { battle, seat, timeline, link } = packet;
    const resume = this.anchor.paused || this.stalled;
    this.anchor = packet;
    this.received = performance.now();
    const target = timeline?.target ?? battle.tick;
    const halfTrip = clamp((this.received - sent) / 2 / interval, 0, 8);
    const desired = Math.min(duration, target + (packet.paused ? 0 : halfTrip));
    const error = desired - this.tick;
    if (packet.paused || resume || Math.abs(error) > 16) {
      this.tick = Math.max(timeline?.through[seat] ?? battle.tick, Math.round(desired));
      this.fraction = 0;
      this.previous = undefined;
      this.rate = 1;
    } else {
      this.rate = clamp(1 + error / 90, .95, 1.05);
    }
    this.tick = Math.max(this.tick, battle.tick);
    for (const side of sides) {
      const track = this.changes[side];
      for (const t of track.keys()) {
        if (packet.paused || t <= (timeline?.through[side] ?? battle.tick) || (side === seat && t > this.tick)) track.delete(t);
      }
      for (const f of timeline?.changes[side] ?? []) track.set(f.tick, f.input);
    }
    this.dirty = true;
    if (link && link.id !== this.linkId) {
      this.close();
      this.linkId = link.id;
      try {
        this.peer = connectPeer(link.id, seat, battle.match, change => this.receive(change));
      } catch {
        this.peer = undefined;
      }
    }
    if (this.peer && this.peer.id === deliveredId) this.peer.acknowledge();
    if (link) this.peer?.accept(link.sdp);
  }

  batch(): Batch {
    const { battle, seat, timeline, link } = this.anchor;
    const sealed = timeline?.through[seat] ?? battle.tick;
    const changes: Frame[] = [];
    for (let tick = sealed + 1; tick <= this.tick; tick++) {
      const input = this.changes[seat].get(tick);
      if (input) changes.push({ tick, input });
    }
    return { kind: 'frames', match: battle.match, through: this.tick, changes,
      link: link ? this.peer?.signal() : undefined };
  }

  private record(input: Input, flush: () => void) {
    const last = this.previous;
    const edge = !last || input.press !== last.press || input.dash !== last.dash || input.fire !== last.fire ||
      Math.sign(input.x) !== Math.sign(last.x) || Math.sign(input.y) !== Math.sign(last.y);
    if (!edge && (this.tick % 2 || (input.aim === last.aim && input.x === last.x && input.y === last.y))) return;
    const next = { ...input, x: quantize(input.x), y: quantize(input.y),
      aim: input.aim === null ? null : clamp(quantize(input.aim), -Math.PI, Math.PI) };
    this.previous = { ...input };
    this.changes[this.anchor.seat].set(this.tick, next);
    this.peer?.send({ tick: this.tick, input: next });
    if (edge && !this.connected) flush();
  }

  advance(elapsed: number, input: Input, flush: () => void) {
    if (!this.anchor.paused && !this.stalled && this.anchor.battle.winner === null) {
      this.fraction += elapsed * this.rate;
      const limit = Math.min(duration, this.anchor.battle.tick + 143);
      while (this.fraction >= interval && this.tick < limit) {
        this.tick++;
        this.record(input, flush);
        this.fraction -= interval;
      }
      if (this.tick === limit) this.fraction = 0;
    }
    if (this.dirty) {
      this.world = structuredClone(this.anchor.battle);
      this.dirty = false;
    }
    while (this.world.tick < this.tick && this.world.winner === null) {
      for (const side of sides) {
        const next = this.changes[side].get(this.world.tick + 1);
        if (next) this.world.inputs[side] = next;
      }
      step(this.world);
    }
    return this.world;
  }
}
