// Sound, all synthesised with WebAudio: a puttering engine, a breezy
// pentatonic loop, and short cues for pickups, boosts, hits and the count-in.
// Nothing is loaded; the first click or key press starts the context.

export class KartAudio {
  constructor() {
    this.context = null;
    this.muted = false;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  ensureStarted() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);

    this.engineOsc = this.context.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.context.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  updateEngine(speedRatio, racing, dt) {
    if (!this.context) return;
    const now = this.context.currentTime;
    const pitch = 62 + Math.abs(speedRatio) * 168;
    this.engineOsc.frequency.setTargetAtTime(pitch, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(360 + Math.abs(speedRatio) * 900, now, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 : 0, now, 0.12);
    this.updateMusic(dt, racing);
  }

  updateMusic(dt, racing) {
    if (!racing || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.24;
    const scale = [262, 294, 330, 392, 440, 523, 587, 659];
    const pattern = [0, 2, 4, 7, 4, 5, 4, 2, 0, 2, 4, 5, 7, 5, 4, 2];
    const note = scale[pattern[this.noteIndex % pattern.length] % scale.length];
    this.noteIndex++;
    this.tone(note, 0.22, 'triangle', 0.05);
    if (this.noteIndex % 8 === 0) this.tone(note / 2, 0.5, 'sine', 0.07);
  }

  tone(frequency, seconds, type = 'sine', volume = 0.12, slideTo = null) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  noise(seconds, volume = 0.1, filterFrequency = 900) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const length = Math.floor(this.context.sampleRate * seconds);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(now);
  }

  cue(name) {
    if (!this.context) return;
    if (name === 'count') this.tone(440, 0.16, 'square', 0.08);
    else if (name === 'go') { this.tone(880, 0.42, 'square', 0.1); this.tone(1320, 0.42, 'triangle', 0.07); }
    else if (name === 'pickup') { this.tone(740, 0.1, 'triangle', 0.12); setTimeout(() => this.tone(1108, 0.14, 'triangle', 0.12), 70); }
    else if (name === 'itemReady') this.tone(988, 0.12, 'triangle', 0.1);
    else if (name === 'boost') this.noise(0.45, 0.12, 1400);
    else if (name === 'launch') this.tone(520, 0.3, 'sine', 0.12, 1180);
    else if (name === 'hit') { this.noise(0.3, 0.16, 500); this.tone(220, 0.3, 'sawtooth', 0.08, 90); }
    else if (name === 'blocked') this.tone(660, 0.18, 'sine', 0.12, 990);
    else if (name === 'lap') { this.tone(784, 0.14, 'triangle', 0.12); setTimeout(() => this.tone(1046, 0.2, 'triangle', 0.12), 110); }
    else if (name === 'finish') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.34, 'triangle', 0.13), i * 150));
    else if (name === 'click') this.tone(620, 0.06, 'triangle', 0.07);
  }
}
