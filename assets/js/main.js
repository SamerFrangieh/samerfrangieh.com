// Navigation is plain anchor links into a sideways scroller, so the page
// works without this file. It adds the current-section state, arrow keys,
// the project picker, the background animation and form feedback.

/* ---------- Panels ---------- */
const track = document.querySelector('main');
const panels = [...track.querySelectorAll('.panel')];
const navLinks = [...document.querySelectorAll('.bar li a')];
let current = -1;

function setCurrent() {
  const index = Math.round(track.scrollLeft / track.clientWidth);
  if (index === current) return;
  current = index;
  const { id } = panels[index];
  document.body.classList.toggle('at-home', id === 'home');
  navLinks.forEach((a) => {
    if (a.hash === `#${id}`) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
}
track.addEventListener('scroll', setCurrent, { passive: true });
// Keep the same panel in view when the window changes size.
new ResizeObserver(() => {
  track.scrollTo({ left: Math.max(current, 0) * track.clientWidth, behavior: 'instant' });
}).observe(track);
// Open straight on the linked section, before the observer's first run.
const start = panels.findIndex(({ id }) => location.hash === `#${id}`);
if (start > 0) track.scrollTo({ left: start * track.clientWidth, behavior: 'instant' });
setCurrent();

addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest('input, textarea')) return;
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  const next = event.key === 'Escape' ? panels[0] : step && panels[current + step];
  if (!next) return;
  event.preventDefault();
  location.hash = next.id;
});

/* ---------- Project picker ---------- */
const picks = [...document.querySelectorAll('.picker button')];
function pick(chosen) {
  picks.forEach((button) => {
    const on = button === chosen;
    button.setAttribute('aria-pressed', String(on));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !on;
  });
}
picks.forEach((button) => button.addEventListener('click', () => pick(button)));
document.querySelector('.projects').classList.add('is-interactive');
pick(picks[0]);

/* ---------- Background (lazy, optional) ---------- */
const backdrop = document.querySelector('.backdrop');
const canvas = backdrop.querySelector('canvas');
const toggle = document.querySelector('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let scene;
let loading = false;
let paused = false;

function sync() {
  const live = Boolean(scene) && !reduced.matches;
  backdrop.classList.toggle('is-live', live);
  toggle.hidden = !live;
  // On phones the background only moves on the home panel.
  const still = innerWidth < 720 && !document.body.classList.contains('at-home');
  if (live && !paused && !still && !document.hidden) scene.play();
  else scene?.pause();
}

async function loadScene() {
  if (scene || loading || reduced.matches || navigator.connection?.saveData) return;
  loading = true;
  try {
    const { createScene } = await import('./scene.js?v=3');
    scene = createScene(canvas, {
      compact: innerWidth < 720,
      progress: () => track.scrollLeft / track.clientWidth,
    });
    sync();
  } catch {
    // No WebGL or a failed download: the static drawing stays in place.
  }
}

toggle.addEventListener('click', () => {
  paused = !paused;
  toggle.textContent = paused ? 'Play motion' : 'Pause motion';
  sync();
});
reduced.addEventListener('change', () => { sync(); loadScene(); });
document.addEventListener('visibilitychange', sync);
track.addEventListener('scroll', sync, { passive: true });
canvas.addEventListener('webglcontextlost', () => { scene?.pause(); scene = null; sync(); });

const whenIdle = () => (window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200)))(loadScene, { timeout: 2000 });
if (document.readyState === 'complete') whenIdle();
else addEventListener('load', whenIdle);

/* ---------- Contact form ---------- */
const form = document.querySelector('.contact-form');
const status = form.querySelector('.form-status');
const submit = form.querySelector('button[type="submit"]');

function say(text, state) {
  status.textContent = text;
  status.dataset.state = state;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  if (data.get('access_key') === 'YOUR_WEB3FORMS_KEY') {
    say('This form isn’t connected yet. Please message me on LinkedIn instead.', 'error');
    return;
  }
  submit.disabled = true;
  say('Sending…', 'busy');
  try {
    const response = await fetch(form.action, {
      method: 'POST', body: data, headers: { Accept: 'application/json' },
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message);
    form.reset();
    say('Message sent. I’ll reply to the email you gave.', 'ok');
  } catch {
    say('That didn’t send. Your message is still here, so try again or reach me on LinkedIn.', 'error');
  } finally {
    submit.disabled = false;
  }
});
