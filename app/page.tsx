'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BookOpen, Bot, Check, Copy, DoorOpen, Expand, Keyboard, LogOut,
  Minimize, RefreshCw, Signal, Swords, UsersRound, Volume2, VolumeX, X
} from 'lucide-react';
import { useDuel } from './useDuel';
import { names } from './duel';
import { Arena, Rules, Scenery } from './arena';
import { selectSound, wakeSound } from './effects';

type Panel = 'rules' | 'leave' | 'copy';

export default function Home() {
  const game = useDuel();
  const { mode, view, busy, invite, message } = game;
  const [muted, setMuted] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState('');
  const modal = useRef<HTMLDialogElement>(null);
  const active = view?.paired;
  const finished = !!active && view.battle.winner !== null;
  const winner = view?.battle.winner;
  const waiting = mode === 'online' && !active;

  useEffect(() => {
    setCanExpand(document.fullscreenEnabled);
    const changed = () => setExpanded(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  useEffect(() => {
    if (panel) modal.current?.showModal();
    else modal.current?.close();
  }, [panel]);
  useEffect(() => {
    if (active && panel === 'copy') setPanel(null);
  }, [active, panel]);
  async function share() {
    const link = new URL(location.pathname, location.origin);
    link.searchParams.set('duel', invite);
    setUrl(link.href);
    try {
      await navigator.clipboard.writeText(link.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      setPanel('copy');
    }
  }
  async function expand() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setCanExpand(false);
    }
  }
  function tap() {
    if (muted) return;
    wakeSound();
    selectSound();
  }
  function menu() {
    setPanel(null);
    setCopied(false);
    game.leave();
  }

  return <main className={'world' + (active ? ' fighting' : '')} onClickCapture={event => {
    if (event.target instanceof Element && event.target.closest('button')) tap();
  }}>
    {active ? <Arena key={view.battle.match} view={view} mode={mode} inputs={game.inputs} flush={game.flush} network={game.network}
      blocked={!!panel} muted={muted} finish={game.finish}/> : <Scenery/>}
    <link rel="preload" href="/arena.webp" as="image"/>
    <link rel="preload" href="/runners.webp" as="image"/>
    <link rel="preload" href="/props.webp" as="image"/>
    <link rel="preload" href="/cactus.webp" as="image"/>
    <header>
      <nav>
        {mode !== 'menu' && <button className="tool" aria-label="В меню" title="В меню"
          onClick={() => active && !finished ? setPanel('leave') : menu()}><LogOut/></button>}
        <button className="tool help" aria-label="Правила" onClick={() => setPanel('rules')}>
          <BookOpen/><span>Правила</span>
        </button>
        {active && mode === 'online' && !finished && <span className="connection"
          title={game.direct ? 'Прямое соединение с соперником' : 'Управление передаётся через сервер'}>
          <Signal/>{game.direct ? 'P2P' : 'Сервер'}
        </span>}
      </nav>
      <nav>
        <button className="tool" aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          onClick={() => { if (muted) { wakeSound(); selectSound(); } setMuted(!muted); }}>
          {muted ? <VolumeX/> : <Volume2/>}
        </button>
        {canExpand && <button className="tool full" aria-label="Полный экран" onClick={expand}>
          {expanded ? <Minimize/> : <Expand/>}
        </button>}
      </nav>
    </header>
    {!active && <h1><img src="/logo.webp" alt="Дуэль на закате" fetchPriority="high"/></h1>}
    {mode === 'menu' && <section className="intro">
      {invite && <p className="privacy">При прямом соединении соперник может видеть твой IP-адрес.</p>}
      <button className="cta" onClick={game.enter}>
        {invite ? <Swords/> : <UsersRound/>}{invite ? 'Войти в дуэль' : 'Играть вдвоём'}
      </button>
      <div className="modes">
        <button className="cta secondary" onClick={() => game.start('bot')}><Bot/>Игра с ботом</button>
        <button className="cta secondary keyboard" onClick={() => game.start('local')}><Keyboard/>Одна клавиатура</button>
      </div>
    </section>}
    {waiting && <section className="intro waiting">
      <h2 className="caption"><span className="pulse"/>{view ? 'Ждём соперника' : 'Открываем комнату…'}</h2>
      <button className="cta" disabled={!view} onClick={share}>
        {copied ? <Check/> : <Copy/>}{copied ? 'Скопировано' : 'Копировать ссылку'}
      </button>
      <p>Отправь ссылку другу. При прямом соединении ему может быть виден твой IP-адрес.</p>
    </section>}
    {finished && view && <section className="intro end">
      <div className="outcome" role="status">
        <strong>{winner === 'draw' ? 'Ничья!' : mode === 'local' && winner != null ? names[winner] + ' победил!' : winner === view.seat ? 'Победа!' : 'Поражение'}</strong>
        <span>Лис {view.battle.score[0]} : {view.battle.score[1]} Енот · Счёт дуэлей</span>
      </div>
      <button className="cta" onClick={game.again} disabled={view.rematch[view.seat] || busy}>
        <RefreshCw/>{view.rematch[view.seat] ? 'Ждём соперника' :
          view.rematch[1 - view.seat] ? 'Принять реванш' : 'Реванш'}
      </button>
      <button className="cta secondary" onClick={menu}><DoorOpen/>В меню</button>
    </section>}
    {message && (!active || finished) && <div className="notice" role="alert">{message}</div>}
    <dialog ref={modal} onCancel={() => setPanel(null)} onClick={event => {
      if (event.target === modal.current) setPanel(null);
    }}>
      <div className="sheet">
        <button className="close" onClick={() => setPanel(null)} aria-label="Закрыть"><X/></button>
        {panel === 'rules' && <Rules/>}
        {panel === 'copy' && <>
          <h2>Ссылка на дуэль</h2>
          <p>Скопируй ссылку и отправь другу.</p>
          <input readOnly value={url} onFocus={e => e.target.select()} onClick={e => e.currentTarget.select()}/>
        </>}
        {panel === 'leave' && <>
          <h2>Выйти в меню?</h2>
          <p>{mode !== 'online' ? 'Дуэль завершится.' : 'Вернуться в эту дуэль можно по её ссылке из того же браузера.'}</p>
          <button className="cta" onClick={menu}>Выйти в меню</button>
        </>}
        {panel !== 'leave' && <button className="cta" onClick={() => setPanel(null)}>Понятно</button>}
      </div>
    </dialog>
  </main>;
}
