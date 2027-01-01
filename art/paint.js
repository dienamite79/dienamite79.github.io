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
  if (!busy) say(hint);
  refreshSubmit();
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
  refreshSubmit();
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
  const {color, path} = active;
  active = null;
  addStep({color, path});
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

// Only a public encryption key and the delivery topic belong in the website.
// The matching private key stays on the screen PC.
const delivery = {"topic":"slattart-23e085bce31f941849a4d842f28bd336","publicKey":"MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAmz3EHYqPVvsfuwn88W4jrJK+DYp+NTf2PUGfRXsiLnfhf6LezlnAjnAgRab9Y48QcqLke4BC3EKcfWPUib7LIJPtvjbuidIuLyHM/XXzTaLLg+MBz9dEw/Q0Nxa7v1A3L+nV5SZPAdTOLIcXBunHIkz3DGJJtMUFh88g/3naNaP53gkV23hD7ARCs7dYwo26lEwMFS3GIDyzs5R7MIEbKW/ZQY0lklbZB+oFWUPFg94FW7U+4PGn5urcVXvRLu+R8rppI0vpCf6rJ36Vk5TaGTiYkTMSwwoTAh7oSLL4GtcI0vehGE075YY8ht8mRrYmp0PvE+tRFdnmdlhUaUsojMM2+xxZs0kh7f2Vz40hKeRFA9qHJ/XcVSul1SrpaCh7+CJg6yH30fGNQi6MGiuiFtsvaqgPbWFTSxrN4ykwlYECjLypD7/W7NdrDFnT465MeAoDRVVs0of1ur31Erphynpaq3tvFU/zewU/4SIvo02kwE3qsoKM9CPh2aNZJkm5AgMBAAE="};
const submit = document.querySelector('#submit');
const statusLine = document.querySelector('#status');
const hint = statusLine.textContent;
let busy = false;
let previous = null;
let accepted = null;
let cooldown = 0;

function say(message, kind = '') {
  statusLine.textContent = message;
  statusLine.dataset.kind = kind;
}
function refreshSubmit() {
  submit.disabled = busy || !!active || !steps[position - 1] ||
    accepted === steps[position - 1] || Date.now() < cooldown;
}

// Send exactly one portrait RGB frame. No file metadata, markup or guest URLs.
function pixels() {
  const thumb = document.createElement('canvas');
  thumb.width = 48;
  thumb.height = 64;
  const g = thumb.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, 48, 64);
  const rgba = g.getImageData(0, 0, 48, 64).data;
  const bytes = new Uint8Array(48 * 64 * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    bytes[j++] = rgba[i];
    bytes[j++] = rgba[i+1];
    bytes[j++] = rgba[i+2];
  }
  return bytes.some(c => c !== 255) ? bytes : null;
}

async function envelope(picture, id) {
  const plain = new Uint8Array(9236);
  plain.set(id);
  new DataView(plain.buffer).setUint32(16, Math.floor(Date.now() / 1000));
  plain.set(picture, 20);
  const pub = await crypto.subtle.importKey('spki',
    Uint8Array.from(atob(delivery.publicKey), c => c.charCodeAt(0)),
    { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['wrapKey']);
  const key = await crypto.subtle.generateKey({name:'AES-GCM', length:256}, true, ['encrypt']);
  const wrapped = await crypto.subtle.wrapKey('raw', key, pub, 'RSA-OAEP');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, plain);
  return btoa(String.fromCharCode(...new Uint8Array(wrapped), ...iv, ...new Uint8Array(encrypted)));
}

// Only the local receiver can read the random code in a new submission.
function deliver(body, id) {
  return new Promise((resolve, reject) => {
    const code = Array.from(id, b => b.toString(16).padStart(2, '0')).join('');
    const socket = new WebSocket('wss://router.metapage.io/' + delivery.topic);
    let done = false;
    const timer = setTimeout(() => finish(null), 13500);
    const retry = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send(body);
    }, 4000);
    function finish(value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearInterval(retry);
      socket.close();
      if (value) resolve(value);
      else reject(new Error('No receipt'));
    }
    socket.onopen = () => socket.send(body);
    socket.onclose = socket.onerror = () => finish(null);
    socket.onmessage = event => {
      if (typeof event.data !== 'string' || !event.data.startsWith(code + ' ')) return;
      const reply = event.data.slice(33);
      if (/^(?:[1-9]|1[0-9]|20|received|full|offline)$/.test(reply)) finish(reply);
    };
  });
}

submit.addEventListener('click', async () => {
  if (submit.disabled || active) return;
  const picture = pixels();
  if (!picture) return say('Add some color first.', 'error');
  const step = steps[position - 1];
  if (previous?.step !== step) previous = { step, id: crypto.getRandomValues(new Uint8Array(16)) };
  busy = true;
  refreshSubmit();
  say('Sending to the screen…');
  try {
    const result = await deliver(await envelope(picture, previous.id), previous.id);
    if (result === 'offline') return say('Screen offline. Try again soon.', 'error');
    if (result === 'full') return say('Queue busy. Try again in a minute.', 'error');
    accepted = step;
    cooldown = Date.now() + 5000;
    setTimeout(refreshSubmit, 5100);
    if (result === 'received') say('Already submitted for 30s!', 'ok');
    else if (result === '1') say('Submitted! 30s on the screen.', 'ok');
    else say('Submitted! #' + result + ' in line · 30s on screen', 'ok');
  } catch {
    say('No receipt yet. Tap Submit to retry.', 'error');
  } finally {
    busy = false;
    refreshSubmit();
  }
});
refreshSubmit();
