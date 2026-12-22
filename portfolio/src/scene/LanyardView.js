import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Path, PerspectiveCamera, Plane, PlaneGeometry, Quaternion, Raycaster,
  RepeatWrapping, Scene, ShadowMaterial, Shape, ShapeGeometry, TorusGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { QR } from "../data/qr.js";
import { addLights, canvasTexture, clamp, disposeScene, FONT, PALETTE } from "./shared.js";

/*
 * Kartu pegawai di tali lanyard. Tali memakai simulasi verlet: titik-titik yang saling terikat jarak,
 * dan kartu adalah ruas terakhirnya. Kartu bisa ditarik, diayun, dan dibalik.
 */
const LINKS = 11;
const LINK = 0.33;
const CARD = { width: 2.3, height: 3.45, gap: 0.42, thick: 0.05, radius: 0.14 };
const TAIL = CARD.gap + CARD.height;
const PEG = new Vector3(0, 3.72, 0.42);
const WALL = -0.12;
const STEP = 1 / 120;

function cardShape() {
  const { width, height, radius } = CARD;
  const x = -width / 2;
  const y = -height / 2;
  const shape = new Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.absarc(x + width - radius, y + radius, radius, -Math.PI / 2, 0);
  shape.lineTo(x + width, y + height - radius);
  shape.absarc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2);
  shape.lineTo(x + radius, y + height);
  shape.absarc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI);
  shape.lineTo(x, y + radius);
  shape.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5);
  const slot = new Path();
  const top = height / 2 - 0.17;
  slot.moveTo(-0.2, top - 0.055);
  slot.absarc(-0.2, top, 0.055, -Math.PI / 2, Math.PI / 2, true);
  slot.absarc(0.2, top, 0.055, Math.PI / 2, -Math.PI / 2, true);
  slot.lineTo(-0.2, top - 0.055);
  shape.holes.push(slot);
  return shape;
}

function faceGeometry(shape) {
  const geometry = new ShapeGeometry(shape, 10);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / CARD.width + 0.5, position.getY(i) / CARD.height + 0.5);
  }
  return geometry;
}

const W = 1024;
const H = 1536;

function spaced(context, text, x, y, font, color) {
  context.font = font;
  context.fillStyle = color;
  context.fillText(text, x, y);
}

function paintFront(context, photo) {
  context.fillStyle = "#fbfbf8";
  context.fillRect(0, 0, W, H);
  context.fillStyle = "#1c3fd0";
  context.fillRect(0, 0, W, 250);
  context.fillStyle = "#ffffff";
  context.fillRect(70, 148, 92, 22);
  context.fillRect(70, 184, 92, 22);
  spaced(context, "Kode = Akuntansi", 188, 200, `700 54px ${FONT}`, "#ffffff");

  context.fillStyle = "#d3301d";
  context.fillRect(70, 310, W - 140, 760);
  if (photo) {
    const width = 720;
    const height = width * (photo.height / photo.width);
    context.save();
    context.beginPath();
    context.rect(70, 310, W - 140, 760);
    context.clip();
    context.drawImage(photo, (W - width) / 2, 330, width, height);
    context.restore();
  }
  context.fontStretch = "expanded";
  spaced(context, "Fajar Sya'bani", 66, 1200, `800 116px ${FONT}`, "#121a16");
  context.fontStretch = "normal";
  spaced(context, "Programmer, mahasiswa akuntansi", 70, 1284, `600 53px ${FONT}`, "#2f3a34");
  // Baris sel di bawah: "=" yang sama dengan halaman depan.
  for (let i = 0; i < 14; i += 1) {
    context.fillStyle = i < 7 ? "#1c3fd0" : "#d3301d";
    context.beginPath();
    context.roundRect(70 + i * 63.5, 1370, 54, 74, 12);
    context.fill();
  }
}

function paintBack(context) {
  context.fillStyle = "#1733b4";
  context.fillRect(0, 0, W, H);
  spaced(context, "Terbuka untuk", 70, 330, `500 58px ${FONT}`, "#d4dcff");
  context.fontStretch = "expanded";
  spaced(context, "Freelance &", 66, 446, `800 112px ${FONT}`, "#ffffff");
  spaced(context, "paruh waktu", 66, 562, `800 112px ${FONT}`, "#ffffff");
  context.fontStretch = "normal";

  const modules = QR.profil;
  const size = 560;
  const cell = size / (modules.length + 6);
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.roundRect(70, 660, size, size, 26);
  context.fill();
  context.fillStyle = "#121a16";
  modules.forEach((row, y) => [...row].forEach((bit, x) => {
    if (bit === "1") context.fillRect(70 + (x + 3) * cell, 660 + (y + 3) * cell, cell + 0.6, cell + 0.6);
  }));
  spaced(context, "github.com/beliviu", 70, 1300, `650 58px ${FONT}`, "#ffffff");
  spaced(context, "Universitas Tazkia, S1 Akuntansi", 70, 1384, `500 46px ${FONT}`, "#d4dcff");
  spaced(context, "SMKN 1 Cibinong, RPL", 70, 1444, `500 46px ${FONT}`, "#d4dcff");
}

function strapTexture() {
  const texture = canvasTexture(128, 1024, (context, width, height) => {
    context.fillStyle = "#dc3420";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "rgb(0 0 0 / 16%)";
    context.fillRect(0, 0, 9, height);
    context.fillRect(width - 9, 0, 9, height);
    for (let y = 0; y < height; y += 6) { context.fillStyle = "rgb(255 255 255 / 5%)"; context.fillRect(0, y, width, 2); }
    context.translate(width / 2, height / 2);
    context.rotate(Math.PI / 2);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `750 62px ${FONT}`;
    context.fillStyle = "#ffffff";
    context.fillText("debit = kredit", -height / 4, 4);
    context.fillText("debit = kredit", height / 4, 4);
  });
  texture.wrapT = RepeatWrapping;
  return texture;
}

class Strap {
  constructor(material, side) {
    this.side = side;
    const rows = LINKS * 3 + 1;
    this.rows = rows;
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute("position", new BufferAttribute(new Float32Array(rows * 6), 3));
    const uv = new Float32Array(rows * 4);
    const index = [];
    for (let i = 0; i < rows; i += 1) {
      const v = 1 - (i / (rows - 1)) * 1.55 + (side > 0 ? 0 : 0.25);
      uv.set([0, v, 1, v], i * 4);
      if (i < rows - 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    this.geometry.setAttribute("uv", new BufferAttribute(uv, 2));
    this.geometry.setIndex(index);
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.point = new Vector3();
    this.across = new Vector3();
  }

  update(curve, right, forward) {
    const { position } = this.geometry.attributes;
    for (let i = 0; i < this.rows; i += 1) {
      const t = i / (this.rows - 1);
      curve(t, this.point);
      // Di paku, tali tegak ke tembok; turun ke bawah ia berputar menghadap depan.
      const turn = Math.min(1, t * 2.4);
      const ease = turn * turn * (3 - 2 * turn);
      const spread = 0.115 * (1 - t) + Math.sin(t * Math.PI) * 0.17;
      this.point.addScaledVector(right, this.side * spread);
      this.point.addScaledVector(forward, this.side * 0.02 * t);
      this.across.copy(forward).multiplyScalar(this.side * (1 - ease)).addScaledVector(right, ease).normalize().multiplyScalar(0.15);
      position.setXYZ(i * 2, this.point.x - this.across.x, this.point.y - this.across.y, this.point.z - this.across.z);
      position.setXYZ(i * 2 + 1, this.point.x + this.across.x, this.point.y + this.across.y, this.point.z + this.across.z);
    }
    position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

export class LanyardView {
  constructor({ photo }) {
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(24, 1, 1, 60);
    this.light = addLights(this.scene, { position: [-4.5, 6.5, 9], bounds: 6.5, mapSize: 1024 });
    this.wall = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: "#04120c", opacity: 0.4 }));
    this.wall.position.z = WALL;
    this.wall.receiveShadow = true;

    const metal = new MeshStandardMaterial({ color: "#d9dedb", roughness: 0.24, metalness: 0.9 });
    this.metal = metal;
    const peg = new Mesh(new CylinderGeometry(0.1, 0.1, 0.72, 24), metal);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(0, PEG.y - 0.02, 0.24);
    const stop = new Mesh(new CylinderGeometry(0.17, 0.17, 0.07, 32), metal);
    stop.rotation.x = Math.PI / 2;
    stop.position.set(0, PEG.y - 0.02, 0.62);

    const strapMaterial = new MeshStandardMaterial({ map: strapTexture(), roughness: 0.78, side: DoubleSide });
    this.straps = [new Strap(strapMaterial, -1), new Strap(strapMaterial, 1)];
    const loop = new Mesh(new CylinderGeometry(0.115, 0.115, 0.3, 24, 1, true, -Math.PI / 2, Math.PI), strapMaterial.clone());
    loop.material.map = null;
    loop.material.color.set("#dc3420");
    loop.rotation.x = -Math.PI / 2;
    loop.position.copy(PEG);

    this.clip = new Group();
    const crimp = new Mesh(new RoundedBoxGeometry(0.4, 0.2, 0.12, 3, 0.03), metal);
    const swivel = new Mesh(new CylinderGeometry(0.05, 0.05, 0.12, 16), metal);
    swivel.position.y = -0.15;
    const ring = new Mesh(new TorusGeometry(0.17, 0.034, 12, 36), metal);
    ring.scale.set(0.8, 1.25, 1);
    ring.position.y = -0.38;
    this.clip.add(crimp, swivel, ring);

    this.card = new Group();
    const shape = cardShape();
    const { thick } = CARD;
    const body = new Mesh(
      new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 10 }),
      new MeshStandardMaterial({ color: "#eef1ec", roughness: 0.4 }),
    );
    body.position.z = -thick / 2;
    // Sedikit digelapkan: cahaya dan pantulan plastiknya mengembalikan warna foto ke aslinya.
    const plastic = { color: "#dcdcdc", roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.2 };
    const front = new Mesh(faceGeometry(shape), new MeshPhysicalMaterial({ ...plastic, map: canvasTexture(W, H, (context) => paintFront(context)) }));
    front.position.z = thick / 2 + 0.002;
    const back = new Mesh(faceGeometry(shape), new MeshPhysicalMaterial({ ...plastic, map: canvasTexture(W, H, paintBack) }));
    back.rotation.y = Math.PI;
    back.position.z = -thick / 2 - 0.002;
    this.card.add(body, front, back);

    for (const mesh of [peg, stop, loop, crimp, swivel, ring, body]) { mesh.castShadow = true; mesh.receiveShadow = true; }
    this.scene.add(this.wall, peg, stop, loop, ...this.straps.map((strap) => strap.mesh), this.clip, this.card);

    const image = new Image();
    image.onload = () => {
      const old = front.material.map;
      front.material.map = canvasTexture(W, H, (context) => paintFront(context, image));
      old.dispose();
      this.wake?.();
    };
    image.src = photo;

    // Titik tali: 0 di paku, LINKS di klip, terakhir di dasar kartu.
    this.points = [];
    for (let i = 0; i <= LINKS + 1; i += 1) {
      const y = PEG.y - Math.min(i, LINKS) * LINK - (i > LINKS ? TAIL : 0);
      const now = new Vector3(PEG.x, y, PEG.z);
      this.points.push({ now, before: now.clone() });
    }
    this.yaw = 0;
    this.yawSpeed = 0;
    this.flipped = false;
    this.started = false;
    this.rest = 0;
    this.grabbed = null;
    this.target = new Vector3();
    this.raycaster = new Raycaster();
    this.plane = new Plane(new Vector3(0, 0, 1), -0.75);
    this.hand = new Vector3();
    this.last = new Vector3();
    this.matrix = new Matrix4();
    this.turn = new Quaternion();
  }

  setTheme(theme) {
    const palette = PALETTE[theme];
    this.light({ ...palette, sun: theme === "gelap" ? 1.6 : 2, sky: theme === "gelap" ? 0.65 : 0.85, env: 0.32 });
    this.wall.material.opacity = theme === "gelap" ? 0.6 : 0.42;
  }

  resize(width, height) {
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * 2;
    const distance = Math.max(8.6 / half, 3.5 / (half * (width / height)));
    this.camera.aspect = width / height;
    this.camera.position.set(0, 0, distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  project(x, y, into) {
    this.raycaster.setFromCamera(new Vector2(x, y), this.camera);
    return this.raycaster.ray.intersectPlane(this.plane, into);
  }

  hits(x, y) {
    this.raycaster.setFromCamera(new Vector2(x, y), this.camera);
    return this.raycaster.intersectObject(this.card, true).length > 0;
  }

  grab(x, y) {
    if (!this.hits(x, y) || !this.project(x, y, this.target)) return false;
    const clip = this.points[LINKS].now;
    const tail = this.points[LINKS + 1].now;
    const along = clamp(this.target.clone().sub(clip).dot(tail.clone().sub(clip)) / (TAIL * TAIL), 0.12, 1);
    const grip = clip.clone().lerp(tail, along);
    this.grabbed = { along, offset: grip.sub(this.target).setZ(0) };
    this.wake();
    return true;
  }

  move(x, y) {
    if (!this.grabbed || !this.project(x, y, this.target)) return;
    this.target.y = Math.min(this.target.y, PEG.y - 1.6);
    this.wake();
  }

  drop() { this.grabbed = null; this.wake?.(); }

  flip() {
    this.flipped = !this.flipped;
    this.yawSpeed += this.flipped ? 5 : -5;
    this.wake?.();
    return this.flipped;
  }

  simulate(calm) {
    const drag = calm ? 0.96 : 0.9935;
    this.points.forEach((point, index) => {
      if (index === 0) return;
      const { now, before } = point;
      const vx = (now.x - before.x) * drag;
      const vy = (now.y - before.y) * drag;
      const vz = (now.z - before.z) * drag;
      before.copy(now);
      now.x += vx;
      now.y += vy - 26 * STEP * STEP;
      now.z += vz + (PEG.z - now.z) * 5 * STEP * STEP;
    });

    if (this.grabbed) {
      const { along, offset } = this.grabbed;
      const clip = this.points[LINKS].now;
      const tail = this.points[LINKS + 1].now;
      const weight = (1 - along) ** 2 + along ** 2;
      const pull = this.target.clone().add(offset).sub(clip.clone().lerp(tail, along)).multiplyScalar(0.22 / weight);
      clip.addScaledVector(pull, 1 - along);
      tail.addScaledVector(pull, along);
    }

    for (let pass = 0; pass < 26; pass += 1) {
      for (let i = 0; i <= LINKS; i += 1) {
        const a = this.points[i].now;
        const b = this.points[i + 1].now;
        const length = i === LINKS ? TAIL : LINK;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const distance = Math.hypot(dx, dy, dz) || 1e-6;
        // Tali boleh mengendur, kartu tidak boleh berubah panjang.
        if (i < LINKS && distance < length) continue;
        const heavyA = i === 0 ? 0 : i >= LINKS ? 0.5 : 1;
        const heavyB = i >= LINKS - 1 ? 0.12 : 1;
        const share = (distance - length) / distance / (heavyA + heavyB);
        a.set(a.x + dx * share * heavyA, a.y + dy * share * heavyA, a.z + dz * share * heavyA);
        b.set(b.x - dx * share * heavyB, b.y - dy * share * heavyB, b.z - dz * share * heavyB);
      }
    }
    for (let i = 1; i < this.points.length; i += 1) {
      this.points[i].now.z = Math.max(this.points[i].now.z, WALL + 0.24);
    }

    const goal = this.flipped ? Math.PI : 0;
    this.yawSpeed += ((goal - this.yaw) * 34 - this.yawSpeed * (calm ? 14 : 3.4)) * STEP;
    this.yaw += this.yawSpeed * STEP;
  }

  update({ step, calm, pointer, travel }) {
    if (!this.started && (travel > 0.3 || calm)) {
      this.started = true;
      if (!calm) {
        // Kartu dijatuhkan dari atas, lalu tali menahannya.
        this.points.forEach((point, index) => {
          if (!index) return;
          point.now.set(PEG.x + index * 0.07, PEG.y + 2.2 - index * 0.06 - (index > LINKS ? TAIL : 0), PEG.z + 0.1);
          point.before.copy(point.now);
          point.before.x -= 0.012;
        });
        this.yaw = -2.4;
      }
    }

    if (this.started) {
      this.rest = Math.min(this.rest + step, 0.05);
      while (this.rest >= STEP) { this.simulate(calm); this.rest -= STEP; }
    }

    // Kursor yang lewat memberi angin kecil.
    if (pointer.inside && !this.grabbed && !calm && this.project(pointer.x, pointer.y, this.hand)) {
      const push = clamp((this.hand.x - this.last.x) * 0.02, -0.006, 0.006);
      const tail = this.points[LINKS + 1];
      const near = Math.exp(-(((this.hand.x - tail.now.x) / 1.7) ** 2)) * (this.hand.y < 1.4 ? 1 : 0);
      tail.now.x += push * near;
      this.yawSpeed += push * near * 45;
      this.last.copy(this.hand);
    }

    this.pose();
  }

  pose() {
    const clip = this.points[LINKS].now;
    const tail = this.points[LINKS + 1].now;
    const up = clip.clone().sub(tail).normalize();
    const front = new Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize();
    const right = new Vector3().crossVectors(up, front);
    this.matrix.makeBasis(right, up, front);
    this.clip.quaternion.setFromRotationMatrix(this.matrix);
    this.clip.position.copy(clip).addScaledVector(up, 0.02);
    this.turn.setFromAxisAngle(up, this.yaw);
    this.card.quaternion.copy(this.clip.quaternion).premultiply(this.turn);
    this.card.position.copy(clip).addScaledVector(up, -(CARD.gap + CARD.height / 2 - 0.02));
    // Klip ikut sedikit berputar bersama kartu.
    this.clip.quaternion.premultiply(this.turn.setFromAxisAngle(up, clamp(this.yaw, -0.5, 0.5) * 0.4));

    const curve = (t, into) => {
      const at = t * LINKS;
      const index = Math.min(LINKS - 1, Math.floor(at));
      const k = at - index;
      const p = (offset) => this.points[clamp(index + offset, 0, LINKS)].now;
      const [a, b, c, d] = [p(-1), p(0), p(1), p(2)];
      for (const axis of ["x", "y", "z"]) {
        into[axis] = 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * k + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * k * k
          + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * k * k * k);
      }
    };
    this.straps.forEach((strap) => strap.update(curve, new Vector3(1, 0, 0), new Vector3(0, 0, 1)));
  }

  dispose() { disposeScene(this.scene); }
}
