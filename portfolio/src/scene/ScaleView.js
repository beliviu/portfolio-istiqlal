import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, RepeatWrapping, Scene, TorusGeometry, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EarthBackdrop } from "./EarthView.js";
import { addSun, canvasTexture, clamp, damp, disposeScene, FONT } from "./shared.js";
import { formatNumber } from "../lib/journal.js";

/*
 * Neraca logam melayang di atas Bumi siang hari. Tiap baris jurnal mendarat sebagai balok logam,
 * tingginya sebanding dengan nilainya: emas untuk debit, baja untuk kredit.
 */
const STACK_HEIGHT = 4.4;
const ARM = 2.35;
const SLAB = { width: 2.8, depth: 1.6 };
const PITCH = 0.2;
const INK = { debit: "#1a1206", kredit: "#0d1219", palsu: "#f1d9d4" };

// Goresan sikat halus di permukaan logam.
function brushed() {
  const texture = canvasTexture(512, 512, (context, width, height) => {
    context.fillStyle = "#dcdcdc";
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 5200; i += 1) {
      context.fillStyle = `rgb(${Math.random() < 0.5 ? "255 255 255" : "0 0 0"} / ${Math.random() * 9}%)`;
      context.fillRect(Math.random() * width - 120, Math.random() * height, 60 + Math.random() * 300, 0.6 + Math.random());
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

export class ScaleView {
  constructor() {
    this.anchor = ".scale-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(27, 1, 1, 80);
    addSun(this.scene, { from: [-0.55, 0.72, 0.62], power: 4.2, bounds: 7, env: 1.15 });
    this.backdrop = new EarthBackdrop("siang");
    this.backdrop.wake = () => this.wake?.();
    this.backdrop.upload = (texture) => this.upload?.(texture);
    this.scene.add(this.backdrop.group);
    this.ready = this.backdrop.ready;
    // Lampu kerja di dekat neraca: cahayanya memudar ke bawah, jadi muka baloknya tidak rata.
    for (const [x, y, z, power, tint] of [[-3.4, 5.6, 5.2, 150, "#fff0da"], [5.6, 4.2, 5.4, 90, "#dfe9ff"]]) {
      const lamp = new PointLight(tint, power, 0, 2);
      lamp.position.set(x, y, z);
      this.scene.add(lamp);
    }
    const grain = brushed();
    this.material = {
      debit: new MeshStandardMaterial({ color: "#e0a944", map: grain, roughnessMap: grain, roughness: 0.46, metalness: 0.72 }),
      kredit: new MeshStandardMaterial({ color: "#b4bcc6", map: grain, roughnessMap: grain, roughness: 0.46, metalness: 0.72 }),
      palsu: new MeshStandardMaterial({ color: "#5a2a24", roughness: 0.85, metalness: 0.1 }),
      metal: new MeshStandardMaterial({ color: "#cfd4d9", roughness: 0.26, metalness: 1 }),
      dark: new MeshStandardMaterial({ color: "#3a3f47", roughness: 0.4, metalness: 0.9 }),
    };
    const { metal, dark } = this.material;
    const add = (parent, geometry, material, x = 0, y = 0, z = 0, turn = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.rotation.x = turn;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Tiang, alas, dan poros; lengannya berputar di poros itu.
    const stand = new Group();
    add(stand, new CylinderGeometry(0.1, 0.17, 1.5, 48), metal, 0, -1.05);
    add(stand, new CylinderGeometry(1.25, 1.32, 0.12, 96), metal, 0, -1.82);
    add(stand, new CylinderGeometry(0.52, 0.6, 0.12, 72), dark, 0, -1.7);
    add(stand, new CylinderGeometry(0.13, 0.13, 0.86, 40), dark, 0, -0.26, 0, Math.PI / 2);
    this.beam = new Group();
    add(this.beam, new RoundedBoxGeometry(4.9, 0.13, 0.3, 3, 0.05), metal, 0, -0.26);
    add(this.beam, new CylinderGeometry(0.33, 0.33, 0.5, 56), metal, 0, -0.26, 0, Math.PI / 2);
    add(this.beam, new TorusGeometry(0.33, 0.035, 16, 56), dark, 0, -0.26, 0.25);
    for (const side of [-1, 1]) {
      add(this.beam, new CylinderGeometry(0.2, 0.2, 0.14, 40), dark, side * ARM, -0.17);
      add(this.beam, new RoundedBoxGeometry(3.2, 0.1, 1.95, 4, 0.045), metal, side * ARM, -0.05);
    }
    this.scene.add(stand, this.beam);

    this.slabs = [];
    this.spin = 0;
    this.sway = 0;
    this.started = false;
    this.lines = [];
    this.look = new Vector3(0, 1.2, 0);
  }

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    const scale = Math.min(box.width / 8.9, box.height / 8);
    this.distance = height / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.5, this.distance * 0.2);
    this.camera.far = this.distance + 60;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    this.camera.position.set(0, this.look.y + Math.sin(PITCH) * this.distance, Math.cos(PITCH) * this.distance);
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
    this.backdrop.resize(width, height);
    // Di layar kecil label hanya memuat nama akun, supaya hurufnya tetap terbaca.
    const small = scale < 64;
    if (small !== this.small) { this.small = small; this.slabs.forEach((slab) => this.relabel(slab)); }
  }

  setLines(lines) {
    this.lines = lines;
    if (this.started) this.sync();
    this.wake?.();
  }

  sync() {
    const total = this.lines.reduce((sum, line) => (line.side === "debit" ? sum + line.amount : sum), 0);
    const heightOf = (amount) => Math.max(0.05, (amount / total) * STACK_HEIGHT);
    for (const slab of this.slabs) {
      if (!slab.gone && !this.lines.some((line) => line.id === slab.id)) this.fling(slab);
    }
    let fresh = 0;
    this.lines.forEach((line) => {
      const known = this.slabs.find((slab) => slab.id === line.id && !slab.gone);
      if (known) {
        known.heightTarget = heightOf(line.amount);
        if (known.amount !== line.amount || known.code !== line.code) {
          Object.assign(known, { amount: line.amount, code: line.code, name: line.name });
          this.relabel(known);
        }
        return;
      }
      this.drop(line, heightOf(line.amount), fresh * 0.13);
      fresh += 1;
    });
    const order = new Map(this.lines.map((line, index) => [line.id, index]));
    this.slabs.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  }

  drop(line, height, delay) {
    const mesh = new Mesh(new RoundedBoxGeometry(SLAB.width, 1, SLAB.depth, 3, 0.035), this.material[line.fake ? "palsu" : line.side]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const label = new Mesh(new PlaneGeometry(2.6, 0.433), new MeshBasicMaterial({ transparent: true, toneMapped: false }));
    const holder = new Group();
    holder.add(mesh, label);
    holder.position.set(line.side === "debit" ? -ARM : ARM, 9, 0);
    holder.visible = false;
    this.beam.add(holder);
    const slab = {
      ...line, holder, mesh, label, height, heightTarget: height,
      y: 8.5, velocity: 0, delay, landed: false, gone: false,
      twist: (Math.random() - 0.5) * 0.09, shift: (Math.random() - 0.5) * 0.12,
    };
    this.slabs.push(slab);
    this.relabel(slab);
  }

  relabel(slab) {
    slab.label.material.map?.dispose();
    slab.label.material.map = canvasTexture(1080, 180, (context, width, height) => {
      context.fillStyle = INK[slab.fake ? "palsu" : slab.side];
      context.textBaseline = "middle";
      if (this.small) { context.font = `560 118px ${FONT}`; context.fillText(slab.name, 26, height / 2, width - 52); return; }
      context.font = `520 80px ${FONT}`;
      const amount = formatNumber(slab.amount);
      const space = width - 70 - context.measureText(amount).width - 40;
      context.fillText(slab.name, 30, height / 2, space);
      context.textAlign = "right";
      context.font = `640 80px ${FONT}`;
      context.fillText(amount, width - 30, height / 2);
    });
    slab.label.material.needsUpdate = true;
  }

  fling(slab) {
    slab.gone = true;
    this.scene.attach(slab.holder);
    const out = slab.side === "debit" ? -1 : 1;
    slab.push = new Vector3(out * (5 + Math.random() * 2), 5.5, 2.5);
    slab.turn = -out * (3 + Math.random() * 2);
  }

  update({ step, time, calm, pointer, here, moving }) {
    if (!this.started && here && !moving) { this.started = true; this.sync(); }
    this.backdrop.update({ step, time, calm, pointer, moving });

    const base = { debit: 0, kredit: 0 };
    const load = { debit: 0, kredit: 0 };
    for (const slab of this.slabs) {
      if (slab.gone) {
        slab.push.y -= 22 * step;
        slab.holder.position.addScaledVector(slab.push, step);
        slab.holder.rotation.z += slab.turn * step;
        continue;
      }
      slab.delay -= step;
      if (slab.delay > 0 && !calm) continue;
      slab.holder.visible = true;
      slab.height = calm ? slab.heightTarget : damp(slab.height, slab.heightTarget, 9, step);
      const rest = base[slab.side];
      base[slab.side] += slab.height;
      if (calm) { slab.y = rest; slab.landed = true; } else if (!slab.landed) {
        slab.velocity -= 46 * step;
        slab.y += slab.velocity * step;
        if (slab.y <= rest) {
          slab.y = rest;
          slab.landed = true;
          this.spin += (slab.side === "debit" ? 1 : -1) * (0.25 + slab.height * 0.5);
        }
      } else slab.y = rest;
      if (slab.landed) load[slab.side] += slab.height;

      slab.holder.position.x = (slab.side === "debit" ? -ARM : ARM) + slab.shift;
      slab.holder.position.y = slab.y + slab.height / 2;
      slab.holder.rotation.y = slab.twist;
      slab.mesh.scale.y = slab.height * 0.985;
      const scale = clamp((slab.height - 0.1) / 0.45);
      slab.label.visible = slab.height > 0.27;
      slab.label.scale.setScalar(0.6 + scale * 0.4);
      slab.label.position.z = SLAB.depth / 2 + 0.012;
    }
    for (const slab of this.slabs.filter((item) => item.gone && item.holder.position.y < -9)) this.remove(slab);
    this.slabs = this.slabs.filter((slab) => !(slab.gone && slab.holder.position.y < -9));

    const lean = clamp((load.debit - load.kredit) * 0.12, -0.26, 0.26);
    if (calm) this.beam.rotation.z = lean; else {
      this.spin += (lean - this.beam.rotation.z) * 60 * step;
      this.spin *= Math.exp(-5.5 * step);
      this.beam.rotation.z = clamp(this.beam.rotation.z + this.spin * step, -0.3, 0.3);
    }

    const sway = pointer.active && !calm ? clamp(pointer.x, -1, 1) : 0;
    this.sway = damp(this.sway, sway * 0.07, 3, step);
    const reach = Math.cos(PITCH) * this.distance;
    this.camera.position.x = Math.sin(this.sway) * reach;
    this.camera.position.z = Math.cos(this.sway) * reach;
    this.camera.lookAt(this.look);
  }

  remove(slab) {
    slab.holder.removeFromParent();
    slab.mesh.geometry.dispose();
    slab.label.geometry.dispose();
    slab.label.material.map?.dispose();
    slab.label.material.dispose();
  }

  dispose() { this.backdrop.dispose(); disposeScene(this.scene); }
}
