import * as THREE from 'three';

const presets = {
  easy: { bpm: 104, beats: 4, count: 12, axes: 1, angle: 35, lead: 3.2 },
  medium: { bpm: 116, beats: 4, count: 16, axes: 2, angle: 85, lead: 2.7 },
  hard: { bpm: 128, beats: 3, count: 24, axes: 3, angle: 125, lead: 2.3 },
  expert: { bpm: 140, beats: 2, count: 32, axes: 3, angle: 170, lead: 1.8 },
};

export const timingWindow = 0.16;
export const grades = [
  { label: 'Perfect', angle: 9, points: 100 },
  { label: 'Great', angle: 20, points: 75 },
  { label: 'Good', angle: 35, points: 40 },
  { label: 'Miss', angle: Infinity, points: 0 },
];

export function createChart(difficulty) {
  const preset = presets[difficulty] ?? presets.medium;
  const beat = 60 / preset.bpm;
  const rotation = new THREE.Euler();
  const firstBeat = Math.ceil(preset.lead / (beat * 4)) * 4;
  const notes = Array.from({ length: preset.count }, (_, index) => {
    const angles = [0, 0, 0];
    for (let axis = 0; axis < preset.axes; axis++) {
      const degrees = preset.angle * (0.44 + ((index * 7 + axis * 3) % 11) * 0.056);
      angles[(index + axis) % 3] = THREE.MathUtils.degToRad(degrees * ((index + axis * 2) % 5 < 3 ? 1 : -1));
    }
    return {
      time: (firstBeat + index * preset.beats) * beat,
      orientation: new THREE.Quaternion().setFromEuler(rotation.set(...angles)),
    };
  });
  return { notes, beat, lead: preset.lead };
}

// Four beats of synthesized percussion and bass. The same beat duration drives
// the note chart, and a paused round restarts the loop at its current offset.
export function createBackingTrack(beat) {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return null;
  const context = new Audio();
  const duration = 4 * beat;
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  const tau = Math.PI * 2;
  let noise = 1234567;
  for (let i = 0; i < data.length; i++) {
    const time = i / context.sampleRate;
    const beatIndex = Math.min(3, Math.floor(time / beat));
    const t = time % beat;
    const hatTime = t % (beat / 2);
    noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
    const hiss = noise / 0x80000000 - 1;
    const kick = Math.sin(tau * (52 * t + 2.4 * (1 - Math.exp(-40 * t)))) * Math.exp(-22 * t);
    const snare = beatIndex % 2 ? hiss * Math.exp(-31 * t) * 0.16 : 0;
    const attack = Math.min(1, t * 125);
    const bass = Math.sin(tau * [55, 55, 65.41, 49][beatIndex] * t) * Math.exp(-9 * t) * attack;
    data[i] = kick * 0.55 + snare + hiss * Math.exp(-80 * hatTime) * 0.09 + bass * 0.18;
  }
  const gain = context.createGain();
  gain.connect(context.destination);
  let source = null;
  function pause() {
    if (!source) return;
    source.stop();
    source.disconnect();
    source = null;
  }
  return {
    play(offset) {
      pause();
      context.resume().catch(() => {});
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start(0, offset % buffer.duration);
    },
    setVolume(volume) { gain.gain.value = volume / 100; },
    pause,
    dispose() { pause(); context.close().catch(() => {}); },
  };
}
