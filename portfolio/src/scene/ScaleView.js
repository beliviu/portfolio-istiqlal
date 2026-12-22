import {
  CylinderGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { addGround, addLights, canvasTexture, clamp, damp, disposeScene, FONT, PALETTE } from "./shared.js";
import { formatNumber } from "../lib/journal.js";

/* Timbangan jurnal: tiap baris jurnal jatuh sebagai balok, tingginya sebanding dengan nilainya. */
const STACK_HEIGHT = 4.6;
const ARM = 2.35;
const SLAB = { width: 2.9, depth: 1.7 };
const GROUND = -2.1;

export class ScaleView {
  constructor() {
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(27, 1, 1, 80);
    this.light = addLights(this.scene, { position: [-2.5, 15, 6], bounds: 8, mapSize: 1024 });
    this.ground = addGround(this.scene, GROUND, 60);
    this.material = {
      debit: new MeshStandardMaterial({ roughness: 0.45 }),
      kredit: new MeshStandardMaterial({ roughness: 0.45 }),
      palsu: new MeshStandardMaterial({ roughness: 0.8 }),
      metal: new MeshStandardMaterial({ roughness: 0.38, metalness: 0.15 }),
      dark: new MeshStandardMaterial({ roughness: 0.5 }),
    };

    const foot = new Mesh(new CylinderGeometry(1.15, 1.15, 1.7, 3, 1), this.material.dark);
    foot.rotation.x = -Math.PI / 2;
    foot.scale.set(1.15, 1, 1.08);
    foot.position.y = -1.48;
    this.beam = new Group();
    const plank = new Mesh(new RoundedBoxGeometry(8.6, 0.24, 2.1, 3, 0.1), this.material.metal);
    plank.position.y = -0.12;
    const pin = new Mesh(new CylinderGeometry(0.2, 0.2, 2.3, 32), this.material.dark);
    pin.rotation.x = Math.PI / 2;
    pin.position.y = -0.12;
    for (const mesh of [foot, plank, pin]) { mesh.castShadow = true; mesh.receiveShadow = true; }
    this.beam.add(plank, pin);
    this.scene.add(foot, this.beam);

    this.slabs = [];
    this.spin = 0;
    this.started = false;
    this.lines = [];
    this.look = new Vector3(0, 1.55, 0);
  }

  setTheme(theme) {
    const palette = PALETTE[theme];
    this.light(palette);
    this.ground.material.opacity = palette.shadow;
    for (const name of ["debit", "kredit", "metal", "dark"]) this.material[name].color.set(palette[name]);
    this.material.palsu.color.set(theme === "gelap" ? "#8d978f" : "#9aa49c");
  }

  resize(width, height) {
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * 2;
    this.distance = Math.max(10.6 / (half * (width / height)), 9.2 / half);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, 3, this.distance);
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
    const label = new Mesh(new PlaneGeometry(2.7, 0.45), new MeshBasicMaterial({ transparent: true, toneMapped: false }));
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
      context.fillStyle = "#ffffff";
      context.textBaseline = "middle";
      context.font = `600 82px ${FONT}`;
      const amount = formatNumber(slab.amount);
      const space = width - 70 - context.measureText(amount).width - 40;
      context.fillText(slab.name, 30, height / 2, space);
      context.textAlign = "right";
      context.font = `750 82px ${FONT}`;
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

  update({ step, calm, pointer, travel }) {
    if (!this.started && travel > 0.3) { this.started = true; this.sync(); }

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

    const sway = pointer.active && !calm ? clamp(pointer.x, -1.4, 1.4) : 0;
    const angle = 0.09 + sway * 0.22;
    this.camera.position.x = damp(this.camera.position.x, Math.sin(angle) * this.distance, 3, step);
    this.camera.position.z = damp(this.camera.position.z, Math.cos(angle) * this.distance, 3, step);
    this.camera.lookAt(this.look);
  }

  remove(slab) {
    slab.holder.removeFromParent();
    slab.mesh.geometry.dispose();
    slab.label.geometry.dispose();
    slab.label.material.map?.dispose();
    slab.label.material.dispose();
  }

  dispose() { disposeScene(this.scene); }
}
