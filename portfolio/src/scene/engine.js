import {
  NeutralToneMapping, PCFShadowMap, PMREMGenerator, SRGBColorSpace, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/*
 * Satu renderer WebGL untuk semua adegan. Hasilnya disalin ke canvas 2D milik tiap bagian halaman,
 * jadi gambar selalu menempel ke layout saat di-scroll dan browser hanya menanggung satu konteks WebGL.
 */
const MAX_RATIO = 1.75;
const MIN_RATIO = 0.75;
const MAX_PIXELS = 3.6e6;
const SETTLE_FRAMES = 90;

export class Engine {
  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.setScissorTest(true);
    this.renderer.setClearColor(0x000000, 0);

    const pmrem = new PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.entries = new Set();
    this.size = { width: 0, height: 0 };
    this.fixedQuality = new URLSearchParams(window.location.search).has("kualitas");
    this.ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
    this.slowFrames = 0;
    this.pointer = { x: -1, y: -1, active: false };
    this.theme = document.documentElement.dataset.theme || "terang";
    this.motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.frame = this.frame.bind(this);

    this.intersections = new IntersectionObserver((records) => {
      for (const record of records) {
        const entry = this.find(record.target);
        if (entry) { entry.visible = record.isIntersecting; this.wake(); }
      }
    }, { rootMargin: "80px" });
    this.resizes = new ResizeObserver((records) => {
      for (const record of records) {
        const entry = this.find(record.target);
        if (entry) this.measure(entry);
      }
      this.wake();
    });

    window.addEventListener("pointermove", (event) => {
      this.pointer = { x: event.clientX, y: event.clientY, active: event.pointerType !== "touch" };
      this.wake();
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { this.pointer.active = false; });
    window.addEventListener("scroll", () => this.wake(), { passive: true });
    document.addEventListener("visibilitychange", () => this.wake());
    this.motionQuery.addEventListener("change", () => this.wake());
  }

  find(canvas) {
    for (const entry of this.entries) if (entry.canvas === canvas) return entry;
    return null;
  }

  add(canvas, view, onFirstFrame) {
    const entry = { canvas, view, context: canvas.getContext("2d"), visible: false, width: 0, height: 0, onFirstFrame };
    view.scene.environment = this.environment;
    view.wake = () => this.wake();
    view.setTheme(this.theme);
    this.entries.add(entry);
    this.measure(entry);
    this.intersections.observe(canvas);
    this.resizes.observe(canvas);
    // Shader disiapkan lebih dulu supaya scroll tidak tersendat saat adegan pertama kali muncul.
    this.renderer.compileAsync(view.scene, view.camera).catch(() => {});
    return () => {
      this.entries.delete(entry);
      this.intersections.unobserve(canvas);
      this.resizes.unobserve(canvas);
      view.scene.environment = null;
      view.dispose();
    };
  }

  measure(entry) {
    entry.width = entry.canvas.clientWidth;
    entry.height = entry.canvas.clientHeight;
    if (entry.width && entry.height) entry.view.resize(entry.width, entry.height, this.anchor(entry));
  }

  // Kotak kosong di layout tempat objek utama harus berdiri, dalam piksel canvas.
  anchor({ canvas, view }) {
    const target = view.anchor && canvas.closest("article, section, .hero")?.querySelector(view.anchor);
    if (!target) return null;
    const box = target.getBoundingClientRect();
    const frame = canvas.getBoundingClientRect();
    return { x: box.left - frame.left, y: box.top - frame.top, width: box.width, height: box.height };
  }

  setTheme(theme) {
    this.theme = theme;
    for (const entry of this.entries) entry.view.setTheme(theme);
    this.wake();
  }

  wake() {
    this.awake = SETTLE_FRAMES;
    if (!this.request && !document.hidden) {
      this.last = 0;
      this.request = requestAnimationFrame(this.frame);
    }
  }

  frame(now) {
    this.request = 0;
    if (document.hidden) return;
    const elapsed = this.last ? now - this.last : 16;
    this.last = now;
    const step = Math.min(elapsed / 1000, 1 / 20);
    const calm = this.motionQuery.matches;

    let drawn = 0;
    for (const entry of this.entries) {
      if (!entry.visible || !entry.width || !entry.height) continue;
      this.draw(entry, step, now / 1000, calm);
      drawn += 1;
    }
    if (drawn) this.adapt(elapsed);
    this.awake -= 1;
    // Mode tenang berhenti menggambar begitu semuanya diam.
    if (drawn && (!calm || this.awake > 0)) this.request = requestAnimationFrame(this.frame);
  }

  adapt(elapsed) {
    if (this.fixedQuality || elapsed > 250) return;
    this.slowFrames = Math.max(0, this.slowFrames + (elapsed > 24 ? 1 : -0.5));
    if (this.slowFrames > 36 && this.ratio > MIN_RATIO) {
      this.ratio = Math.max(MIN_RATIO, this.ratio * 0.82);
      this.slowFrames = 0;
    }
  }

  draw(entry, step, time, calm) {
    const { canvas, context, view } = entry;
    const ratio = Math.min(this.ratio, Math.sqrt(MAX_PIXELS / (entry.width * entry.height)));
    const width = Math.round(entry.width * ratio);
    const height = Math.round(entry.height * ratio);
    if (width > this.size.width || height > this.size.height) {
      this.size = { width: Math.max(width, this.size.width), height: Math.max(height, this.size.height) };
      this.renderer.setSize(this.size.width, this.size.height, false);
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const rect = canvas.getBoundingClientRect();
    const pointer = {
      x: ((this.pointer.x - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((this.pointer.y - rect.top) / rect.height) * 2,
      active: this.pointer.active,
    };
    pointer.inside = pointer.active && Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
    // 0 = tepi atas adegan baru masuk layar, 1 = tepi bawahnya sudah keluar.
    const travel = (window.innerHeight - rect.top) / (window.innerHeight + rect.height);
    view.update({ step, time, calm, pointer, travel, top: rect.top, viewport: window.innerHeight });

    this.renderer.setViewport(0, 0, width, height);
    this.renderer.setScissor(0, 0, width, height);
    this.renderer.render(view.scene, view.camera);
    context.clearRect(0, 0, width, height);
    context.drawImage(this.renderer.domElement, 0, this.size.height - height, width, height, 0, 0, width, height);
    if (entry.onFirstFrame) { entry.onFirstFrame(); entry.onFirstFrame = null; }
  }
}

let engine;
export function getEngine() {
  engine ??= new Engine();
  return engine;
}
