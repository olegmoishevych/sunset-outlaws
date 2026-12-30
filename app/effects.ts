let output: AudioContext | undefined;
export function wakeSound() {
  if (!window.AudioContext) return;
  try {
    output ??= new AudioContext();
    if (output.state === 'suspended') void output.resume().catch(() => { output = undefined; });
  } catch {
    output = undefined;
  }
}

function click(freq: number, duration: number, delay = 0, power = .08) {
  const context = output;
  if (!context) return;
  const at = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(freq, at);
  oscillator.frequency.exponentialRampToValueAtTime(freq * .36, at + duration);
  gain.gain.setValueAtTime(power, at);
  gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + duration);
}

function bang(delay: number, heavy: boolean) {
  const context = output;
  if (!context) return;
  const time = context.currentTime + delay;
  const duration = heavy ? .76 : .34;
  const noise = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(heavy ? 1800 : 5600, time);
  filter.frequency.exponentialRampToValueAtTime(100, time + duration);
  gain.gain.setValueAtTime(.26, time);
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(time);
  click(heavy ? 99 : 180, duration, delay, .18);
}

export function selectSound() {
  click(420, .08);
  click(770, .05, .05);
}

export function effect(event: 'fire' | 'dash' | 'hit' | 'boost' | 'reload' | 'break') {
  if (event === 'fire') bang(0, false);
  if (event === 'dash') click(275, .2);
  if (event === 'hit') click(105, .23, 0, .24);
  if (event === 'break') bang(0, true);
  if (event === 'boost') click(1540, .48, 0, .14);
  if (event === 'reload') {
    click(830, .09);
    click(590, .12, .14);
  }
}
