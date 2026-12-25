// Small sounds made in the browser. Off until the visitor switches them on, then remembered until the tab closes.
const button = document.querySelector('#sound-button')!;
let on = false;
let context: AudioContext | undefined;

function blip(frequency: number, seconds: number, level: number) {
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
export function bell() {
  blip(880, 1.2, 0.07);
  blip(1320, 0.7, 0.025);
}

function set(value: boolean) {
  on = value;
  button.textContent = on ? 'Sound on' : 'Sound off';
}
function recall() {
  try {
    set(sessionStorage.sound === 'on');
  } catch {}
}
recall();
// The back button can restore a page from before the choice was made.
addEventListener('pageshow', (e) => e.persisted && recall());
button.addEventListener('click', () => {
  set(!on);
  try {
    sessionStorage.sound = on ? 'on' : 'off';
  } catch {}
});
// The player's Menu and centre buttons are links that look like buttons. The lift's floors ring the bell instead.
document.addEventListener('click', (e) => (e.target as Element).closest('button:not(.floor), .key') && blip(1700, 0.03, 0.08));
