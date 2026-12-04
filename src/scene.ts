// 3D orbit drawing. Ported from the stand-alone "Orbits to scale" page; no CODAP code in here.
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { Body } from "./data/bodies";

export const GROUP_COLORS: Record<string, string> = {
  "Planet": "#378ADD", "Main Belt": "#888780", "Near-Earth": "#D85A30", "Jupiter Trojan": "#1D9E75",
  "Centaur": "#7F77DD", "Kuiper Belt": "#14A3B8", "Dwarf Planet": "#BA7517", "Comet": "#D4537E"
};
export const GROUP_ORDER = ["Planet", "Main Belt", "Near-Earth", "Jupiter Trojan", "Centaur", "Kuiper Belt", "Dwarf Planet", "Comet"];

export type ViewName = "tilt" | "top" | "side";
const RINGS: Record<number, number[]> = { 6: [1, 2, 3, 4, 5], 35: [5, 10, 20, 30], 100: [20, 40, 60, 80] };
const LW = 1; // normal orbit line width, px. Planet orbits are drawn at 3 x LW.
// As in the web page, only these groups get an aphelion dot and a name label; asteroids and centaurs do not.
const LABELED = new Set(["Planet", "Dwarf Planet", "Comet"]);
const RAD = Math.PI / 180;
const SAMPLES = 240; // aphelion is sample SAMPLES/2

/** A filled circle, so that a Points marker draws round instead of square. */
function roundSprite() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.beginPath(); g.arc(32, 32, 30, 0, 2 * Math.PI); g.fillStyle = "#fff"; g.fill();
  return new THREE.CanvasTexture(c);
}

function orbitPoints(b: Body): THREE.Vector3[] {
  const q = b.perihelion, Q = b.aphelion, a = (q + Q) / 2, e = (Q - q) / (Q + q);
  const I = b.inclination * RAD, O = b.om * RAD, W = b.w * RAD;
  const cO = Math.cos(O), sO = Math.sin(O), cW = Math.cos(W), sW = Math.sin(W), cI = Math.cos(I), sI = Math.sin(I);
  const P: THREE.Vector3[] = [];
  for (let k = 0; k <= SAMPLES; k++) {
    const v = (k / SAMPLES) * 2 * Math.PI, r = (a * (1 - e * e)) / (1 + e * Math.cos(v));
    const x = r * Math.cos(v), y = r * Math.sin(v);
    P.push(new THREE.Vector3(
      (cO * cW - sO * sW * cI) * x + (-cO * sW - sO * cW * cI) * y,
      (sO * cW + cO * sW * cI) * x + (-sO * sW + cO * cW * cI) * y,
      sW * sI * x + cW * sI * y));
  }
  return P;
}

interface Item {
  body: Body; pts: THREE.Vector3[]; line: Line2; label: HTMLDivElement; base: number; opacity: number;
}

export interface SceneCallbacks {
  /** Pointer hovered an orbit (name) or left all orbits (null). */
  onHover(name: string | null): void;
  /** Click on an orbit (name) or on empty space (null). */
  onClick(name: string | null, shift: boolean): void;
  /** The user started dragging the view, so it no longer matches a View button. */
  onDrag(): void;
  /** The camera finished moving (drag released or animated view change ended). */
  onViewChange(): void;
}

export class OrbitScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(45, 1, 0.01, 5000);
  private items = new Map<string, Item>();
  private ringObjs: THREE.Line[] = [];
  private ringLabels: { el: HTMLDivElement; p: THREE.Vector3 }[] = [];
  private dots: THREE.Points;
  private sun: THREE.Points;
  private visible = new Set<string>();
  private selected = new Set<string>();
  private hover: string | null = null;
  private range = 6;
  private fontSize = 14;
  private th = -1.57; private ph = 0.0001; private dist = 6 * 2.3;
  private tgt = { d: this.dist, p: this.ph, t: this.th };
  private anim: { t0: number; dur: number; d0: number; p0: number; th0: number } | null = null;
  private need = true;
  private raf = 0;
  private W = 0; private H = 0;
  private down: { x: number; y: number; moved: boolean } | null = null;
  private lx = 0; private ly = 0;
  private ro: ResizeObserver;
  private mq = window.matchMedia("(prefers-color-scheme: dark)");
  private onMq = () => this.dirty();

  constructor(private canvas: HTMLCanvasElement, private labels: HTMLElement, private stage: HTMLElement,
              bodies: Body[], private cb: SceneCallbacks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.cam.up.set(0, 0, 1);
    for (const b of bodies) {
      const pts = orbitPoints(b);
      const g = new LineGeometry();
      g.setPositions(pts.flatMap(v => [v.x, v.y, v.z]));
      const base = b.group === "Planet" ? LW * 3 : LW;
      const opacity = b.group === "Main Belt" ? 0.55 : 0.85;
      const m = new LineMaterial({
        color: new THREE.Color(GROUP_COLORS[b.group]).getHex(), linewidth: base, transparent: true,
        opacity, resolution: new THREE.Vector2(this.W, this.H)
      });
      const line = new Line2(g, m);
      line.visible = false;
      this.scene.add(line);
      const label = document.createElement("div");
      label.className = "lb";
      label.textContent = b.name;
      labels.appendChild(label);
      this.items.set(b.name, { body: b, pts, line, label, base, opacity });
    }
    this.dots = new THREE.Points(new THREE.BufferGeometry(),
      new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true }));
    this.scene.add(this.dots);
    this.sun = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
      new THREE.PointsMaterial({ color: 0xef9f27, size: 14, sizeAttenuation: false, map: roundSprite(), alphaTest: 0.5, transparent: true }));
    this.scene.add(this.sun);
    this.buildRings();

    canvas.addEventListener("pointerdown", this.pDown);
    canvas.addEventListener("pointermove", this.pMove);
    canvas.addEventListener("pointerup", this.pUp);
    canvas.addEventListener("pointerleave", this.pLeave);
    this.mq.addEventListener("change", this.onMq);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(stage);
    this.resize();
    const frame = () => { this.raf = requestAnimationFrame(frame); this.frame(); };
    frame();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.mq.removeEventListener("change", this.onMq);
    this.canvas.removeEventListener("pointerdown", this.pDown);
    this.canvas.removeEventListener("pointermove", this.pMove);
    this.canvas.removeEventListener("pointerup", this.pUp);
    this.canvas.removeEventListener("pointerleave", this.pLeave);
    this.renderer.dispose();
  }

  // ---- state setters -------------------------------------------------------------------------
  setVisible(names: Set<string>) { this.visible = names; this.rebuildDots(); this.dirty(); }
  setSelected(names: Set<string>) { this.selected = names; this.dirty(); }
  setFontSize(px: number) { this.fontSize = px; this.dirty(); }
  setView(v: ViewName) {
    if (v === "top") { this.tgt.p = 0.0001; this.tgt.t = -1.57; }
    else if (v === "side") { this.tgt.p = Math.PI / 2; this.tgt.t = -1.57; }
    else { this.tgt.p = 1.05; this.tgt.t = -0.8; }
    this.go();
  }
  getCamera() { return { th: this.th, ph: this.ph }; }
  /** Jump (no animation) to a saved camera position and zoom. */
  setCamera(th: number, ph: number, range: number) {
    this.range = range; this.th = this.tgt.t = th; this.ph = this.tgt.p = ph;
    this.dist = this.tgt.d = range * 2.3; this.anim = null;
    this.buildRings(); this.dirty();
  }
  setRange(r: number) { this.range = r; this.tgt.d = r * 2.3; this.buildRings(); this.go(); }

  private dirty() { this.need = true; }

  // ---- building ------------------------------------------------------------------------------
  private rebuildDots() {
    const pos: number[] = [], col: number[] = [];
    this.items.forEach(it => {
      if (!this.visible.has(it.body.name) || !LABELED.has(it.body.group)) return;
      const p = it.pts[SAMPLES / 2], c = new THREE.Color(GROUP_COLORS[it.body.group]);
      pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.dots.geometry.dispose();
    this.dots.geometry = g;
  }

  private buildRings() {
    this.ringObjs.forEach(o => this.scene.remove(o));
    this.ringObjs = [];
    this.ringLabels.forEach(r => r.el.remove());
    this.ringLabels = [];
    for (const v of RINGS[this.range]) {
      const p: THREE.Vector3[] = [];
      for (let k = 0; k <= 128; k++) { const a = (k / 128) * 2 * Math.PI; p.push(new THREE.Vector3(v * Math.cos(a), v * Math.sin(a), 0)); }
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p),
        new THREE.LineBasicMaterial({ color: 0x888780, transparent: true, opacity: 0.35 }));
      this.scene.add(l); this.ringObjs.push(l);
      const el = document.createElement("div");
      el.className = "lb rl"; el.textContent = v + " AU";
      this.labels.appendChild(el);
      this.ringLabels.push({ el, p: new THREE.Vector3(v, 0, 0) });
    }
  }

  private resize() {
    const r = this.stage.getBoundingClientRect();
    const W = Math.max(200, Math.round(r.width)), H = Math.max(160, Math.round(r.height));
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    this.renderer.setPixelRatio(window.devicePixelRatio || 1);
    this.renderer.setSize(this.W, this.H, false);
    this.canvas.style.width = this.W + "px"; this.canvas.style.height = this.H + "px";
    this.cam.aspect = this.W / this.H; this.cam.updateProjectionMatrix();
    this.items.forEach(it => (it.line.material as LineMaterial).resolution.set(this.W, this.H));
    this.dirty();
  }

  // ---- camera --------------------------------------------------------------------------------
  private place() {
    const { dist, ph, th } = this;
    this.cam.position.set(dist * Math.sin(ph) * Math.cos(th), dist * Math.sin(ph) * Math.sin(th), dist * Math.cos(ph));
    this.cam.lookAt(0, 0, 0); this.cam.updateMatrixWorld();
  }
  private go() {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.anim = { t0: performance.now(), dur: rm ? 1 : 900, d0: this.dist, p0: this.ph, th0: this.th };
    this.dirty();
  }
  private tick() {
    const a = this.anim!;
    const k = Math.min(1, (performance.now() - a.t0) / a.dur);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    this.dist = Math.exp(Math.log(a.d0) * (1 - e) + Math.log(this.tgt.d) * e);
    this.ph = a.p0 + (this.tgt.p - a.p0) * e;
    this.th = a.th0 + (this.tgt.t - a.th0) * e;
    if (k >= 1) { this.dist = this.tgt.d; this.ph = this.tgt.p; this.th = this.tgt.t; this.anim = null; this.cb.onViewChange(); }
    this.need = true;
  }

  // ---- drawing -------------------------------------------------------------------------------
  private project(v: THREE.Vector3): [number, number, number] {
    const p = v.clone().project(this.cam);
    return [((p.x + 1) / 2) * this.W, ((1 - p.y) / 2) * this.H, p.z];
  }

  private frame() {
    if (this.anim) this.tick();
    if (!this.need) return;
    this.need = false;
    this.place();
    this.items.forEach((it, name) => {
      const vis = this.visible.has(name);
      it.line.visible = vis;
      if (!vis) return;
      const sel = this.selected.has(name), hov = this.hover === name;
      const m = it.line.material as LineMaterial;
      m.linewidth = it.base * (sel ? 2 : 1) * (hov ? 1.7 : 1);
      m.opacity = sel || hov ? 1 : it.opacity;
      it.line.renderOrder = sel || hov ? 2 : 1;
    });
    this.renderer.render(this.scene, this.cam);
    const FS = this.fontSize;
    this.items.forEach((it, name) => {
      const s = this.project(it.pts[SAMPLES / 2]);
      const show = this.visible.has(name) && LABELED.has(it.body.group) && s[2] < 1 && s[0] > 0 && s[0] < this.W - 20 && s[1] > 10 && s[1] < this.H;
      const e = it.label;
      e.style.display = show ? "block" : "none";
      if (!show) return;
      e.style.fontSize = FS + "px";
      e.style.fontWeight = this.selected.has(name) ? "700" : "500";
      e.style.left = s[0] + 7 + "px"; e.style.top = s[1] - FS - 2 + "px";
    });
    this.ringLabels.forEach(r => {
      const s = this.project(r.p);
      const show = s[2] < 1 && s[0] > 0 && s[0] < this.W - 20 && s[1] > 10 && s[1] < this.H;
      r.el.style.display = show ? "block" : "none";
      r.el.style.fontSize = FS - 3 + "px";
      r.el.style.left = s[0] + 7 + "px"; r.el.style.top = s[1] - FS - 2 + "px";
    });
  }

  // ---- picking -------------------------------------------------------------------------------
  /** Nearest visible orbit within a few pixels of (mx, my), by distance to the projected polyline. */
  private pick(mx: number, my: number): string | null {
    let best: string | null = null, bd = 8;
    this.items.forEach((it, name) => {
      if (!this.visible.has(name)) return;
      let px = 0, py = 0, pz = 2;
      for (let k = 0; k < it.pts.length; k += 2) {
        const s = this.project(it.pts[k]);
        if (k > 0 && s[2] < 1 && pz < 1) {
          const dx = s[0] - px, dy = s[1] - py, l2 = dx * dx + dy * dy;
          let t = l2 ? ((mx - px) * dx + (my - py) * dy) / l2 : 0;
          t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(px + t * dx - mx, py + t * dy - my);
          if (d < bd) { bd = d; best = name; }
        }
        px = s[0]; py = s[1]; pz = s[2];
      }
    });
    return best;
  }

  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private pDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, moved: false };
    this.lx = e.clientX; this.ly = e.clientY;
    this.anim = null; this.tgt.d = this.dist;
    this.canvas.setPointerCapture(e.pointerId);
  };
  private pMove = (e: PointerEvent) => {
    if (this.down) {
      if (!this.down.moved && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) {
        this.down.moved = true; this.cb.onDrag();
      }
      if (this.down.moved) {
        this.th -= (e.clientX - this.lx) * 0.008;
        this.ph = Math.min(Math.PI - 0.0001, Math.max(0.0001, this.ph - (e.clientY - this.ly) * 0.008));
        this.tgt.p = this.ph; this.tgt.t = this.th; this.dirty();
      }
      this.lx = e.clientX; this.ly = e.clientY;
      return;
    }
    const { x, y } = this.local(e);
    const h = this.pick(x, y);
    if (h !== this.hover) { this.hover = h; this.dirty(); this.cb.onHover(h); this.canvas.style.cursor = h ? "pointer" : "grab"; }
  };
  private pUp = (e: PointerEvent) => {
    const d = this.down; this.down = null;
    if (d?.moved) this.cb.onViewChange();
    if (d && !d.moved) {
      const { x, y } = this.local(e);
      this.cb.onClick(this.pick(x, y), e.shiftKey);
    }
  };
  private pLeave = () => {
    if (this.hover !== null && !this.down) { this.hover = null; this.dirty(); this.cb.onHover(null); }
  };
}
