// Hero scene: packets travel along lanes and through an inspection plane.
// Most are forwarded; a few are flagged and drop out of the stream.
// Loaded on demand by main.js, never on first paint.
import {
  WebGLRenderer, Scene, PerspectiveCamera, InstancedMesh, BoxGeometry,
  PlaneGeometry, EdgesGeometry, BufferGeometry, Float32BufferAttribute,
  MeshBasicMaterial, LineBasicMaterial, LineSegments, Mesh, Color, Object3D,
  DoubleSide,
} from '../vendor/three.min.js';

const START = -24;
const END = 17;
const UNSEEN = new Color('#6f8592');
const PASSED = new Color('#dfe6ea');
const FLAGGED = new Color('#f2b84b');

export function createScene(canvas, { compact }) {
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: !compact, powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, compact ? 1.5 : 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);

  const rows = 3;
  const depth = compact ? 2 : 4;
  const lanes = [];
  for (let r = 0; r < rows; r++) {
    for (let d = 0; d < depth; d++) {
      lanes.push({ y: (r - 1) * 1.15, z: (d - (depth - 1) / 2) * 1.3 });
    }
  }

  const points = lanes.flatMap(({ y, z }) => [START, y, z, END, y, z]);
  const wires = new BufferGeometry();
  wires.setAttribute('position', new Float32BufferAttribute(points, 3));
  scene.add(new LineSegments(wires, new LineBasicMaterial({ color: '#2b3942' })));

  const gate = new PlaneGeometry(depth * 1.3 + 0.8, 4.2);
  const glass = new Mesh(gate, new MeshBasicMaterial({
    color: '#f2b84b', transparent: true, opacity: 0.09, side: DoubleSide, depthWrite: false,
  }));
  glass.rotation.y = Math.PI / 2;
  const frame = new LineSegments(new EdgesGeometry(gate), new LineBasicMaterial({ color: '#f2b84b' }));
  frame.rotation.y = Math.PI / 2;
  scene.add(glass, frame);

  const count = compact ? 30 : 84;
  // Bake simple shading into the box so it reads as solid without lights.
  // Face order: right, left, top, bottom, front, back.
  const box = new BoxGeometry(0.62, 0.28, 0.28);
  const shade = [0.5, 0.5, 1, 0.4, 0.72, 0.5].flatMap((v) => Array(12).fill(v));
  box.setAttribute('color', new Float32BufferAttribute(shade, 3));
  const mesh = new InstancedMesh(box, new MeshBasicMaterial({ vertexColors: true }), count);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const reset = (p, x) => {
    p.lane = lanes[Math.floor(Math.random() * lanes.length)];
    p.x = x;
    p.speed = 1.6 + Math.random() * 1.5;
    p.size = 0.6 + Math.random() * 0.9;
    p.flagged = Math.random() < 0.13;
    return p;
  };
  const packets = Array.from({ length: count }, () => reset({}, START + Math.random() * (END - START)));

  const dummy = new Object3D();
  function draw(dt) {
    packets.forEach((p, i) => {
      p.x += p.speed * dt;
      if (p.x > END || (p.flagged && p.x > 6)) reset(p, START);
      const past = Math.max(0, p.x);
      const drop = p.flagged ? past * past * 0.13 : 0;
      const fade = p.flagged ? Math.max(0, 1 - past / 6) : 1;
      dummy.position.set(p.x, p.lane.y - drop, p.lane.z);
      dummy.rotation.z = p.flagged ? -past * 0.16 : 0;
      dummy.scale.set(p.size * fade, fade, fade);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, p.x < 0 ? UNSEEN : p.flagged ? FLAGGED : PASSED);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(compact ? 4.5 : 5, 2.6, compact ? 13 : 12);
    camera.lookAt(0, -0.25, 0);
    camera.updateProjectionMatrix();
    draw(0);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement);
  resize();

  let raf = 0;
  let last = 0;
  const tick = (now) => {
    draw(Math.min((now - last) / 1000, 0.05));
    last = now;
    raf = requestAnimationFrame(tick);
  };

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
