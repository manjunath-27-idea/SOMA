/**
 * SOMA Web Audio Synthesizer Service
 * Procedurally generates heart sounds (S1 'lub', S2 'dub') and audio waves.
 */

let audioCtx = null;
let masterGain = null;

function initAudio() {
  if (audioCtx) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  
  audioCtx = new AudioContextClass();
  masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.5, audioCtx.currentTime);
  masterGain.connect(audioCtx.destination);
}

/**
 * Sets the master volume of SOMA audio synthesis
 * @param {number} volume - Normalized volume [0.0, 1.0]
 */
export function setAudioVolume(volume) {
  initAudio();
  if (masterGain && audioCtx) {
    masterGain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.05);
  }
}

/**
 * Synthesizes S1 ("lub") sound cue.
 * Lower frequency, longer duration.
 */
export function playS1() {
  initAudio();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const now = audioCtx.currentTime;
  
  // Create nodes
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  osc.type = 'triangle';
  
  // Frequency sweep: 85Hz down to 35Hz
  osc.frequency.setValueAtTime(85, now);
  osc.frequency.exponentialRampToValueAtTime(35, now + 0.15);

  // Volume envelope
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(1.0, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

  // Lowpass filter to muffle the sound (makes it sound internal)
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(150, now);

  // Connect
  osc.connect(gain);
  gain.connect(filter);
  filter.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.2);
}

/**
 * Synthesizes S2 ("dub") sound cue.
 * Slightly higher frequency, shorter duration.
 */
export function playS2() {
  initAudio();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const now = audioCtx.currentTime;
  
  // Create nodes
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();

  osc.type = 'triangle';
  
  // Frequency sweep: 110Hz down to 45Hz
  osc.frequency.setValueAtTime(110, now);
  osc.frequency.exponentialRampToValueAtTime(45, now + 0.08);

  // Volume envelope
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.9, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

  // Lowpass filter
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(180, now);

  // Connect
  osc.connect(gain);
  gain.connect(filter);
  filter.connect(masterGain);

  osc.start(now);
  osc.stop(now + 0.15);
}

/**
 * Synthesizes an error or click audio indicator
 */
export function playClickIndicator() {
  initAudio();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  
  osc.type = 'sine';
  osc.frequency.setValueAtTime(600, now);
  osc.frequency.exponentialRampToValueAtTime(300, now + 0.05);

  gain.gain.setValueAtTime(0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.07);
}
