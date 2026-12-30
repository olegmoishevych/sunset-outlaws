import { height, width } from './duel';
import type { Battle, Input, Pair, Point } from './duel';

export function bindControls(root: HTMLElement, canvas: HTMLCanvasElement, inputs: Pair<Input>,
  side: 0 | 1, local: boolean) {
  const mine = inputs[side];
  const held = new Set<string>();
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let pointer: Point | null = null;
  let mouseDown = false;
  let touchFire = false;
  let touchAim: number | null = null;
  let stick = { x: 0, y: 0 };
  const used = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'KeyE'];
  function key(e: KeyboardEvent) {
    if (e.type === 'keyup') {
      held.delete(e.code);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || !used.includes(e.code) || document.querySelector('dialog[open]')) return;
    if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible') &&
        (e.code === 'Space' || e.code === 'Enter')) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    const player = local && ['ShiftRight', 'Enter', 'NumpadEnter'].includes(e.code) ? inputs[1] : mine;
    if (e.code.startsWith('Shift') || e.code === 'KeyE') player.dash++;
    if (e.code.includes('Enter') || e.code === 'Space') player.press++;
  }
  window.addEventListener('keydown', key, options);
  window.addEventListener('keyup', key, options);

  function point(e: PointerEvent) {
    if (local || e.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    pointer = { x: (e.clientX - rect.left) * width / rect.width,
      y: (e.clientY - rect.top) * height / rect.height };
  }
  canvas.addEventListener('pointermove', point, options);
  canvas.addEventListener('pointerdown', e => {
    if (local || e.pointerType === 'touch') return;
    point(e);
    canvas.setPointerCapture(e.pointerId);
    if (e.button === 0) {
      mouseDown = true;
      mine.press++;
    } else if (e.button === 2) mine.dash++;
  }, options);
  canvas.addEventListener('contextmenu', e => e.preventDefault(), options);
  canvas.addEventListener('lostpointercapture', () => { mouseDown = false; }, options);
  canvas.addEventListener('pointerleave', () => { if (!mouseDown) pointer = null; }, options);

  for (const pad of root.querySelectorAll<HTMLElement>('[data-stick]')) {
    const shooting = pad.dataset.stick === 'aim';
    let contact: number | null = null;
    function drag(e: PointerEvent) {
      if (contact !== e.pointerId) return;
      const rect = pad.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      const len = Math.hypot(x, y);
      const limit = rect.width * .3;
      const scale = Math.max(len, limit);
      pad.style.setProperty('--x', x / scale * limit + 'px');
      pad.style.setProperty('--y', y / scale * limit + 'px');
      if (shooting) {
        touchAim = len > 15 ? Math.atan2(y, x) : null;
      } else {
        stick = len > 6 ? { x: x / scale, y: y / scale } : { x: 0, y: 0 };
      }
    }
    pad.addEventListener('pointerdown', e => {
      if (contact !== null) return;
      contact = e.pointerId;
      pad.setPointerCapture(contact);
      if (shooting) {
        pointer = null;
        touchFire = true;
        mine.press++;
      }
      drag(e);
    }, options);
    pad.addEventListener('pointermove', drag, options);
    pad.addEventListener('lostpointercapture', e => {
      if (contact !== e.pointerId) return;
      contact = null;
      pad.style.removeProperty('--x');
      pad.style.removeProperty('--y');
      if (shooting) {
        touchFire = false;
        touchAim = null;
      } else stick = { x: 0, y: 0 };
    }, options);
  }
  root.querySelector('[data-dash]')?.addEventListener('pointerdown', () => { mine.dash++; }, options);

  function reset() {
    held.clear();
    pointer = null;
    mouseDown = touchFire = false;
    stick = { x: 0, y: 0 };
    for (const input of inputs) {
      input.x = input.y = 0;
      input.fire = false;
      input.aim = null;
    }
  }
  window.addEventListener('blur', reset, options);
  document.addEventListener('visibilitychange', reset, options);
  const down = (key: string) => Number(held.has(key));
  return {
    reset,
    sample(battle: Battle) {
      const horizontal = down('ArrowRight') - down('ArrowLeft');
      const vertical = down('ArrowDown') - down('ArrowUp');
      mine.x = down('KeyD') - down('KeyA') || (local ? 0 : horizontal) || stick.x;
      mine.y = down('KeyS') - down('KeyW') || (local ? 0 : vertical) || stick.y;
      const enter = held.has('Enter') || held.has('NumpadEnter');
      const auto = held.has('Space') || (!local && enter);
      mine.fire = mouseDown || touchFire || auto;
      const p = battle.cowboys[side];
      mine.aim = touchFire ? touchAim : pointer && !auto ? Math.atan2(pointer.y - p.y, pointer.x - p.x) : null;
      if (local) {
        inputs[1].x = horizontal;
        inputs[1].y = vertical;
        inputs[1].fire = enter;
      }
    },
    remove: () => controller.abort()
  };
}
