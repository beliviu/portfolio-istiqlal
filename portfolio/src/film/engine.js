import { NeutralToneMapping, PCFSoftShadowMap, PMREMGenerator, SRGBColorSpace, WebGLRenderer } from "three";
import { orbitLight } from "../scene/space/light.js";
import { VIEWS } from "../scene/index.js";
import { Hole } from "./Hole.js";
import { rectOf } from "./motion.js";
import { scenes } from "./registry.js";

/*
 * Satu canvas selebar layar untuk semua halaman. Saat berpindah, dua adegan digambar atas-bawah di canvas yang sama,
 * masing-masing hanya di bagian layar yang terlihat. Jadi bebannya selalu kira-kira satu layar, diam atau bergerak.
 */
const MAX_RATIO = 1.75;
const MIN_RATIO = 0.7;
const MAX_PIXELS = 3.4e6;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.setClearColor("#030408", 1);
    const pmrem = new PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(orbitLight(), 0.02).texture;
    pmrem.dispose();

    this.hole = new Hole(this.renderer);
    this.views = new Map();
    this.quality = 1;
    this.fixed = new URLSearchParams(window.location.search).has("kualitas");
    this.slow = 0;
    this.pointer = { x: 0, y: 0, active: false };
    this.onPointer = (event) => { this.pointer = { x: event.clientX, y: event.clientY, active: event.pointerType !== "touch" }; this.film?.wake(); };
    this.onLeave = () => { this.pointer.active = false; };
    window.addEventListener("pointermove", this.onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.onLeave);
  }

  resize(film) {
    this.film = film;
    const { width, height } = film.frame;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO, Math.sqrt(MAX_PIXELS / (width * height))) * this.quality;
    if (this.width !== width || this.height !== height || this.ratio !== ratio) {
      Object.assign(this, { width, height, ratio });
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
    }
    for (const [page, entry] of this.views) this.fit(page, entry);
    if (!this.building) this.build();
  }

  fit(page, { view }) {
    view.resize(this.width, this.height, this.anchor(page, view));
  }

  // Kotak kosong di layout tempat benda utamanya harus berdiri.
  anchor(page, view) {
    const target = view.anchor && page.querySelector(view.anchor);
    if (!target) return null;
    const box = target.getBoundingClientRect();
    const frame = page.getBoundingClientRect();
    const scale = frame.width / this.width || 1;
    if (!box.width) return null;
    return { x: (box.left - frame.left) / scale, y: (box.top - frame.top) / scale, width: box.width / scale, height: box.height / scale };
  }

  // Halaman yang sedang dilihat dulu, lalu tetangganya, satu per satu di sela waktu luang.
  async build() {
    this.building = true;
    await Promise.all(["600 64px 'Archivo Variable'", "64px Italiana"].map((font) => document.fonts.load(font))).catch(() => {});
    while (!this.gone) {
      const { film } = this;
      const waiting = film.pages.map((page, index) => ({ page, far: Math.abs(index - film.index) })).filter(({ page }) => scenes.has(page) && !this.views.has(page));
      if (!waiting.length) break;
      if (film.motion || film.touch) { await new Promise((done) => { setTimeout(done, 120); }); continue; }
      waiting.sort((a, b) => a.far - b.far);
      const { page } = waiting[0];
      const { kind, options, onView } = scenes.get(page);
      const view = new VIEWS[kind](options ?? {});
      const entry = { view, ready: false };
      view.scene.environment = this.environment;
      view.wake = () => this.film.wake();
      view.upload = (texture) => this.renderer.initTexture(texture); // kirim gambar ke GPU sebelum halamannya didatangi
      this.views.set(page, entry);
      this.fit(page, entry);
      page.addEventListener("scroll", () => this.fit(page, entry), { passive: true });
      await view.ready?.catch((error) => console.warn("Gambar latar tidak bisa dimuat:", error));
      if (this.gone) return;
      await this.renderer.compileAsync(view.scene, view.camera).catch(() => {});
      if (this.gone) return;
      // Gambar sekali di luar layar supaya tekstur dan geometrinya sudah ada di GPU sebelum halaman ini didatangi.
      view.update({ step: 0, time: performance.now() / 1000, calm: film.calm.matches, pointer: { x: 0, y: 0 }, here: false, moving: true, pan: 1 });
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(0, 0, 2, 2);
      this.renderer.setViewport(0, 0, this.width, this.height);
      this.renderer.render(view.scene, view.camera);
      entry.ready = true;
      page.dataset.siap = "";
      onView(view);
      this.draw(film, performance.now(), 16); // gambar barusan menimpa layar, jadi langsung dipulihkan
      film.wake();
      await new Promise((done) => { (window.requestIdleCallback ?? setTimeout)(done, { timeout: 400 }); });
    }
    while (!this.gone && !this.hole.ready) {
      if (!this.film.motion && !this.film.touch) { this.hole.prepare(); this.film.wake(); }
      await new Promise((done) => { requestAnimationFrame(done); });
    }
    if (this.gone) return;
    this.hole.warm();
    this.film.wake();
    this.building = false;
  }

  draw(film, now, elapsed) {
    const { renderer } = this;
    if (this.pending && !film.motion && !film.touch) { this.pending = false; this.resize(film); }
    const step = Math.min(elapsed / 1000, 1 / 20);
    const calm = film.calm.matches;
    const moving = Boolean(film.motion || film.touch || film.pull);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    let drawn = 0;
    film.pages.forEach((page, index) => {
      const entry = this.views.get(page);
      if (!entry?.ready) return;
      const box = rectOf(index, film.pos, film.pull, film.frame);
      const top = Math.max(0, box.y);
      const base = Math.min(this.height, box.y + box.height);
      if (base - top < 1) return;
      const pointer = {
        x: ((this.pointer.x - box.x) / box.width) * 2 - 1, y: 1 - ((this.pointer.y - box.y) / box.height) * 2,
        active: this.pointer.active && index === film.index && !moving,
      };
      pointer.inside = pointer.active && Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
      entry.view.update({ step, time: now / 1000, calm, pointer, here: index === film.index, moving, pan: calm ? 0 : index - film.pos });
      const bottom = this.height - box.y - box.height;
      renderer.setViewport(box.x, bottom, box.width, box.height);
      renderer.setScissor(box.x, this.height - base, box.width, base - top);
      renderer.clearDepth();
      renderer.render(entry.view.scene, entry.view.camera);
      drawn += 1;
    });
    if (film.fall) {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, this.width, this.height);
      this.hole.draw(film.fall, now / 1000);
    }
    if (!moving && drawn) this.adapt(elapsed);
    return drawn > 0;
  }

  // Ukuran gambar hanya boleh berubah saat diam, supaya perpindahan tidak pernah tersendat karenanya.
  adapt(elapsed) {
    if (this.fixed || this.building || elapsed > 250) return;
    this.slow = Math.max(0, this.slow + (elapsed > 22 ? 1 : -0.5));
    if (this.slow > 40 && this.quality > MIN_RATIO) {
      this.quality = Math.max(MIN_RATIO, this.quality * 0.84);
      this.slow = 0;
      this.pending = true;
    }
  }

  settled() { this.slow = 0; }

  dispose() {
    this.gone = true;
    window.removeEventListener("pointermove", this.onPointer);
    document.documentElement.removeEventListener("pointerleave", this.onLeave);
    this.hole.dispose();
    for (const { view } of this.views.values()) view.dispose();
    this.renderer.dispose();
  }
}
