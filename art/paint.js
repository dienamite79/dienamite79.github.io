const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const palette = document.querySelector('.colors');
const pencil = document.querySelector('#pencil');
const eraser = document.querySelector('#eraser');
const undo = document.querySelector('#undo');
const redo = document.querySelector('#redo');
const clearButton = document.querySelector('#clear');
const fullscreen = document.querySelector('#fullscreen');

const colors = {
  Black: '#141320', White: '#ffffff', Red: '#ff424e', Orange: '#ff8b2c',
  Yellow: '#ffdf34', Green: '#36d375', Cyan: '#2ad4ed', Blue: '#3772ff',
  Purple: '#9957ee', Pink: '#ff6dbe',
};

let ink = colors.Black;
let erasing = false;

function selectTool(useEraser) {
  erasing = useEraser;
  canvas.classList.toggle('erasing', erasing);
  pencil.setAttribute('aria-pressed', !erasing);
  eraser.setAttribute('aria-pressed', erasing);
}

for (const [name, color] of Object.entries(colors)) {
  const swatch = document.createElement('button');
  swatch.title = name;
  swatch.setAttribute('aria-label', name);
  swatch.setAttribute('aria-pressed', ink === color);
  swatch.style.setProperty('--color', color);
  swatch.addEventListener('click', () => {
    palette.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', false);
    swatch.setAttribute('aria-pressed', true);
    ink = color;
    selectTool(false);
  });
  palette.append(swatch);
}

pencil.addEventListener('click', () => selectTool(false));
eraser.addEventListener('click', () => selectTool(true));

// Keep paths instead of a full-size bitmap per undo step. A null step clears the sheet.
const steps = [];
let position = 0;
let active = null;

ctx.lineWidth = 32;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';

function updateButtons() {
  undo.disabled = position === 0;
  redo.disabled = position === steps.length;
  clearButton.disabled = !steps[position - 1];
}

function addStep(step) {
  steps.length = position;
  steps.push(step);
  position++;
  updateButtons();
}

function redraw() {
  ctx.fillStyle = colors.White;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const first = steps.lastIndexOf(null, position - 1) + 1;
  for (let i = first; i < position; i++) {
    ctx.strokeStyle = steps[i].color;
    ctx.stroke(steps[i].path);
  }
}

function moveHistory(delta) {
  if (active || position + delta < 0 || position + delta > steps.length) return;
  position += delta;
  redraw();
  updateButtons();
}

undo.addEventListener('click', () => moveHistory(-1));
redo.addEventListener('click', () => moveHistory(1));
clearButton.addEventListener('click', () => {
  if (active) return;
  addStep(null);
  redraw();
});
document.addEventListener('keydown', event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  event.preventDefault();
  moveHistory(event.shiftKey || key === 'y' ? 1 : -1);
});

function point(event, rect) {
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  };
}

canvas.addEventListener('pointerdown', event => {
  if (active || !event.isPrimary || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  const { x, y } = point(event, canvas.getBoundingClientRect());
  const path = new Path2D();
  path.moveTo(x, y);
  path.lineTo(x, y); // A round cap makes a tap a dot.
  const color = erasing ? colors.White : ink;
  ctx.strokeStyle = color;
  ctx.stroke(path);
  active = { id: event.pointerId, color, path, x, y };
});

function draw(event) {
  if (event.pointerId !== active?.id) return;
  const rect = canvas.getBoundingClientRect();
  const samples = event.getCoalescedEvents?.();
  ctx.beginPath();
  ctx.moveTo(active.x, active.y);
  for (const sample of samples?.length ? samples : [event]) {
    const { x, y } = point(sample, rect);
    active.path.lineTo(x, y);
    ctx.lineTo(x, y);
    active.x = x;
    active.y = y;
  }
  ctx.stroke();
}

function finish(event) {
  if (event.pointerId !== active?.id) return;
  addStep({ color: active.color, path: active.path });
  active = null;
}

canvas.addEventListener('pointermove', draw);
canvas.addEventListener('pointerup', event => {
  draw(event);
  finish(event);
});
canvas.addEventListener('pointercancel', finish);
canvas.addEventListener('lostpointercapture', finish);

document.querySelector('#save').addEventListener('click', () => {
  canvas.toBlob(blob => {
    const link = document.createElement('a');
    link.download = 'slatt-paint.png';
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  });
});

if (document.fullscreenEnabled) {
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.setAttribute('aria-pressed', !!document.fullscreenElement);
    fullscreen.title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });
}

redraw();
