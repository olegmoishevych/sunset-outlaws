import { useCallback, useEffect, useRef, useState } from 'react';
import { idle, newBattle } from './duel';
import { OnlineGame } from './network';
import type { Battle, Command, Input, Pair, Snapshot } from './duel';

type Session = { id: string; secret: string };
export type Mode = 'menu' | 'online' | 'bot' | 'local';
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function identity(id: string): Session {
  const fallback = crypto.randomUUID();
  try {
    const name = 'sunset.seat.' + id;
    const saved = localStorage.getItem(name);
    if (saved && idPattern.test(saved)) return { id, secret: saved };
    localStorage.setItem(name, fallback);
  } catch {
    // The current tab can still play when storage is unavailable.
    return { id, secret: fallback };
  }
  return { id, secret: fallback };
}

async function send(session: Session, command: Command) {
  const response = await fetch('/api/duel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...session, command }),
    signal: AbortSignal.timeout(4000)
  });
  if (response.status >= 500) throw new Error('Восстанавливаем связь…');
  if (!response.ok) {
    const body = await response.json();
    const message = typeof body === 'object' && body && 'error' in body ? String(body.error) : 'Не удалось войти';
    return { error: message, data: null };
  }
  const data: Snapshot = await response.json();
  return { error: null, data };
}

function offline(previous?: Snapshot): Snapshot {
  return {
    revision: 0, seat: 0, battle: newBattle(previous?.battle),
    paired: true, paused: false, rematch: [false, false]
  };
}

export function useDuel() {
  const [view, setView] = useState<Snapshot | null>(null);
  const [mode, setMode] = useState<Mode>('menu');
  const [session, setSession] = useState<Session | null>(null);
  const [invite, setInvite] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [direct, setDirect] = useState(false);
  const inputs = useRef<Pair<Input>>([idle(), idle()]);
  const network = useRef<OnlineGame | null>(null);
  const rematch = useRef(false);
  const flush = useRef<(() => void) | null>(null);

  const leave = useCallback(() => {
    setSession(null);
    setDirect(false);
    inputs.current = [idle(), idle()];
    rematch.current = false;
    setBusy(false);
    setView(null);
    setMessage('');
    setMode('menu');
    setInvite('');
    history.replaceState(null, '', location.pathname);
  }, []);

  function enter() {
    const id = invite || crypto.randomUUID();
    setMessage('');
    setInvite(id);
    history.replaceState(null, '', '?duel=' + id);
    setSession(identity(id));
    setMode('online');
  }

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('duel');
    if (id && idPattern.test(id)) setInvite(id);
  }, []);

  useEffect(() => {
    if (!session) return;
    const room = session;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let current: Snapshot | null = null;
    let polling = false;
    let lastSent = 0;
    let pending = false;

    function command(): Command {
      if (!current) return { kind: 'enter' };
      const { battle, paired } = current;
      if (rematch.current) return { kind: 'again', match: battle.match };
      if (!paired || battle.winner !== null) return { kind: 'sync' };
      return network.current?.batch() ?? { kind: 'sync' };
    }

    // Serialize requests per seat, with low-frequency polling outside the fight.
    async function poll() {
      if (stopped || polling || document.hidden) return;
      clearTimeout(timer);
      polling = true;
      const sent = performance.now();
      lastSent = sent;
      pending = false;
      const action = command();
      let delay = 600;
      try {
        const result = await send(room, action);
        if (stopped) return;
        if (!result.data) {
          leave();
          setMessage(result.error);
          return;
        }
        const next = result.data;
        if (current?.battle.match !== next.battle.match) {
          const { press, dash } = next.battle.inputs[next.seat];
          inputs.current[next.seat] = { ...idle(), press, dash };
          rematch.current = false;
          setBusy(false);
        }
        if (action.kind === 'again') {
          rematch.current = false;
          setBusy(false);
        }
        setMessage('');
        const playing = next.paired && next.battle.winner === null;
        if (playing && (!network.current || current?.battle.match !== next.battle.match)) {
          network.current?.close();
          network.current = new OnlineGame(next, sent);
        } else {
          const deliveredId = action.kind === 'frames' && action.link?.sdp ? action.link.id : undefined;
          network.current?.update(next, sent, deliveredId);
          if (!playing) network.current?.close();
        }
        if (!current || current.paired !== next.paired || next.paused !== current.paused ||
          current.battle.match !== next.battle.match || current.battle.winner !== next.battle.winner ||
          next.rematch.some((ready, i) => ready !== current?.rematch[i])) setView(next);
        current = next;
        const connected = !!network.current?.connected;
        setDirect(connected);
        const period = next.paused ? 230 : connected ? 300 : pending ? 45 : 85;
        delay = playing ? Math.max(0, period - (performance.now() - sent)) : 850;
      } catch {
        if (!stopped) setMessage('Связь прервалась. Подключаемся…');
      } finally {
        polling = false;
        if (!stopped) timer = setTimeout(poll, delay);
      }
    }
    flush.current = () => {
      if (current?.paused) return;
      pending = true;
      if (polling) return;
      clearTimeout(timer);
      timer = setTimeout(poll, Math.max(0, lastSent + 45 - performance.now()));
    };
    void poll();
    document.addEventListener('visibilitychange', poll);
    return () => {
      stopped = true;
      network.current?.close();
      network.current = null;
      flush.current = null;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [session, leave]);

  function start(kind: 'bot' | 'local') {
    leave();
    setMode(kind);
    setView(offline());
  }

  function again() {
    if (!view || view.battle.winner === null) return;
    if (mode !== 'online') {
      inputs.current = [idle(), idle()];
      setView(offline(view));
    } else {
      setBusy(true);
      rematch.current = true;
      flush.current?.();
    }
  }

  const finish = useCallback((battle: Battle) => {
    setView(current => current && { ...current, battle });
  }, []);

  return { mode, view, invite, message, busy, inputs, flush, network, direct, leave, start, enter, again, finish };
}
