// Three short loops, played by the browser itself, so there are no song files.
export const songs = [
  { name: 'Slow loop', bpm: 74, art: 'linear-gradient(140deg, #c98f9f, #5d6f93)', chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 59, 64], [55, 59, 62, 65]] },
  { name: 'Night loop', bpm: 84, art: 'linear-gradient(140deg, #2c3150, #8b87b5)', chords: [[50, 57, 60, 65], [55, 58, 62, 65], [48, 55, 58, 63], [53, 57, 60, 64]] },
  { name: 'Bright loop', bpm: 96, art: 'linear-gradient(140deg, #efc46b, #d9705a)', chords: [[53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 59, 62], [57, 60, 64, 67]] },
];
const beats = 16 * 4;

interface State {
  song: number;
  now: number;
  length: number;
  playing: boolean;
}

export function player(changed: (state: State) => void) {
  // Made on the first press, so nothing can sound before it.
  let context: AudioContext | undefined;
  let out: GainNode;
  let song = 0;
  let beat = 0;
  let next = 0;
  let timer = 0;

  function note(midi: number, at: number, long: number, level: number, type: OscillatorType = 'triangle') {
    const tone = context!.createOscillator();
    const volume = context!.createGain();
    tone.type = type;
    tone.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(level, at + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + long);
    tone.connect(volume).connect(out);
    tone.start(at);
    tone.stop(at + long + 0.05);
  }
  function hat(at: number) {
    const noise = context!.createBuffer(1, 1200, context!.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
    const source = context!.createBufferSource();
    const volume = context!.createGain();
    volume.gain.value = 0.05;
    source.buffer = noise;
    source.connect(volume).connect(out);
    source.start(at);
  }
  // Writes the notes a little ahead of time, so a busy page does not break the beat.
  function schedule() {
    const { bpm, chords } = songs[song];
    const long = 60 / bpm;
    while (next < context!.currentTime + 0.3) {
      const chord = chords[Math.floor(beat / 4) % 4];
      const inBar = beat % 4;
      if (!inBar) {
        chord.forEach((midi, i) => note(midi, next + i * 0.02, long * 3.8, 0.07));
        note(chord[0] - 12, next, long * 1.8, 0.16, 'sine');
      }
      if (inBar === 2) note(chord[0] - 12, next, long * 1.4, 0.12, 'sine');
      note(chord[(beat * 3) % 4] + 12, next + long / 2, long * 0.9, 0.045, 'sine');
      if (inBar % 2) hat(next);
      next += long;
      beat++;
      if (beat >= beats) return skip(1);
    }
    draw();
  }
  function draw() {
    const { bpm } = songs[song];
    changed({ song, now: (beat * 60) / bpm, length: (beats * 60) / bpm, playing: !!timer });
  }
  function start() {
    if (!context) {
      context = new AudioContext();
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1900;
      out = context.createGain();
      out.connect(filter).connect(context.destination);
    }
    context.resume();
    out.gain.cancelScheduledValues(0);
    out.gain.setTargetAtTime(0.8, context.currentTime, 0.05);
    next = context.currentTime + 0.06;
    timer = window.setInterval(schedule, 100);
    draw();
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
    out.gain.setTargetAtTime(0, context!.currentTime, 0.06);
    draw();
  }
  function skip(by: number) {
    song = (song + by + songs.length) % songs.length;
    beat = 0;
    if (context) next = context.currentTime + 0.1;
    draw();
  }
  draw();
  return { skip, stop, toggle: () => (timer ? stop() : start()) };
}
