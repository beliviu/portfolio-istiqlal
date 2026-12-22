import {
  CylinderGeometry, Color, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, Shape, Vector2,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { career, YEARS } from "../data/career.js";
import { addGround, addLights, canvasTexture, clamp, damp, disposeScene, FONT, smooth } from "./shared.js";

/*
 * Buku besar yang terbuka: tiap halaman memuat dua tahun, dan tiap riwayat adalah
 * deretan sel yang muncul dari kertas sepanjang tahun-tahunnya.
 */
const PAGE = { width: 4.9, depth: 6.3 };
const COVER = 0.12;
const STARTS = [-4.6, -2.45, 0.3, 2.45];
const PER_YEAR = 6;
const PITCH = 0.358;
const CELL = 0.5;
const rowZ = (row) => -1.72 + row * 1.3;
// Kertas menukik di jilidan, lalu melandai ke tepi.
const rise = (away) => COVER + 0.12 + 0.34 * (1 - Math.exp(-away * 3.2)) - 0.045 * away;

function printTexture(labels) {
  return canvasTexture(2048, 1316, (context, width, height) => {
    const unit = width / (PAGE.width * 2);
    const px = (x) => width / 2 + x * unit;
    const py = (z) => height / 2 + z * unit;
    context.fillStyle = "#fbf5e4";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "rgb(52 96 170 / 20%)";
    for (let y = py(-2.3); y < height - 30; y += unit * 0.26) context.fillRect(0, y, width, 2);
    context.fillStyle = "rgb(201 45 27 / 55%)";
    STARTS.forEach((x) => { context.fillRect(px(x) - 14, 40, 3, height - 80); context.fillRect(px(x) - 7, 40, 3, height - 80); });
    context.fillRect(0, py(-2.36), width, 4);
    context.fillStyle = "#17201b";
    context.textBaseline = "alphabetic";
    context.fontStretch = "expanded";
    context.font = `800 96px ${FONT}`;
    YEARS.forEach((year, index) => context.fillText(String(year), px(STARTS[index]) + 6, py(-2.5)));
    context.fontStretch = "normal";
    if (labels) {
      context.font = `650 62px ${FONT}`;
      career.forEach((item, row) => {
        const start = STARTS[item.from - YEARS[0]];
        context.fillText(item.title, px(start) + 6, py(rowZ(row) + 0.62), unit * (start < 0 ? -start - 0.3 : PAGE.width - start - 0.2));
      });
    }
    const spine = context.createLinearGradient(px(-0.9), 0, px(0.9), 0);
    spine.addColorStop(0, "rgb(70 44 20 / 0%)");
    spine.addColorStop(0.5, "rgb(70 44 20 / 48%)");
    spine.addColorStop(1, "rgb(70 44 20 / 0%)");
    context.fillStyle = spine;
    context.fillRect(px(-0.9), 0, unit * 1.8, height);
  });
}

function half(side, print, materials) {
  const group = new Group();
  const shape = new Shape();
  shape.moveTo(0, COVER);
  for (let i = 0; i <= 28; i += 1) shape.lineTo(side * (i / 28) * PAGE.width, rise((i / 28) * PAGE.width));
  shape.lineTo(side * PAGE.width, COVER);
  const stack = new Mesh(new ExtrudeGeometry(shape, { depth: PAGE.depth, bevelEnabled: false }), [materials.edge, materials.paper]);
  stack.position.z = -PAGE.depth / 2;

  const sheet = new PlaneGeometry(PAGE.width, PAGE.depth, 28, 1).rotateX(-Math.PI / 2);
  const { position, uv } = sheet.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) + (side * PAGE.width) / 2;
    position.setX(i, x);
    position.setY(i, rise(Math.abs(x)) + 0.006);
    uv.setX(i, x / (PAGE.width * 2) + 0.5);
  }
  sheet.computeVertexNormals();
  const top = new Mesh(sheet, print);
  const cover = new Mesh(new RoundedBoxGeometry(PAGE.width + 0.2, COVER, PAGE.depth + 0.4, 2, 0.05), materials.cover);
  cover.position.set(side * (PAGE.width / 2 + 0.1), COVER / 2, 0);
  for (const mesh of [stack, top, cover]) { mesh.castShadow = mesh !== top; mesh.receiveShadow = true; }
  group.add(stack, top, cover);
  return group;
}

function pen() {
  const group = new Group();
  const ink = new MeshStandardMaterial({ color: "#141a2e", roughness: 0.28 });
  const gold = new MeshStandardMaterial({ color: "#d8a648", roughness: 0.25, metalness: 0.85 });
  const body = new Mesh(new CylinderGeometry(0.15, 0.13, 2.7, 28), ink);
  const cap = new Mesh(new CylinderGeometry(0.17, 0.17, 1.3, 28), ink);
  cap.position.y = 1.5;
  const band = new Mesh(new CylinderGeometry(0.178, 0.178, 0.09, 28), gold);
  band.position.y = 0.9;
  const nib = new Mesh(new CylinderGeometry(0.1, 0.008, 0.5, 20), gold);
  nib.position.y = -1.6;
  const clip = new Mesh(new RoundedBoxGeometry(0.06, 0.95, 0.05, 2, 0.02), gold);
  clip.position.set(0, 1.6, 0.19);
  for (const mesh of [body, cap, band, nib, clip]) { mesh.castShadow = true; group.add(mesh); }
  return group;
}

function rubberStamp() {
  const group = new Group();
  const wood = new MeshStandardMaterial({ color: "#b9763d", roughness: 0.42 });
  const profile = [[0, 1.36], [0.16, 1.34], [0.25, 1.2], [0.24, 1.04], [0.12, 0.82], [0.1, 0.6], [0.16, 0.4], [0.24, 0.3]];
  const handle = new Mesh(new LatheGeometry(profile.reverse().map(([x, y]) => new Vector2(x, y)), 36), wood);
  const base = new Mesh(new RoundedBoxGeometry(1.3, 0.24, 0.6, 3, 0.05), wood);
  base.position.y = 0.2;
  const rubber = new Mesh(new RoundedBoxGeometry(1.24, 0.09, 0.54, 2, 0.02), new MeshStandardMaterial({ color: "#1d1512", roughness: 0.8 }));
  rubber.position.y = 0.045;
  for (const mesh of [handle, base, rubber]) { mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); }
  return group;
}

export class BookView {
  constructor() {
    this.anchor = ".book-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(24, 1, 1, 120);
    this.light = addLights(this.scene, { position: [-7, 13, -4], bounds: 9, mapSize: 1024 });
    this.ground = addGround(this.scene, 0, 90);
    this.ground.material.color.set("#2a0500");

    const edge = canvasTexture(8, 256, (context, width, height) => {
      context.fillStyle = "#efe4c8";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "rgb(110 80 40 / 32%)";
      for (let y = 0; y < height; y += 16) context.fillRect(0, y, width, 5);
    });
    edge.wrapS = RepeatWrapping;
    edge.wrapT = RepeatWrapping;
    edge.repeat.set(1, 2.4);
    const materials = {
      edge: new MeshStandardMaterial({ map: edge, roughness: 0.9 }),
      paper: new MeshStandardMaterial({ color: "#efe4c8", roughness: 0.9 }),
      cover: new MeshStandardMaterial({ color: "#16201b", roughness: 0.55 }),
    };
    this.print = new MeshStandardMaterial({ map: printTexture(window.innerWidth > 760), roughness: 0.86 });
    this.book = new Group();
    this.left = half(-1, this.print, materials);
    const right = half(1, this.print, materials);
    // Sampul hanya terlihat saat buku masih tertutup dan sedang dibuka.
    const title = new Mesh(new PlaneGeometry(3.6, 1.8).rotateZ(Math.PI).rotateX(Math.PI / 2), new MeshStandardMaterial({
      transparent: true, roughness: 0.4, metalness: 0.3,
      map: canvasTexture(1024, 512, (context, width) => {
        context.fillStyle = "#e6bb63";
        context.textAlign = "center";
        context.fontStretch = "expanded";
        context.font = `800 150px ${FONT}`;
        context.fillText("Buku Besar", width / 2, 230);
        context.fontStretch = "normal";
        context.font = `600 84px ${FONT}`;
        context.fillText(`${YEARS[0]}–${YEARS.at(-1)}`, width / 2, 370);
      }),
    }));
    title.position.set(-PAGE.width / 2 - 0.1, -0.004, -0.6);
    this.left.add(title);
    // Engsel di tengah jilidan.
    this.hinge = new Group();
    this.hinge.position.y = 0.36;
    this.left.position.y = -0.36;
    this.hinge.add(this.left);

    const ribbon = new Mesh(new RoundedBoxGeometry(0.24, 0.02, 1.5, 1, 0.008), new MeshStandardMaterial({ color: "#f3b83a", roughness: 0.6 }));
    ribbon.position.set(0.5, 0.05, PAGE.depth / 2 + 0.55);
    ribbon.rotation.y = 0.12;
    ribbon.castShadow = true;
    this.book.add(this.hinge, right, ribbon);

    this.cells = [];
    career.forEach((item, row) => {
      for (let year = item.from; year <= item.to; year += 1) {
        for (let part = 0; part < PER_YEAR; part += 1) {
          const x = STARTS[year - YEARS[0]] + (part + 0.5) * PITCH;
          this.cells.push({
            row, x, z: rowZ(row), tone: item.tone, order: (year - YEARS[0]) * PER_YEAR + part,
            live: item.ongoing && year === item.to && part === PER_YEAR - 1, y: -0.1, velocity: 0,
          });
        }
      }
    });
    this.bars = new InstancedMesh(new RoundedBoxGeometry(PITCH * 0.93, CELL, 0.56, 2, 0.05), new MeshStandardMaterial({ roughness: 0.42 }), this.cells.length);
    this.bars.castShadow = true;
    this.bars.receiveShadow = true;
    this.bars.frustumCulled = false;
    const tones = { debit: "#1f43da", kredit: "#dc3420", ink: "#34423a" };
    const tint = new Color();
    this.cells.forEach((cell, index) => this.bars.setColorAt(index, tint.set(tones[cell.tone]).offsetHSL(0, 0, ((index * 7) % 5 - 2) * 0.006)));
    this.book.add(this.bars);
    this.book.rotation.y = 0.05;

    const fountain = pen();
    fountain.rotation.set(Math.PI / 2, 0, -1.38);
    fountain.position.set(-2.2, 0.17, -4.35);
    const stamp = rubberStamp();
    stamp.position.set(3.5, 0, -4.4);
    stamp.rotation.y = -0.35;
    this.scene.add(this.book, fountain, stamp);

    this.matrix = new Matrix4();
    this.open = 0;
    this.grown = 0;
    this.active = -1;
    this.lean = 0;
  }

  setTheme(theme) {
    const night = theme === "gelap";
    this.light({ sun: night ? 1.7 : 2.7, sky: night ? 0.5 : 0.95, env: night ? 0.2 : 0.32 });
    this.ground.material.opacity = night ? 0.7 : 0.55;
  }

  // Baris yang sedang ditunjuk di daftar; -1 berarti tidak ada.
  highlight(row) { this.active = row; this.wake?.(); }

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    const scale = Math.min(box.width / 10.7, box.height / 7.9);
    const distance = height / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    const pitch = 0.98;
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.5, distance - 16);
    this.camera.far = distance + 40;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    this.camera.position.set(0, Math.sin(pitch) * distance, Math.cos(pitch) * distance - 0.6);
    this.camera.lookAt(0, 0, -0.6);
  }

  update({ step, time, calm, pointer, travel }) {
    if (calm) { this.open = 1; this.grown = 1; } else {
      if (travel > 0.3) this.open = Math.min(1, this.open + step / 1.5);
      if (this.open > 0.86) this.grown = Math.min(1, this.grown + step / 1.8);
    }
    this.hinge.rotation.z = -(1 - smooth(this.open)) * Math.PI * 0.985;
    this.lean = damp(this.lean, pointer.active && !calm ? clamp(pointer.x, -1, 1) : 0, 3, step);
    this.book.rotation.y = 0.05 + this.lean * 0.05;

    // Sel baru ada setelah halaman kiri terbuka.
    this.bars.visible = this.open > 0.86;
    this.cells.forEach((cell, index) => {
      let height = this.active < 0 ? 0.36 : cell.row === this.active ? 0.47 : 0.14;
      if (cell.live && !calm) height += Math.sin(time * 3.2) * 0.07 - 0.05;
      const shown = clamp(this.grown * 2.2 - (cell.order / 24) * 0.8 - cell.row * 0.13);
      const target = shown > 0 ? height : -0.1;
      if (calm) cell.y = target; else {
        cell.velocity += (target - cell.y) * 190 * step;
        cell.velocity *= Math.exp(-14 * step);
        cell.y += cell.velocity * step;
      }
      const base = rise(Math.abs(cell.x));
      this.bars.setMatrixAt(index, this.matrix.makeTranslation(cell.x, base + cell.y - CELL / 2, cell.z));
    });
    this.bars.instanceMatrix.needsUpdate = true;
  }

  dispose() { disposeScene(this.scene); }
}
