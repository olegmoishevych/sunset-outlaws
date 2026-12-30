import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Crosshair, Footprints, Heart, Move, Shield, Star, Zap } from 'lucide-react';
import { capacity, clamp, dashDelay, duration, hz, maxHp, names, sides, step } from './duel';
import type { Battle, Input, Pair, Seat, Snapshot } from './duel';
import type { OnlineGame } from './network';
import type { Mode } from './useDuel';
import { steerBot } from './bot';
import { bindControls } from './controls';
import { createPainter } from './paint';

export function Scenery() {
  return <div className="scene" aria-hidden="true">
    <div className="dust">{Array.from({ length: 22 }, (_, i) =>
      <i key={i} style={{ left: (i * 41 % 103) + '%', bottom: (14 + i * 13 % 48) + '%', animationDelay: -i * 1.27 + 's' }}/>)}</div>
    {sides.map(side => <div className={'actor side' + side} key={side}>
      <div className="shadow"/><div className="fighter"/>
    </div>)}
    <div className="vs">VS</div>
    <div className="shading"/>
  </div>;
}

function readHud(b: Battle) {
  return {
    time: Math.ceil((duration - Math.max(0, b.tick)) / hz),
    countdown: Math.ceil(-b.tick / hz),
    go: b.tick >= 0 && b.tick < 28,
    players: b.cowboys.map(p => ({
      hp: p.hp, ammo: p.ammo,
      boost: p.boost > 0 ? Math.max(0, Math.ceil((p.boost - b.tick) / hz)) : 0,
      dash: Number(b.tick - p.lastDash >= dashDelay)
    }))
  };
}
type Hud = ReturnType<typeof readHud>;

function ScoreBoard({ hud, mode, seat, score }: { hud: Hud; mode: Mode; seat: Seat; score: Pair<number> }) {
  return <section className="scoreboard">
    {sides.map(side => {
      const { hp, ammo, boost, dash } = hud.players[side];
      return <div key={side} className={'badge side' + side}>
        <div className="name">
          <b>{names[side]}</b>
          {mode === 'local' ? <em>{side ? '2' : '1'}</em> :
            side === seat ? <em>Вы</em> : mode === 'bot' && <em>Бот</em>}
          <div className="ammo" aria-label={'Патронов ' + ammo}>
            {Array.from({ length: capacity }, (_, i) => <i key={i} className={i < ammo ? 'gold' : ''}/>)}
          </div>
        </div>
        <div className="stats">
          <div className="hearts" aria-label={'Жизней ' + hp}>
            {Array.from({ length: maxHp }, (_, i) => <Heart key={i} className={i < hp ? 'red' : ''}/>)}
          </div>
          <div className="power">{boost ? <><Star/>{boost}</> : <Zap className={dash < 1 ? 'charging' : ''}/>}</div>
        </div>
      </div>;
    })}
    <div className={'count' + (hud.time <= 10 ? ' urgent' : '')}>
      <strong>{Math.floor(hud.time / 60)}:{String(hud.time % 60).padStart(2, '0')}</strong>
      <small>{score[0]} : {score[1]}</small>
    </div>
  </section>;
}

type ArenaProps = {
  view: Snapshot;
  network: RefObject<OnlineGame | null>;
  mode: Mode;
  inputs: RefObject<Pair<Input>>;
  flush: RefObject<(() => void) | null>;
  blocked: boolean;
  muted: boolean;
  finish: (battle: Battle) => void;
};

export function Arena({ view, mode, inputs, flush, network, blocked, muted, finish }: ArenaProps) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scenery = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ view, blocked, muted });
  const [hud, setHud] = useState(() => readHud(view.battle));
  const [lag, setLag] = useState(false);
  const { seat, battle } = view;
  const local = mode === 'local';
  const online = mode === 'online';

  useEffect(() => { latest.current = { view, blocked, muted }; }, [view, blocked, muted]);

  useEffect(() => {
    if (!canvas.current || !scenery.current || !root.current) return;
    let world = structuredClone(latest.current.view.battle);
    const draw = createPainter(canvas.current, scenery.current, world);
    const controls = bindControls(root.current, canvas.current, inputs.current, seat, local);
    let frame: number;
    let last = performance.now();
    let hudTime = 0;
    let budget = 0;
    let stalled = false;
    const interval = 1000 / hz;
    let lastHud = readHud(world);
    const sendChanges = () => flush.current?.();

    function animate(now: number) {
      const { view: packet, blocked, muted } = latest.current;
      const expired = online && !!network.current?.stalled;
      if (expired !== stalled) {
        stalled = expired;
        setLag(expired);
      }
      if (blocked) controls.reset();
      else controls.sample(world);
      const elapsed = clamp(now - last, 0, 100);
      last = now;
      if (online) {
        world = network.current?.advance(elapsed, inputs.current[seat], sendChanges) ?? packet.battle;
      } else if (!blocked && !document.hidden) {
        budget += elapsed;
        while (budget >= interval && world.winner === null) {
          world.inputs[seat] = inputs.current[seat];
          if (local) world.inputs[1] = inputs.current[1];
          if (mode === 'bot') steerBot(world);
          step(world);
          budget -= interval;
        }
      }
      const over = online ? packet.battle.winner !== null : world.winner !== null;
      draw(world, local ? null : seat, muted, now);
      if (now - hudTime > 65 || over) {
        hudTime = now;
        const next = readHud(world);
        if (lastHud.time !== next.time || lastHud.countdown !== next.countdown || lastHud.go !== next.go ||
          next.players.some((p, i) => {
            const old = lastHud.players[i];
            return p.hp !== old.hp || p.ammo !== old.ammo || p.boost !== old.boost || p.dash !== old.dash;
          })) {
          lastHud = next;
          setHud(next);
        }
      }
      if (over) {
        if (!online) finish(world);
        return;
      }
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      controls.remove();
    };
  }, [mode, seat, local, online, finish, inputs, flush, network]);

  const waiting = online && (view.paused || lag);
  return <div className={'arena' + (local ? ' same-device' : '')} ref={root}>
    <div className="field">
      <canvas ref={scenery} className="cover-layer" aria-hidden="true"/>
      <canvas ref={canvas} aria-label="Арена дуэли. Управление описано в правилах."/>
    </div>
    <ScoreBoard hud={hud} mode={mode} seat={seat} score={battle.score}/>
    {battle.winner === null && <>
      {waiting ? <div className="reconnect caption"><span className="pulse"/>
        {lag ? 'Восстанавливаем связь…' : 'Ждём соперника…'}</div> :
        (hud.countdown > 0 || hud.go) && <div className="countdown" key={hud.countdown}>
          {hud.go ? 'В бой!' : hud.countdown}
        </div>}
      <div className="hints">
        {local ? <>
          <span><b>Лис</b> WASD · Пробел · Левый Shift</span>
          <span><b>Енот</b> Стрелки · Enter · Правый Shift</span>
        </> : <>
          <span><kbd>WASD</kbd> Бег</span><span><kbd>ЛКМ</kbd> Огонь</span>
          <span><kbd>Пробел</kbd> Автоприцел</span><span><kbd>Shift</kbd> Рывок</span>
        </>}
      </div>
      {!local && <div className="touch">
        <div className="pad" data-stick="move" aria-label="Движение"><span><Move/></span></div>
        <button className="dash" data-dash="" aria-label="Рывок" disabled={hud.players[seat].dash < 1}><Zap/></button>
        <div className="pad fire" data-stick="aim" aria-label="Огонь и прицел"><span><Crosshair/></span></div>
      </div>}
    </>}
  </div>;
}

export function Rules() {
  return <>
    <h2>Как играть</h2>
    <p>У каждого пять сердец. Побеждает тот, кто выбьет все сердца соперника или сохранит больше к концу раунда. На бой — 75 секунд.</p>
    <div className="guide">
      <div><span className="icon move"><Footprints/></span><div><strong>Бег и рывок</strong>
        <p>Беги на WASD или стрелках. Нажми Shift для рывка сквозь пули. На телефоне двигай левый стик и жми молнию.</p></div></div>
      <div><span className="icon"><Crosshair/></span><div><strong>Стрельба на ходу</strong>
        <p>Целься мышью и зажми левую кнопку. Пробел включает стрельбу с автоприцелом. На телефоне удерживай прицел или тяни его в нужную сторону. Перезарядка автоматическая.</p></div></div>
      <div><span className="icon guard"><Shield/></span><div><strong>Укрытия</strong>
        <p>Бочки не пробить. Ящик разлетается после четырёх попаданий.</p></div></div>
      <div><img width="42" height="42" alt="" src="/cactus.webp"/><div><strong>Колючая погоня</strong>
        <p>Каждые 12 секунд на арену выходят два кактуса. Сбей их рывком или выстрелом. На близком расстоянии автоприцел поможет отбиться. Укол отнимает сердце.</p></div></div>
      <div><span className="icon star"><Star/></span><div><strong>Звезда шерифа</strong>
        <p>Подбери звезду в центре, чтобы зарядить револьвер и стрелять тремя пулями сразу в течение пяти секунд.</p></div></div>
    </div>
    <p>На одной клавиатуре Лис бегает на WASD, стреляет пробелом и делает рывок левым Shift. Енот использует стрелки, Enter и правый Shift.</p>
  </>;
}
