// Small synthesised sounds, WebAudio only, no audio files: a kick thump, the referee's
// whistle and a crowd swell for a goal. Created lazily on the first user gesture, so the
// page stays silent until the player starts.
export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(frequency, seconds, type, volume, when = 0) {
    if (context === null || master === null) return;
    const start = context.currentTime + when;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  function noise(seconds, volume, when = 0) {
    if (context === null || master === null) return;
    const start = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    kick() {
      if (!ensure()) return;
      tone(150, 0.09, 'sine', 0.9);
      noise(0.05, 0.25);
    },
    pass() {
      if (!ensure()) return;
      tone(220, 0.06, 'sine', 0.5);
    },
    whistle(kind) {
      if (!ensure()) return;
      if (kind === 'goal' || kind === 'fulltime') {
        tone(2350, 0.22, 'square', 0.16);
        tone(2350, 0.22, 'square', 0.16, 0.3);
        tone(2350, 0.5, 'square', 0.16, 0.6);
      } else {
        tone(2350, 0.28, 'square', 0.16);
      }
    },
    cheer() {
      if (!ensure()) return;
      noise(1.4, 0.8);
      noise(1.1, 0.5, 0.15);
    },
    click() {
      if (!ensure()) return;
      tone(660, 0.05, 'triangle', 0.35);
    },
  };
}
