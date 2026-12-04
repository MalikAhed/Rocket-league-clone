import * as THREE from 'three';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { loadBinaryAsset } from './binary-assets.js';
import { deadzone } from './controller.js';
import { setupAerialSettings } from './aerial-settings.js';
import { createBackingTrack, createChart, grades, timingWindow } from './aerial-rhythm.js';

const tick = 1 / 120;
const keyboardOnly = new URLSearchParams(location.search).has('keyboardOnly');
const flightKeys = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']);
const center = new THREE.Vector3(0, 1.35, 0);
const axisUp = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

export async function createAerialTrainer(scene, camera, canvas, onEnd) {
  const gltfURL = new URL('./assets/aerial/fennec/scene.gltf', import.meta.url);
  const bufferURL = new URL('scene.bin', gltfURL).href;
  const [gltf, buffer] = await Promise.all([
    fetch(gltfURL).then(response => {
      if (!response.ok) throw new Error(`Playground Fennec: HTTP ${response.status}`);
      return response.text();
    }),
    loadBinaryAsset(bufferURL),
  ]);
  const bufferObjectURL = URL.createObjectURL(new Blob([buffer]));
  let model;
  try {
    const manager = new THREE.LoadingManager();
    manager.setURLModifier(url => url === bufferURL ? bufferObjectURL : url);
    ({ scene: model } = await new GLTFLoader(manager).parseAsync(gltf, new URL('.', gltfURL).href));
  } finally {
    URL.revokeObjectURL(bufferObjectURL);
  }
  const modelFrame = new THREE.Group();
  modelFrame.add(model);
  modelFrame.rotation.y = Math.PI / 2;
  const bounds = new THREE.Box3().setFromObject(modelFrame);
  const size = bounds.getSize(new THREE.Vector3());
  const modelScale = 1.1801 / Math.max(size.x, size.z);
  modelFrame.scale.setScalar(modelScale);
  modelFrame.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-modelScale);

  // The export was authored for an environment map. Beckwith uses direct
  // daylight for standard materials, so keep a diffuse contribution on metal.
  const materials = new Set();
  model.traverse(node => { if (node.isMesh) materials.add(node.material); });
  for (const material of materials) {
    material.metalness = Math.min(material.metalness, 0.22);
    material.roughness = Math.max(material.roughness, 0.52);
    if (material.name === 'Headlights' || material.name === 'Fennec_-_Body') {
      material.emissive.copy(material.color);
      material.emissiveIntensity = material.name === 'Headlights' ? 0.42 : 0.28;
    }
  }

  const root = new THREE.Group();
  root.name = 'Beckwith aerial trainer';
  root.visible = false;
  const car = new THREE.Group();
  car.add(modelFrame);
  car.position.copy(center);
  root.add(car);
  const target = new THREE.Group();
  const targetModel = modelFrame.clone();
  const targetMaterial = new THREE.MeshBasicMaterial({
    color: 0x72e8ff, transparent: true, opacity: 0.48, depthWrite: false,
  });
  targetModel.traverse(node => { if (node.isMesh) node.material = targetMaterial; });
  target.add(targetModel);
  root.add(target);
  scene.add(root);

  const hud = document.querySelector('#aerial-hud');
  const feedback = hud.querySelector('[data-aerial-feedback]');
  const counts = hud.querySelector('[data-aerial-counts]');
  const progress = hud.querySelector('progress');
  const keys = new Set();
  const omega = new THREE.Vector3();
  const oldOmega = new THREE.Vector3();
  const turn = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let swivelYaw = 0, swivelPitch = 0;
  let active = false, paused = false, dialogOpen = false;
  let chart = null, audio = null;
  let elapsed = 0, lastFrame = 0, accumulator = 0;
  let index = 0, score = 0, combo = 0, bestCombo = 0, hits = 0, bestError = Infinity;

  const settings = setupAerialSettings(() => {
    audio?.setVolume(settings.volume);
    if (active) updateCamera(0, 0, 0, true);
  });

  window.addEventListener('keydown', event => {
    if (!active || paused || dialogOpen || document.activeElement !== canvas) return;
    if (flightKeys.has(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    }
    if (event.code === 'KeyR' && !event.repeat) resetPose();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  function resetPose() {
    car.quaternion.identity();
    omega.set(0, 0, 0);
    swivelYaw = swivelPitch = 0;
    updateCamera(0, 0, 0, true);
  }

  function freeze() {
    keys.clear();
    audio?.pause();
    accumulator = 0;
  }

  function resume() {
    if (!active || paused || dialogOpen) return;
    lastFrame = performance.now();
    audio?.play(elapsed);
  }

  function updateCamera(dt, x, y, snap = false) {
    const distance = settings.distance / 100;
    const height = settings.height / 100;
    const angle = THREE.MathUtils.degToRad(settings.angle);
    if (settings.cameraMode === 'follow') {
      if (x || y) {
        swivelYaw = clamp(swivelYaw - x * 2.8 * dt, -Math.PI * 0.6, Math.PI * 0.6);
        swivelPitch = clamp(swivelPitch + y * 1.96 * dt, -Math.PI * 0.22, Math.PI * 0.22);
      } else {
        swivelYaw *= Math.exp(-dt * 4.2);
        swivelPitch *= Math.exp(-dt * 4.2);
      }
      up.copy(axisUp).applyQuaternion(car.quaternion);
      offset.set(0, 0, distance).applyQuaternion(car.quaternion).applyAxisAngle(up, swivelYaw);
      right.set(1, 0, 0).applyQuaternion(car.quaternion).applyAxisAngle(up, swivelYaw);
      offset.applyAxisAngle(right, angle + swivelPitch);
      aim.copy(center).addScaledVector(up, height);
      desired.copy(aim).add(offset);
    } else {
      up.copy(axisUp);
      desired.copy(center).add(offset.set(0, height, distance));
      aim.copy(center).add(offset.set(0, clamp(0.32 + Math.tan(angle) * distance * 0.35, -0.15, 0.6), -distance * 0.2));
    }
    // Follow can swing around an inverted car. Keep the lens above the pitch.
    desired.y = Math.max(0.25, desired.y);
    camera.position.lerp(desired, snap ? 1 : 1 - Math.exp(-dt * (settings.cameraMode === 'follow' ? 14.1 : 9.4)));
    camera.up.copy(up);
    camera.lookAt(aim);
    const horizontalFov = THREE.MathUtils.degToRad(settings.fov);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontalFov / 2) / Math.max(camera.aspect, 0.01)));
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  const stick = value => deadzone(value, settings.deadzone);

  function stepOrientation(pitch, yaw, roll) {
    oldOmega.copy(omega);
    // Local pitch/yaw/roll acceleration and drag fitted to Rocket League
    // aerial motion. Integrate the mean angular velocity at 120 Hz.
    omega.x += (pitch * 12.45 - omega.x * 2.87 * (1 - Math.abs(pitch))) * tick;
    omega.y += (yaw * 9.09 - omega.y * 1.91 * (1 - Math.abs(yaw))) * tick;
    omega.z += (roll * 38.33 - omega.z * 4.78) * tick;
    omega.clampLength(0, 5.54);
    turn.copy(oldOmega).add(omega).multiplyScalar(0.5);
    const rate = turn.length();
    if (rate > 1e-8) {
      rotation.setFromAxisAngle(turn.divideScalar(rate), rate * tick);
      car.quaternion.multiply(rotation).normalize();
    }
  }

  function updateChart(previousTime) {
    const note = chart.notes[index];
    if (!note) return;
    const remaining = note.time - elapsed;
    target.visible = remaining <= chart.lead && remaining >= -timingWindow;
    if (target.visible) {
      target.position.copy(center);
      target.position.z -= Math.max(0, remaining) / chart.lead * 9;
      target.quaternion.copy(note.orientation);
    }
    progress.value = clamp(1 - remaining / chart.lead, 0, 1);
    if (remaining <= timingWindow && previousTime <= note.time + timingWindow) {
      bestError = Math.min(bestError, THREE.MathUtils.radToDeg(car.quaternion.angleTo(note.orientation)));
    }
    if (remaining >= -timingWindow) return;
    const grade = grades.find(grade => bestError <= grade.angle);
    score += grade.points;
    combo = grade.points ? combo + 1 : 0;
    bestCombo = Math.max(combo, bestCombo);
    hits += Number(grade.points > 0);
    feedback.textContent = grade.label;
    feedback.dataset.grade = grade.label.toLowerCase();
    index++;
    counts.textContent = `${score} pts · ${combo} combo · ${index}/${chart.notes.length}`;
    bestError = Infinity;
    if (index === chart.notes.length) {
      paused = true;
      freeze();
      onEnd({ score, hits, total: index, bestCombo });
    }
  }

  return {
    get pauseButton() { return settings.pause; },
    start(mode, difficulty) {
      audio?.dispose();
      chart = mode === 'aerial-rhythm' ? createChart(difficulty) : null;
      audio = chart ? createBackingTrack(chart.beat) : null;
      audio?.setVolume(settings.volume);
      elapsed = accumulator = index = score = combo = bestCombo = hits = 0;
      bestError = Infinity;
      target.visible = false;
      active = root.visible = true;
      paused = false;
      dialogOpen = false;
      progress.hidden = !chart;
      progress.value = 0;
      counts.textContent = chart ? `0 pts · 0 combo · 0/${chart.notes.length}` : '';
      feedback.dataset.grade = '';
      feedback.textContent = chart ? 'Match the target as it reaches your car' : 'Aerial Practice';
      resetPose();
      resume();
    },
    leave() {
      active = root.visible = false;
      freeze();
      audio?.dispose();
      audio = null;
    },
    setPaused(value) {
      paused = value;
      if (value) freeze();
      else resume();
    },
    resetPose,
    update() {
      if (!active || paused) return;
      const blocked = Boolean(document.querySelector('dialog[open]'));
      if (blocked !== dialogOpen) {
        dialogOpen = blocked;
        if (blocked) freeze();
        else {
          canvas.focus();
          resume();
        }
      }
      if (dialogOpen) return;
      const now = performance.now();
      const delta = (now - lastFrame) / 1000;
      lastFrame = now;
      const dt = Math.min(delta, 0.1);
      const previousTime = elapsed;
      elapsed += delta;
      const pad = keyboardOnly ? null : Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected);
      const keyboard = keys.size > 0;
      const x = keyboard ? Number(keys.has('KeyD')) - Number(keys.has('KeyA')) : stick(pad?.axes[0]);
      const y = keyboard ? Number(keys.has('KeyS')) - Number(keys.has('KeyW')) : stick(pad?.axes[1]);
      const airRoll = keys.has('ShiftLeft') || keys.has('ShiftRight') || pad?.buttons[settings.airRoll]?.pressed;
      const rollLeft = keys.has('KeyQ') || pad?.buttons[settings.rollLeft]?.pressed;
      const rollRight = keys.has('KeyE') || pad?.buttons[settings.rollRight]?.pressed;
      const pitch = clamp(y * settings.sensitivity, -1, 1);
      const turnInput = clamp(-x * settings.sensitivity, -1, 1);
      const yaw = airRoll && !rollLeft && !rollRight ? 0 : turnInput;
      const roll = rollLeft ? 1 : rollRight ? -1 : airRoll ? turnInput : 0;
      accumulator += dt;
      while (accumulator >= tick) {
        stepOrientation(pitch, yaw, roll);
        accumulator -= tick;
      }
      updateCamera(dt, stick(pad?.axes[2]), stick(pad?.axes[3]));
      if (chart) updateChart(previousTime);
    },
  };
}
