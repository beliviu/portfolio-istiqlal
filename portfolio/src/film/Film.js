import { Loop } from "./Loop.js";
import { sides } from "./registry.js";
import { clamp, durationOf, FALL, fallAt, frameOf, moveAt, rectOf, releaseOf, springAt, tug, WHEEL_LIMIT, WheelGate } from "./motion.js";

const SPRING = 420;
const HOLD = 180; // jeda "berhenti dulu" setelah halaman terkunci

/*
 * Satu objek mengatur semuanya: sentuhan, roda, tombol, posisi strip, dan kapan adegan 3D digambar.
 * Yang digeser hanya dua lapisan CSS (lensa dan strip), jadi browser tidak perlu melukis ulang isi halaman.
 */
export class Film {
  constructor({ root, lens, track, onIndex }) {
    Object.assign(this, { root, lens, track, onIndex });
    this.pages = [...track.querySelectorAll(":scope > section")];
    this.pages.forEach((page, index) => page.style.setProperty("--i", index));
    this.index = 0;
    this.pos = 0;
    this.pull = 0;
    this.fall = 0;
    this.motion = null;
    this.touch = null;
    this.gate = new WheelGate();
    this.sideGate = new WheelGate();
    this.painter = null;
    this.calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.shown = new Map();
    this.off = [];
    this.loop = new Loop((now, elapsed) => this.tick(now, elapsed));

    this.listen(window, "resize", () => this.measure());
    this.listen(window, "wheel", (event) => this.onWheel(event), { passive: false });
    this.listen(window, "keydown", (event) => this.onKey(event));
    this.listen(root, "touchstart", (event) => this.onTouchStart(event), { passive: true });
    this.listen(root, "touchmove", (event) => this.onTouchMove(event), { passive: false });
    this.listen(root, "touchend", (event) => this.onTouchEnd(event));
    this.listen(root, "touchcancel", (event) => this.onTouchEnd(event));
    this.listen(document, "visibilitychange", () => this.wake());
    this.sizes = new ResizeObserver(() => this.measure());
    this.sizes.observe(root);
    for (const page of this.pages) if (page.firstElementChild) this.sizes.observe(page.lastElementChild);
    this.measure();
  }

  listen(target, name, handler, options) {
    target.addEventListener(name, handler, options);
    this.off.push(() => target.removeEventListener(name, handler, options));
  }

  measure() {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    if (!width || !height) return;
    this.frame = frameOf(width, height);
    this.track.style.setProperty("--pitch", `${height + this.frame.gap}px`);
    this.track.style.setProperty("--gap", `${this.frame.gap}px`);
    // Tepi film selebar ruang yang terbuka saat kamera mundur penuh.
    this.track.style.setProperty("--margin", `${(width * this.frame.depth) / (2 * (1 - this.frame.depth))}px`);
    for (const page of this.pages) page.toggleAttribute("data-panjang", page.scrollHeight > page.clientHeight + 1);
    this.painter?.resize(this);
    this.place();
    this.wake();
  }

  place() {
    const { height, gap, depth } = this.frame;
    const { size, turn, fade } = (this.fall && this.text) || {};
    this.lens.style.transform = this.fall ? `scale(${size}) rotate(${turn}deg)` : this.pull ? `scale(${1 - depth * this.pull})` : "";
    this.lens.style.opacity = this.fall ? fade : "";
    this.track.style.transform = `translate3d(0,${-this.pos * (height + gap)}px,0)`;
    this.lens.toggleAttribute("data-jatuh", Boolean(this.fall));
    this.pages.forEach((page, index) => {
      const box = rectOf(index, this.pos, this.pull, this.frame);
      // Tetangga dekat tetap siap tampil, supaya tulisannya sudah dilukis sebelum bergeser masuk.
      const visible = this.fall ? index === this.pos : Math.abs(index - this.index) < 2 || (box.y < height - 0.5 && box.y + box.height > 0.5);
      if (this.shown.get(page) !== visible) { this.shown.set(page, visible); page.style.visibility = visible ? "visible" : "hidden"; }
    });
  }

  setIndex(index) {
    this.index = index;
    this.pages.forEach((page, i) => { page.inert = i !== index; });
    this.onIndex?.(index);
  }

  travelling() { return Boolean(this.motion && this.motion.at !== springAt); }

  go(target, { instant = false, hole = false } = {}) {
    const to = clamp(target, 0, this.pages.length - 1);
    if (to === this.index && !this.motion && !this.pull) return false;
    this.pages[to].scrollTop = 0;
    this.fall = 0;
    this.setIndex(to);
    this.place(); // halaman tujuan harus sudah terlihat supaya bisa menerima fokus
    this.touch = null;
    if (instant || this.calm.matches) {
      this.motion = null;
      this.pos = to;
      this.pull = 0;
      this.fall = 0;
      this.place();
    } else if (hole && this.painter?.hole?.ready) {
      this.motion = { at: fallAt, from: Math.round(this.pos), to, start: 0, duration: FALL };
      this.gate.lock(performance.now() + FALL + HOLD);
    } else {
      this.fall = 0;
      const steps = Math.max(1, Math.abs(to - this.pos));
      this.motion = { at: moveAt, from: this.pos, to, pull: this.pull, start: 0, duration: durationOf(Math.round(steps)) };
      this.gate.lock(performance.now() + this.motion.duration + HOLD);
    }
    this.wake();
    return true;
  }

  step(direction) { return this.go(this.index + direction); }

  spring() {
    if (this.motion || (!this.pull && this.pos === this.index)) return;
    this.motion = { at: springAt, from: this.pos, to: this.index, pull: this.pull, start: 0, duration: SPRING };
    this.wake();
  }

  lean(amount, limit) {
    const blocked = (amount < 0 && this.index === 0) || (amount > 0 && this.index === this.pages.length - 1);
    const { shift, pull } = tug(amount, limit, blocked);
    this.pos = this.index + shift;
    this.pull = pull;
    this.wake();
  }

  // Isi halaman yang lebih tinggi dari layar digulir dulu sampai habis, baru boleh pindah.
  canScroll(direction) {
    const page = this.pages[this.index];
    if (!page.hasAttribute("data-panjang")) return false;
    return direction > 0 ? page.scrollTop + page.clientHeight < page.scrollHeight - 2 : page.scrollTop > 2;
  }

  side() { return sides.get(this.pages[this.index]); }

  busy() { return Boolean(document.querySelector("dialog[open]")); }

  onWheel(event) {
    if (event.ctrlKey || this.busy() || event.target.closest?.("[data-gulir]")) return;
    const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const raw = sideways ? event.deltaX : event.deltaY;
    const delta = raw * (event.deltaMode === 1 ? 34 : event.deltaMode === 2 ? 400 : 1);
    if (!delta) return;
    const now = performance.now();
    if (sideways) {
      const side = this.side();
      if (!side || this.travelling()) return;
      event.preventDefault();
      const turn = this.sideGate.feed(delta, now);
      if (turn) { side.step(turn); this.sideGate.lock(now + 520); return; }
      if (this.sideGate.locked) return;
      side.lean(this.sideGate.sum / WHEEL_LIMIT);
      clearTimeout(this.sideIdle);
      this.sideIdle = setTimeout(() => { this.sideGate.sum = 0; side.lean(0); }, 170);
      return;
    }
    if (!this.motion && this.canScroll(Math.sign(delta))) { this.gate.lock(now + HOLD); return; }
    event.preventDefault();
    const direction = this.gate.feed(delta, now);
    if (this.travelling() || this.gate.locked) return;
    clearTimeout(this.idle);
    if (direction && this.step(direction)) return;
    if (this.calm.matches) return;
    this.motion = null;
    this.lean(clamp(this.gate.sum, -WHEEL_LIMIT * 1.4, WHEEL_LIMIT * 1.4), WHEEL_LIMIT);
    this.idle = setTimeout(() => { this.gate.sum = 0; this.spring(); }, 170);
  }

  onKey(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || this.busy()) return;
    if (event.target.closest?.("input, textarea, select, [role=slider]")) return;
    const onControl = event.target.closest?.("a, button");
    const direction = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[event.key]
      ?? (event.key === " " && !onControl ? (event.shiftKey ? -1 : 1) : 0);
    if (event.key === "Home") { event.preventDefault(); this.go(0); return; }
    if (event.key === "End") { event.preventDefault(); this.go(this.pages.length - 1); return; }
    if (!direction) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const side = this.side();
      if (side && !this.travelling()) { event.preventDefault(); side.step(direction); }
      return;
    }
    event.preventDefault();
    if (this.travelling()) return;
    if (this.canScroll(direction)) { this.pages[this.index].scrollBy({ top: direction * this.frame.height * (event.key.startsWith("Arrow") ? 0.2 : 0.8), behavior: "smooth" }); return; }
    if (!event.repeat) this.step(direction);
  }

  onTouchStart(event) {
    if (event.touches.length > 1 || this.busy() || this.owned || this.travelling() || event.target.closest("[data-gulir]")) { this.touch = null; return; }
    const { clientX: x, clientY: y } = event.touches[0];
    this.motion = null;
    this.touch = { x, y, axis: null, track: [[event.timeStamp, 0]], distance: 0 };
  }

  onTouchMove(event) {
    const { touch } = this;
    if (!touch || event.touches.length > 1 || this.owned) { if (touch) { this.touch = null; this.spring(); } return; }
    const dx = touch.x - event.touches[0].clientX;
    const dy = touch.y - event.touches[0].clientY;
    if (!touch.axis) {
      if (Math.hypot(dx, dy) < 7) return;
      touch.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (touch.axis === "x") { touch.side = this.side(); if (!touch.side) { this.touch = null; return; } }
      if (touch.axis === "y" && this.canScroll(Math.sign(dy))) { this.touch = null; return; }
    }
    if (event.cancelable) event.preventDefault();
    touch.distance = touch.axis === "x" ? dx : dy;
    touch.track.push([event.timeStamp, touch.distance]);
    if (touch.track.length > 6) touch.track.shift();
    if (touch.side) touch.side.lean(touch.distance / this.frame.width);
    else if (!this.calm.matches) this.lean(touch.distance, 130);
  }

  onTouchEnd(event) {
    const { touch } = this;
    this.touch = null;
    if (!touch?.axis) return;
    const [[t0, d0]] = touch.track;
    const speed = (touch.distance - d0) / Math.max(16, event.timeStamp - t0);
    const size = touch.axis === "x" ? this.frame.width : this.frame.height;
    const direction = event.type === "touchcancel" ? 0 : releaseOf(touch.distance, speed, size);
    if (touch.side) { if (direction) touch.side.step(direction); else touch.side.lean(0); return; }
    if (!direction || !this.step(direction)) this.spring();
  }

  attach(painter) {
    this.painter = painter;
    painter.resize(this);
    this.wake();
  }

  wake() { this.loop.wake(); }

  // Mengembalikan `true` selama masih ada yang harus digambar.
  tick(now, elapsed) {
    const { motion } = this;
    if (motion) {
      motion.start ||= now - Math.min(elapsed, 20);
      const t = clamp((now - motion.start) / motion.duration);
      Object.assign(this, motion.at(t, motion));
      if (t >= 1) {
        this.motion = null;
        this.painter?.settled();
        // Selama jatuh halaman tujuan disembunyikan, jadi fokusnya dikembalikan setelah tiba.
        if (motion.at === fallAt && document.activeElement === document.body) { this.place(); this.pages[this.index].focus({ preventScroll: true }); }
      }
    }
    if (motion || this.pull || this.touch) this.place();
    const drawing = this.painter?.draw(this, now, elapsed);
    return Boolean(this.motion || (drawing && !this.calm.matches));
  }

  dispose() {
    this.off.forEach((stop) => stop());
    this.sizes.disconnect();
    clearTimeout(this.idle);
    clearTimeout(this.sideIdle);
    this.loop.stop();
    this.painter?.dispose();
  }
}
