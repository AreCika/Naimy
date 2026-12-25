// Small sounds made in the browser. Off until the visitor switches them on.
let on = false;
let context: AudioContext | undefined;

export function blip(frequency: number, seconds: number, level: number) {
  if (!on) return;
  context ??= new AudioContext();
  context.resume();
  const tone = context.createOscillator();
  const volume = context.createGain();
  const now = context.currentTime;
  tone.frequency.value = frequency;
  volume.gain.setValueAtTime(level, now);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  tone.connect(volume).connect(context.destination);
  tone.start(now);
  tone.stop(now + seconds);
}

document.querySelector('#sound-button')!.addEventListener('click', (e) => {
  on = !on;
  (e.currentTarget as HTMLElement).textContent = on ? 'Sound on' : 'Sound off';
});
// The player's Menu and centre buttons are links that look like buttons.
document.addEventListener('click', (e) => (e.target as Element).closest('button, .key') && blip(1700, 0.03, 0.08));
