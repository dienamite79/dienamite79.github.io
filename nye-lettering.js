// Each percentage ends in the gap after one letter in the original crayon scan.
const presenter = {
  selector: '.presenter', tick: 48,
  stops: [7.22, 20.44, 29.48, 39.82, 46.02, 58.82, 64.71, 70, 74.44, 79.61, 86.92, 94.4, 100]
};
const lowerLines = [
  { selector: '.subtitle img:first-child', delay: 460, tick: 43,
    stops: [12.13, 14.17, 24.74, 31.81, 38.17, 46.11, 48.02, 58.4, 65.69, 73.9, 80.7, 90.54, 100] },
  { selector: '.subtitle img:last-child', delay: 25, tick: 43,
    stops: [7.11, 14.38, 25.48, 27.64, 37.32, 43.67, 49.34, 58.23, 61.58, 71.17, 72.41, 83.07, 90.76, 100] },
  { selector: '.date', delay: 120, tick: 44,
    stops: [5.56, 18.38, 25.85, 36.89, 44.02, 50.28, 63.82, 76.71, 88.39, 100] },
  { selector: '.venue', delay: 65, tick: 44,
    stops: [10.7, 22.38, 30.21, 38.67, 39.84, 48.73, 56.62, 60.36, 66.46, 75.66, 81.47, 88.32, 100] },
  { selector: '.more-link', delay: 100, tick: 44,
    stops: [12.72, 21.94, 28.56, 35.64, 41.52, 55.45, 64.14, 71.94, 81.28, 85.3, 89.14, 100] }
];

const bulbFlicker = [
  [0, 0, 0], [.11, .08, 0], [.14, .74, 4], [.25, .64, 3],
  [.29, .08, 0], [.46, .12, 0], [.50, .90, 6], [.61, .78, 4],
  [.66, .31, 1], [.77, .33, 1], [.90, 1, 5], [1, 1, 2]
].map(([offset, opacity, blur]) => ({
  offset, opacity, filter: 'drop-shadow(0 0 ' + blur + 'px rgb(255 222 81 / 32%))'
}));

async function playIntro() {
  const root = document.documentElement;
  if (!root.classList.contains('ink-pending')) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  let animation;

  function finish() {
    controller.abort();
    animation?.cancel();
    root.classList.remove('ink-pending');
  }

  function reveal(selector, frames, options) {
    if (signal.aborted) throw signal.reason;
    const part = document.querySelector(selector);
    animation = part.animate(frames, { fill: 'backwards', ...options });
    part.classList.add('intro-shown');
    return animation.finished;
  }

  function typeLine({ selector, stops, tick, delay = 0 }) {
    const frames = [0, ...stops].map(percent => ({
      clipPath: 'inset(0 ' + (100 - percent) + '% 0 0)',
      easing: 'steps(1, end)'
    }));
    return reveal(selector, frames, { delay, duration: tick * stops.length });
  }

  // Let keyboard users follow the link immediately. Switching away leaves
  // the finished flyer ready when the visitor returns.
  document.querySelector('.more-link').addEventListener('focus', finish, { signal });
  reducedMotion.addEventListener('change', finish, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); }, { signal });

  const loadTimeout = setTimeout(finish, 6500);
  try {
    await Promise.all(Array.from(document.querySelectorAll('.poster img'), image => image.decode()));
    clearTimeout(loadTimeout);
    if (signal.aborted || reducedMotion.matches) return;

    await typeLine(presenter);
    await reveal('.glow', bulbFlicker, { delay: 750, duration: 930 });
    await reveal('.to-bed', [{ opacity: 0 }, { opacity: 1 }], {
      delay: 50, duration: 560, easing: 'ease-out'
    });

    await new Promise(resolve => setTimeout(resolve, 270));
    if (signal.aborted) return;
    const walk = window.playNyeCharacter?.(signal);
    document.querySelector('.character-stage').classList.add('intro-shown');
    await walk;

    // The walk takes a different number of steps at each screen width.
    // The first lower line's pause starts when his elbow has landed.
    for (const line of lowerLines) await typeLine(line);
  } catch {
    // Canceled animations and missing artwork fall through to the static flyer.
  } finally {
    clearTimeout(loadTimeout);
    finish();
  }
}

if (document.hidden) {
  document.addEventListener('visibilitychange', playIntro, { once: true });
} else {
  playIntro();
}
