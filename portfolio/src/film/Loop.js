/*
 * Satu putaran gambar untuk seluruh halaman: hidup selama ada yang bergerak, tidur saat tidak ada.
 * `wake` boleh dipanggil dari mana saja, termasuk dari dalam proses menggambar, dan tidak pernah membuat putaran kedua.
 */
export class Loop {
  constructor(step, { ask = (run) => requestAnimationFrame(run), drop = (id) => cancelAnimationFrame(id) } = {}) {
    Object.assign(this, { step, ask, drop, request: 0, last: 0, awake: 0 });
    this.run = this.run.bind(this);
  }

  wake() {
    this.awake = 90;
    if (this.request || this.running || this.stopped) return;
    this.last = 0;
    this.request = this.ask(this.run);
  }

  run(now) {
    this.request = 0;
    const elapsed = this.last ? now - this.last : 16;
    this.last = now;
    this.running = true;
    let more = false;
    try { more = this.step(now, elapsed); } finally { this.running = false; }
    this.awake -= 1;
    if ((more || this.awake > 0) && !this.stopped) this.request = this.ask(this.run);
  }

  stop() {
    this.stopped = true;
    this.drop(this.request);
  }
}
