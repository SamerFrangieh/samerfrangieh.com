// Background: a living network. Nodes drift and link up when they come close,
// signals hop between them, the cursor pulls nearby nodes in, and a click (or
// changing section) sends a wave through everything.
// Loaded on demand by main.js, never on first paint.
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute,
  LineBasicMaterial, LineSegments, Points, ShaderMaterial, AdditiveBlending,
  DynamicDrawUsage,
} from '../vendor/three.min.js?v=3';

const FOV = 40;
const CAMERA_Z = 24;
const DEPTH = [-10, 6];
const HALF_HEIGHT = 12;
const LINK = 5.2;
const PANEL_SHIFT = 7;
const WAVE_SPEED = 17;
const WAVE_LIFE = 2.4;
const PALETTE = [[0.22, 0.58, 1], [0.25, 0.8, 1], [0.5, 0.46, 1]];
const TAN = Math.tan((FOV * Math.PI) / 360);
const random = (min, max) => min + Math.random() * (max - min);

const glow = () => new ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
  uniforms: { scale: { value: 1 } },
  vertexShader: `
    attribute vec3 tint; attribute float size; varying vec3 vTint; uniform float scale;
    void main() {
      vTint = tint;
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = size * scale / -p.z;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    varying vec3 vTint;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float light = smoothstep(0.34, 0.2, d) + pow(max(0.0, 1.0 - d), 2.5) * 0.55;
      gl_FragColor = vec4(vTint * light, 1.0);
    }`,
});

function buffer(count, names) {
  const geometry = new BufferGeometry();
  Object.entries(names).forEach(([name, size]) => {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage));
  });
  return geometry;
}

export function createScene(canvas, { compact, progress }) {
  const renderer = new WebGLRenderer({ canvas, antialias: !compact });
  renderer.setClearColor('#070a0f');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 1.5 : 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 80);

  const count = compact ? 80 : 210;
  const maxLinks = count * 8;
  const trail = 5;
  let halfWidth = 26;

  const nodes = Array.from({ length: count }, () => ({
    x: random(-halfWidth, halfWidth), y: random(-HALF_HEIGHT, HALF_HEIGHT), z: random(...DEPTH),
    // Cruising speed, plus a push from waves that fades out.
    cx: random(-0.55, 0.55), cy: random(-0.4, 0.4), px: 0, py: 0,
    size: Math.random() < 0.12 ? random(0.55, 0.8) : random(0.2, 0.42),
    color: PALETTE[Math.random() < 0.55 ? 0 : Math.random() < 0.65 ? 1 : 2],
    heat: 0, near: [],
  }));
  const signals = Array.from({ length: compact ? 12 : 40 }, () => ({
    from: nodes[Math.floor(Math.random() * count)], to: null, t: 0, speed: random(0.9, 1.9),
  }));
  const waves = [];

  const lineGeometry = buffer(maxLinks * 2, { position: 3, color: 3 });
  const lines = new LineSegments(lineGeometry, new LineBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
  }));
  const pointCount = count + signals.length * trail;
  const pointGeometry = buffer(pointCount, { position: 3, tint: 3, size: 1 });
  const points = new Points(pointGeometry, glow());
  lines.frustumCulled = false;
  points.frustumCulled = false;
  scene.add(lines, points);
  const linePos = lineGeometry.attributes.position;
  const lineColor = lineGeometry.attributes.color;
  const { position: pointPos, tint, size: pointSize } = pointGeometry.attributes;

  // Pointer position in -1..1, and its spot in the network's middle plane.
  const pointer = { x: 0, y: 0, on: 0, target: 0 };
  let lookX = 0;
  let lookY = 0;
  let shift = progress() * PANEL_SHIFT;
  let bank = 0;
  let untilWave = 1.2;

  const toWorld = (nx, ny) => [
    camera.position.x + nx * TAN * CAMERA_Z * camera.aspect,
    camera.position.y + ny * TAN * CAMERA_Z,
  ];
  const wave = (x, y, power) => {
    waves.push({ x, y, power, age: 0 });
    if (waves.length > 5) waves.shift();
  };

  function moveNodes(dt, mx, my) {
    const calm = Math.exp(-dt * 1.6);
    const cool = Math.exp(-dt * 2.4);
    for (const n of nodes) {
      n.heat *= cool;
      for (const w of waves) {
        const dx = n.x - w.x;
        const dy = n.y - w.y;
        const d = Math.hypot(dx, dy) || 1;
        const gap = Math.abs(d - w.age * WAVE_SPEED);
        if (gap > 2) continue;
        const force = (1 - gap / 2) * w.power * (1 - w.age / WAVE_LIFE);
        n.heat = Math.min(1, Math.max(n.heat, force));
        n.px += (dx / d) * force * 42 * dt;
        n.py += (dy / d) * force * 42 * dt;
      }
      if (pointer.on > 0.01) {
        const dx = mx - n.x;
        const dy = my - n.y;
        const d = Math.hypot(dx, dy);
        if (d < 7) {
          const pull = (1 - d / 7) * pointer.on;
          n.heat = Math.max(n.heat, pull * 0.7);
          if (d > 1.8) { n.px += (dx / d) * pull * 5 * dt; n.py += (dy / d) * pull * 5 * dt; }
        }
      }
      n.px *= calm;
      n.py *= calm;
      n.x += (n.cx + n.px) * dt;
      n.y += (n.cy + n.py) * dt;
      // The field follows the camera, so it never runs out.
      const side = n.x - camera.position.x;
      if (side > halfWidth) n.x -= halfWidth * 2;
      else if (side < -halfWidth) n.x += halfWidth * 2;
      if (n.y > HALF_HEIGHT) n.cy = -Math.abs(n.cy);
      else if (n.y < -HALF_HEIGHT) n.cy = Math.abs(n.cy);
      n.near.length = 0;
    }
  }

  const depthLight = (z) => 0.35 + 0.65 * ((z - DEPTH[0]) / (DEPTH[1] - DEPTH[0]));

  function drawLinks(dt, mx, my) {
    let v = 0;
    const link = (ax, ay, az, ca, la, bx, by, bz, cb, lb) => {
      if (v + 2 > maxLinks * 2) return;
      linePos.setXYZ(v, ax, ay, az);
      lineColor.setXYZ(v++, ca[0] * la, ca[1] * la, ca[2] * la);
      linePos.setXYZ(v, bx, by, bz);
      lineColor.setXYZ(v++, cb[0] * lb, cb[1] * lb, cb[2] * lb);
    };
    if (pointer.on > 0.01) {
      for (const n of nodes) {
        const d = Math.hypot(n.x - mx, n.y - my, n.z * 0.5);
        if (d > 6) continue;
        const l = (1 - d / 6) * pointer.on * 0.9;
        link(mx, my, 0, PALETTE[1], l, n.x, n.y, n.z, n.color, l);
      }
    }
    for (let i = 0; i < count; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < count; j++) {
        const b = nodes[j];
        const dx = a.x - b.x;
        if (dx > LINK || dx < -LINK) continue;
        const d = Math.hypot(dx, a.y - b.y, a.z - b.z);
        if (d > LINK) continue;
        a.near.push(b);
        b.near.push(a);
        // Keep the field evenly spread instead of bunching up.
        if (d < 3 && dt) {
          const push = ((3 - d) / (d + 0.2)) * 0.9 * dt;
          a.px += dx * push; a.py += (a.y - b.y) * push;
          b.px -= dx * push; b.py -= (a.y - b.y) * push;
        }
        const fade = Math.min(1, (1 - d / LINK) * 1.8);
        const base = compact ? 0.4 : 0.34;
        link(
          a.x, a.y, a.z, a.color, fade * (base * depthLight(a.z) + a.heat * 0.9),
          b.x, b.y, b.z, b.color, fade * (base * depthLight(b.z) + b.heat * 0.9),
        );
      }
    }
    lineGeometry.setDrawRange(0, v);
    linePos.needsUpdate = true;
    lineColor.needsUpdate = true;
  }

  function drawPoints(dt) {
    let i = 0;
    const point = (x, y, z, r, g, b, s) => {
      pointPos.setXYZ(i, x, y, z);
      tint.setXYZ(i, r, g, b);
      pointSize.setX(i++, s);
    };
    for (const n of nodes) {
      const l = depthLight(n.z) * 0.8 + n.heat * 0.7;
      const white = n.heat * 0.5;
      point(n.x, n.y, n.z, n.color[0] * l + white, n.color[1] * l + white, n.color[2] * l + white, n.size * (1 + n.heat * 0.9));
    }
    for (const s of signals) {
      if (!s.to || Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) > LINK * 1.6) {
        s.to = s.from.near[Math.floor(Math.random() * s.from.near.length)] ?? null;
        if (!s.to) s.from = nodes[Math.floor(Math.random() * count)];
        s.t = 0;
      }
      const { from, to } = s;
      for (let k = 0; k < trail; k++) {
        const t = Math.max(0, s.t - k * 0.06);
        const l = to ? (1 - k / trail) * 0.95 : 0;
        const e = to ?? from;
        point(from.x + (e.x - from.x) * t, from.y + (e.y - from.y) * t, from.z + (e.z - from.z) * t, l * 0.6, l * 0.92, l, 0.42 - k * 0.05);
      }
      s.t += s.speed * dt;
      if (to && s.t >= 1) {
        to.heat = Math.max(to.heat, 0.45);
        s.from = to;
        s.to = null;
      }
    }
    pointPos.needsUpdate = true;
    tint.needsUpdate = true;
    pointSize.needsUpdate = true;
  }

  function draw(dt) {
    const ease = Math.min(1, dt * 5);
    const before = shift;
    shift += (progress() * PANEL_SHIFT - shift) * ease;
    const speed = dt ? (shift - before) / dt : 0;
    bank += (Math.max(-0.16, Math.min(0.16, speed * 0.012)) - bank) * ease;
    pointer.on += (pointer.target - pointer.on) * ease;
    lookX += (pointer.x * 1.6 * pointer.on - lookX) * Math.min(1, dt * 2.5);
    lookY += (pointer.y * 0.9 * pointer.on - lookY) * Math.min(1, dt * 2.5);
    camera.position.set(shift + lookX, lookY, CAMERA_Z);
    camera.rotation.set(0, -bank, -bank * 0.5);

    untilWave -= dt;
    if (untilWave < 0) {
      wave(...toWorld(random(-0.9, 0.9), random(-0.8, 0.8)), 0.45);
      untilWave = random(3.5, 6);
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      waves[i].age += dt;
      if (waves[i].age > WAVE_LIFE) waves.splice(i, 1);
    }
    const [mx, my] = toWorld(pointer.x, pointer.y);
    moveNodes(dt, mx, my);
    drawLinks(dt, mx, my);
    drawPoints(dt);
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    points.material.uniforms.scale.value = (h * renderer.getPixelRatio()) / (2 * TAN) * 1.25;
    const wanted = Math.max(12, TAN * (CAMERA_Z - DEPTH[0]) * camera.aspect + 4);
    nodes.forEach((n) => { n.x = camera.position.x + (n.x - camera.position.x) * (wanted / halfWidth); });
    halfWidth = wanted;
    draw(0);
  }
  camera.position.set(shift, 0, CAMERA_Z);
  nodes.forEach((n) => { n.x += shift; });
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  let raf = 0;
  let last = 0;
  const tick = (now) => {
    draw(Math.min((now - last) / 1000, 0.05));
    last = now;
    raf = requestAnimationFrame(tick);
  };
  const aim = (event) => {
    pointer.x = (event.clientX / innerWidth) * 2 - 1;
    pointer.y = 1 - (event.clientY / innerHeight) * 2;
  };
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    aim(event);
    pointer.target = 1;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.target = 0; });
  addEventListener('pointerdown', (event) => {
    if (!raf) return;
    aim(event);
    wave(...toWorld(pointer.x, pointer.y), 1);
  }, { passive: true });

  return {
    play() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    pause() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
