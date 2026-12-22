import {
  CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, Shape, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { icedDrink, tileWall, wood } from "./worlds.js";
import { addLights, canvasTexture, clamp, damp, disposeScene, FONT, PALETTE } from "./shared.js";
import { formatNumber } from "../lib/journal.js";

/*
 * Meja kasir: timbangan jurnal di tengah, pesanan dan uangnya di depan.
 * Tiap baris jurnal jatuh sebagai balok, tingginya sebanding dengan nilainya.
 */
const STACK_HEIGHT = 4.6;
const ARM = 2.35;
const SLAB = { width: 2.9, depth: 1.7 };
const GROUND = -2.1;
const PITCH = 0.24;
const COIN = { height: 0.085, perStack: 12, value: 4000 };

function bananaBread() {
  const group = new Group();
  const plate = new Mesh(new CylinderGeometry(0.72, 0.52, 0.09, 48), new MeshStandardMaterial({ color: "#fbf6ea", roughness: 0.3 }));
  plate.position.y = 0.045;
  const shape = new Shape();
  shape.moveTo(-0.4, 0);
  shape.lineTo(0.4, 0);
  shape.bezierCurveTo(0.5, 0.35, 0.52, 0.5, 0.36, 0.6);
  shape.bezierCurveTo(0.2, 0.74, -0.2, 0.74, -0.36, 0.6);
  shape.bezierCurveTo(-0.52, 0.5, -0.5, 0.35, -0.4, 0);
  const geometry = new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
  const slices = [new MeshStandardMaterial({ color: "#e3b566", roughness: 0.9 }), new MeshStandardMaterial({ color: "#80451c", roughness: 0.75 })];
  [[-0.2, -0.16], [0.12, -0.42]].forEach(([z, tilt]) => {
    const slice = new Mesh(geometry, slices);
    slice.position.set(0, 0.1, z);
    slice.rotation.x = tilt;
    slice.castShadow = true;
    slice.receiveShadow = true;
    group.add(slice);
  });
  plate.castShadow = true;
  plate.receiveShadow = true;
  group.add(plate);
  return group;
}

export class ScaleView {
  constructor() {
    this.anchor = ".scale-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(27, 1, 1, 80);
    this.light = addLights(this.scene, { position: [-2.5, 15, 6], bounds: 8, mapSize: 1024 });
    // Dinding ubin kit-kat dan meja kayu terang.
    const narrow = window.innerWidth < 860;
    this.wall = tileWall({ width: narrow ? 24 : 62, bottom: GROUND, top: narrow ? 46 : 26, z: -5.6, size: 0.46, tall: 2.1, color: "#efc566", spread: 0.05, roughness: 0.34, tilt: 0.03 });
    const grain = wood({ base: "#c98d4f", dark: "112 58 20", light: "255 224 170", seam: "92 46 16" });
    grain.wrapS = RepeatWrapping;
    grain.wrapT = RepeatWrapping;
    grain.repeat.set(8, 6);
    this.table = new Mesh(new PlaneGeometry(110, 82), new MeshStandardMaterial({ map: grain, roughness: 0.5 }));
    this.table.rotation.x = -Math.PI / 2;
    this.table.position.set(0, GROUND, 41 - 5.6);
    this.table.receiveShadow = true;
    this.scene.add(this.wall, this.table);

    // Pesanan yang dipilih muncul di meja, uang tunainya bertumpuk di kanan.
    const items = {
      kopi: [icedDrink(), -3.75], matcha: [icedDrink(["#f1ead2", "#e9eccb", "#a9c26a", "#7ea23f", "#658a2e"]), -2.35], roti: [bananaBread(), 1.85],
    };
    this.goods = Object.entries(items).map(([id, [object, x]]) => {
      object.position.set(x, GROUND, 2.35);
      object.scale.setScalar(0.001);
      this.scene.add(object);
      return { id, object, amount: 0, size: 0, speed: 0 };
    });
    this.coins = new InstancedMesh(
      new CylinderGeometry(0.34, 0.34, COIN.height * 0.92, 32),
      new MeshStandardMaterial({ color: "#e0aa3e", roughness: 0.3, metalness: 0.75 }), COIN.perStack * 3,
    );
    const matrix = new Matrix4();
    for (let i = 0; i < COIN.perStack * 3; i += 1) {
      const stack = i % 3;
      const wobble = Math.sin(i * 12.9) * 0.025;
      matrix.makeTranslation(3.05 + stack * 0.74 + wobble, GROUND + (Math.floor(i / 3) + 0.5) * COIN.height, 2.2 + (stack === 1 ? 0.45 : 0) - wobble);
      this.coins.setMatrixAt(i, matrix);
    }
    this.coins.castShadow = true;
    this.coins.receiveShadow = true;
    this.coins.count = 0;
    this.coinLevel = 0;
    this.coinTarget = 0;
    this.scene.add(this.coins);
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
    this.look = new Vector3(0, 1.1, 0);
  }

  setTheme(theme) {
    const palette = PALETTE[theme];
    const night = theme === "gelap";
    this.light({ sun: night ? 1.1 : 2.4, sky: night ? 0.42 : 1.05, env: night ? 0.16 : 0.34 });
    this.wall.material.color.set(night ? "#7d6a58" : "#ffffff");
    this.table.material.color.set(night ? "#a08672" : "#ffffff");
    for (const name of ["debit", "kredit", "metal", "dark"]) this.material[name].color.set(palette[name]);
    this.material.palsu.color.set(theme === "gelap" ? "#8d978f" : "#9aa49c");
  }

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    const scale = Math.min(box.width / 10.4, box.height / 9.6);
    this.distance = height / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.5, this.distance * 0.2);
    this.camera.far = this.distance + 60;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    this.camera.position.set(0, this.look.y + Math.sin(PITCH) * this.distance, Math.cos(PITCH) * this.distance);
    this.camera.lookAt(this.look);
  }

  setOrder(quantities, cash) {
    for (const item of this.goods) {
      const amount = quantities[item.id] ?? 0;
      if (amount > item.amount) item.speed += 5;
      item.amount = amount;
    }
    this.coinTarget = clamp(Math.ceil(cash / COIN.value), 0, COIN.perStack * 3);
    this.wake?.();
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

    for (const item of this.goods) {
      const goal = this.started && item.amount > 0 ? 1 : 0;
      if (calm) item.size = goal; else {
        item.speed += (goal - item.size) * 210 * step;
        item.speed *= Math.exp(-13 * step);
        item.size += item.speed * step;
      }
      item.object.scale.setScalar(Math.max(0.001, item.size) * 1.12);
      item.object.visible = item.size > 0.02;
    }
    const coins = this.started ? this.coinTarget : 0;
    this.coinLevel = calm ? coins : damp(this.coinLevel, coins, 5, step);
    this.coins.count = Math.round(this.coinLevel);

    const sway = pointer.active && !calm ? clamp(pointer.x, -1, 1) : 0;
    const angle = sway * 0.07;
    const reach = Math.cos(PITCH) * this.distance;
    this.camera.position.x = damp(this.camera.position.x, Math.sin(angle) * reach, 3, step);
    this.camera.position.z = damp(this.camera.position.z, Math.cos(angle) * reach, 3, step);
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
