const storageKey = 'beckwith.aerialSettings.v1';
const defaults = {
  cameraMode: 'orbit', distance: 270, height: 100, fov: 110, angle: -4,
  deadzone: 0.05, sensitivity: 1.5, airRoll: 2, rollLeft: 4, rollRight: 5, pause: 9,
  volume: 30,
};
const padButtons = [
  'Cross / A', 'Circle / B', 'Square / X', 'Triangle / Y', 'L1 / LB', 'R1 / RB', 'L2 / LT',
  'R2 / RT', 'Create / View', 'Options / Menu', 'L3', 'R3', 'D-pad up', 'D-pad down',
  'D-pad left', 'D-pad right', 'PS / Guide', 'Touchpad',
];

export function setupAerialSettings(onChange) {
  const dialog = document.querySelector('#aerial-settings');
  const fields = [...dialog.querySelectorAll('[name]')];
  const settings = { ...defaults };
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  for (const field of fields) {
    const key = field.name;
    if (field.hasAttribute('data-pad-button')) {
      field.replaceChildren(...padButtons.map((name, index) => new Option(name, index)));
    }
    const value = saved?.[key];
    if (field.tagName === 'SELECT') {
      if (value != null && [...field.options].some(option => option.value === String(value))) {
        settings[key] = typeof defaults[key] === 'number' ? Number(value) : value;
      }
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      settings[key] = Math.min(Number(field.max), Math.max(Number(field.min), value));
    }
    field.addEventListener(field.type === 'number' ? 'change' : 'input', () => {
      if (field.type === 'number') {
        const value = field.valueAsNumber;
        if (Number.isFinite(value)) {
          settings[key] = Math.min(Number(field.max), Math.max(Number(field.min), value));
        }
        field.value = settings[key];
      } else {
        settings[key] = typeof defaults[key] === 'number' ? Number(field.value) : field.value;
      }
      save();
    });
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch {}
    onChange();
  }
  function sync() {
    for (const field of fields) field.value = settings[field.name];
  }
  document.querySelector('#aerial-settings-open').onclick = () => dialog.showModal();
  dialog.querySelector('[data-reset]').onclick = () => {
    Object.assign(settings, defaults);
    sync();
    save();
  };
  sync();
  return settings;
}
