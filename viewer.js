// 3D viewers. Meshes are tessellated from the benchmark's CAD files.
import * as T from "three";
import { OrbitControls } from "orbit";

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cache = new Map();

// File layout: vertices then edge points as int16 xyz, padded to 4 bytes, then triangle indices.
function load(name, { v, s, t }) {
  if (!cache.has(name)) cache.set(name, fetch(`models/${name}.bin`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(b => {
    const unit = a => Float32Array.from(a, x => x / 32000);
    let o = (v + s) * 6; o += (4 - o % 4) % 4;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(unit(new Int16Array(b, 0, v * 3)), 3));
    g.setIndex(new T.BufferAttribute(v < 65536 ? new Uint16Array(b, o, t * 3) : new Uint32Array(b, o, t * 3), 1));
    g.computeVertexNormals();
    const e = new T.BufferGeometry();
    e.setAttribute("position", new T.BufferAttribute(unit(new Int16Array(b, v * 6, s * 3)), 3));
    return { g, e };
  }));
  return cache.get(name);
}

class Viewer {
  constructor(canvas, panes, eye) {
    this.canvas = canvas; this.n = panes;
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.gl.autoClear = false;
    this.cam = new T.PerspectiveCamera(28, 1, 0.1, 50);
    this.cam.up.set(0, 0, 1); this.cam.position.set(...eye);
    this.dir = this.cam.position.clone().normalize();
    this.scenes = Array.from({ length: panes }, () => {
      const s = new T.Scene(); s.add(new T.HemisphereLight(0xffffff, 0x8f9bb0, 2.1));
      const k = new T.DirectionalLight(0xffffff, 2.2); k.position.set(2, -3, 4); s.add(k);
      const f = new T.DirectionalLight(0xffffff, 0.7); f.position.set(-3, 2, -1); s.add(f);
      s.userData.body = new T.Group(); s.add(s.userData.body); return s;
    });
    this.ctl = new OrbitControls(this.cam, canvas);
    Object.assign(this.ctl, { enablePan: false, enableZoom: false, enableDamping: true, autoRotate: !still, autoRotateSpeed: 1.1 });
    canvas.style.touchAction = "pan-y"; // let phones scroll past the viewer
    this.ctl.addEventListener("start", () => { this.ctl.autoRotate = false; canvas.parentElement.classList.add("used"); });
    this.on = false;
    new IntersectionObserver(([e]) => { const was = this.on; this.on = e.isIntersecting; if (this.on && !was) this.loop(); }).observe(canvas);
    new ResizeObserver(() => this.fit()).observe(canvas);
  }
  fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.gl.setSize(w, h, false);
    this.cam.aspect = w / this.n / h; this.cam.updateProjectionMatrix();
    const half = Math.tan(T.MathUtils.degToRad(14)) * Math.min(1, this.cam.aspect);
    const d = (this.radius || 1.3) / half * 1.2;
    this.cam.position.sub(this.ctl.target).setLength(d).add(this.ctl.target);
    this.draw();
  }
  draw() {
    const w = this.canvas.clientWidth / this.n, h = this.canvas.clientHeight;
    this.gl.setScissorTest(true);
    this.scenes.forEach((s, i) => { this.gl.setViewport(i * w, 0, w, h); this.gl.setScissor(i * w, 0, w, h); this.gl.clear(); this.gl.render(s, this.cam); });
  }
  loop() { if (!this.on) return; this.ctl.update(); this.draw(); requestAnimationFrame(() => this.loop()); }
  show(i, { g, e }, color, extra) {
    const b = this.scenes[i].userData.body;
    b.children.forEach(c => c.material.dispose()); b.clear();
    b.add(new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.15, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
    b.add(new T.LineSegments(e, new T.LineBasicMaterial({ color: 0x14213d, transparent: true, opacity: 0.55 })));
    if (extra) b.add(extra());
  }
}

const { data } = window.CEB, $ = id => document.getElementById(id);
const fail = e => { console.warn("3D view unavailable:", e); document.documentElement.classList.add("no3d"); const w = document.querySelector(".wait"); if (w) w.textContent = "This browser cannot show the 3D view. The results below still work."; };

try {
  const part = new Viewer($("part"), 1, [1, -1.25, 0.85]);
  let want;
  const setPart = async i => {
    const p = data.parts[i]; want = i;
    $("part").classList.remove("ready");
    const m = await load(p.id, p.m); if (want !== i) return;
    m.g.computeBoundingSphere(); part.radius = m.g.boundingSphere.radius;
    part.show(0, m, 0x7f9fc4); part.fit();
    $("part").classList.add("ready");
  };
  addEventListener("ceb:part", e => setPart(e.detail).catch(fail));
  setPart(window.CEB.part).catch(fail);

  const noz = new Viewer($("nozzle"), 2, [-0.75, -1.5, 0.62]);
  noz.radius = 1.12; noz.ctl.autoRotate = false;
  // Outline of the reference cone, which is the same at every flange radius (mm, model half-size 42 mm).
  const cage = () => {
    const x0 = -32.65 / 42, x1 = 39.38 / 42, r0 = 24.05 / 42, r1 = 8.23 / 42, p = [], at = (x, r, a) => p.push(x, r * Math.cos(a), r * Math.sin(a));
    for (let i = 0; i < 64; i++) for (const [x, r] of [[x0, r0], [x1, r1]]) { at(x, r, i * Math.PI / 32); at(x, r, (i + 1) * Math.PI / 32); }
    for (let i = 0; i < 8; i++) { at(x0, r0, i * Math.PI / 4); at(x1, r1, i * Math.PI / 4); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    return new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xf05a28, depthTest: false }));
  };
  let size;
  const setSize = async i => {
    size = i; const n = data.nozzle[i];
    const [a, b] = await Promise.all([load(`n${i}r`, n.ref), load(`n${i}g`, n.gen)]); if (size !== i) return;
    noz.show(0, a, 0xb9c1ca); noz.show(1, b, n.ok ? 0x7f9fc4 : 0xd98a80, cage); noz.fit();
    $("nozzle").classList.add("ready");
  };
  addEventListener("ceb:size", e => setSize(e.detail).catch(fail));
  setSize(window.CEB.size).catch(fail);
  data.nozzle.forEach((n, i) => { load(`n${i}r`, n.ref); load(`n${i}g`, n.gen); });
} catch (e) { fail(e); }
