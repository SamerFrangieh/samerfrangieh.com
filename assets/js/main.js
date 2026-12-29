// Everything on the page works without this file. It adds the current-section
// marker, the hero animation and inline contact form feedback.

/* ---------- Current section in the nav ---------- */
const nav = document.querySelector('.nav-links');
const links = [...nav.querySelectorAll('a')];
const sections = links.map((a) => document.querySelector(a.hash));

function markCurrent() {
  const line = window.innerHeight * 0.35;
  const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let index = -1;
  sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) index = i; });
  if (atEnd) index = sections.length - 1;
  links.forEach((a, i) => {
    if (i !== index) return a.removeAttribute('aria-current');
    if (a.hasAttribute('aria-current')) return;
    a.setAttribute('aria-current', 'true');
    // Keep the active link visible when the bar scrolls sideways on phones.
    nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2 });
  });
}
let queued = false;
const queueMark = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; markCurrent(); });
};
addEventListener('scroll', queueMark, { passive: true });
addEventListener('resize', queueMark);
markCurrent();

/* ---------- Hero scene (lazy, optional) ---------- */
const traffic = document.querySelector('.traffic');
const canvas = traffic.querySelector('canvas');
const toggle = traffic.querySelector('button');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let scene;
let loading = false;
let visible = false;
let paused = false;

function sync() {
  const live = Boolean(scene) && !reduced.matches;
  traffic.classList.toggle('is-live', live);
  toggle.hidden = !live;
  if (live && visible && !paused && !document.hidden) scene.play();
  else scene?.pause();
}

async function loadScene() {
  if (scene || loading || reduced.matches || !visible || navigator.connection?.saveData) return;
  loading = true;
  try {
    const { createScene } = await import('./scene.js');
    scene = createScene(canvas, { compact: innerWidth < 720 });
    sync();
  } catch {
    // No WebGL or a failed download: the static drawing stays in place.
  }
}

toggle.addEventListener('click', () => {
  paused = !paused;
  toggle.textContent = paused ? 'Play' : 'Pause';
  sync();
});
reduced.addEventListener('change', () => { sync(); loadScene(); });
document.addEventListener('visibilitychange', sync);
canvas.addEventListener('webglcontextlost', () => { scene?.pause(); scene = null; sync(); });

function startScene() {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    if (visible) idle(loadScene, { timeout: 2000 });
  }).observe(traffic);
}
if (document.readyState === 'complete') startScene();
else addEventListener('load', startScene);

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
