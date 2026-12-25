import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Path, PerspectiveCamera, Plane, Quaternion, Raycaster,
  RepeatWrapping, Scene, Shape, ShapeGeometry, TorusGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { QR } from "../data/qr.js";
import { Backdrop } from "./space/backdrop.js";
import { porthole } from "./space/station.js";
import { addLights, canvasTexture, clamp, disposeScene, FONT, FONT_SIGN } from "./shared.js";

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
const HOLE = { x: 0, y: -1.25, radius: 2.95 };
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

function dawn(context, height) {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#33277a");
  sky.addColorStop(0.5, "#e0637c");
  sky.addColorStop(1, "#ffb65c");
  context.fillStyle = sky;
  context.fillRect(0, 0, W, height);
}

function paintFront(context, photo) {
  context.fillStyle = "#fff8ec";
  context.fillRect(0, 0, W, H);
  // Foto berdiri di depan langit subuh, dengan matahari tepat di belakang kepala.
  dawn(context, 1060);
  context.fillStyle = "#ffe2a0";
  context.beginPath();
  context.arc(W / 2, 560, 370, 0, 7);
  context.fill();
  if (photo) {
    const width = 730;
    const height = width * (photo.height / photo.width);
    context.save();
    context.beginPath();
    context.rect(0, 0, W, 1060);
    context.clip();
    context.drawImage(photo, (W - width) / 2, 190, width, height);
    context.restore();
  }
  spaced(context, "Fajar", 64, 1270, `228px ${FONT_SIGN}`, "#2a1650");
  spaced(context, "Muhammad Istiqlal Fajar Sya'bani", 72, 1366, `650 49px ${FONT}`, "#2a1650");
  spaced(context, "Programmer, mahasiswa akuntansi", 72, 1438, `500 49px ${FONT}`, "#5b4a78");
}

function paintBack(context) {
  context.fillStyle = "#2a1650";
  context.fillRect(0, 0, W, H);
  spaced(context, "Freelance?", 64, 400, `158px ${FONT_SIGN}`, "#ffc25e");
  spaced(context, "Paruh waktu? Boleh.", 72, 500, `600 70px ${FONT}`, "#fff3e0");

  const modules = QR.profil;
  const size = 600;
  const cell = size / (modules.length + 6);
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.roundRect(72, 610, size, size, 26);
  context.fill();
  context.fillStyle = "#2a1650";
  modules.forEach((row, y) => [...row].forEach((bit, x) => {
    if (bit === "1") context.fillRect(72 + (x + 3) * cell, 610 + (y + 3) * cell, cell + 0.6, cell + 0.6);
  }));
  spaced(context, "github.com/beliviu", 72, 1310, `650 58px ${FONT}`, "#fff3e0");
  spaced(context, "Universitas Tazkia, S1 Akuntansi", 72, 1394, `500 46px ${FONT}`, "#cdbdf0");
  spaced(context, "SMKN 1 Cibinong, RPL", 72, 1454, `500 46px ${FONT}`, "#cdbdf0");
}

function strapTexture() {
  const texture = canvasTexture(128, 1024, (context, width, height) => {
    context.fillStyle = "#e23d2b";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "rgb(0 0 0 / 16%)";
    context.fillRect(0, 0, 9, height);
    context.fillRect(width - 9, 0, 9, height);
    for (let y = 0; y < height; y += 6) { context.fillStyle = "rgb(255 255 255 / 5%)"; context.fillRect(0, y, width, 2); }
    context.translate(width / 2, height / 2);
    context.rotate(Math.PI / 2);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `76px ${FONT_SIGN}`;
    context.fillStyle = "#ffd98f";
    for (let i = -1.5; i < 2; i += 1) context.fillText("fajar", (i * height) / 4, 4);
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
    this.anchor = ".lanyard-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(24, 1, 1, 60);
    addLights(this.scene, { position: [-4.5, 6.5, 9], bounds: 9, mapSize: 1024 })({ sun: 2.1, sky: 1.05, env: 0.34 });
    this.wall = porthole({ z: WALL, center: HOLE, radius: HOLE.radius });
    this.backdrop = new Backdrop({
      kind: 0, lod: -0.3, spin: 1.1, deep: ["#0a0722"], nebA: ["#4a37b4", 0.42], nebB: ["#d65a96", 0.22], air: ["#4a9dff", 1], dusk: ["#ff8a4a", 1.2], sunCol: ["#fff4e4", 1.6],
    });
    this.backdrop.uniforms.u_sunDir.value.set(-0.72, 0.5, 0.2).normalize();
    this.scene.add(this.backdrop.mesh);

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
    loop.material.color.set("#e23d2b");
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
    this.clock = 0;
    this.span = 10;
    image.onload = () => {
      const old = front.material.map;
      front.material.map = canvasTexture(W, H, (context) => paintFront(context, image));
      old.dispose();
      this.upload?.(front.material.map);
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

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * 2;
    const scale = Math.min(box.height / 8.1, box.width / 3.1); // piksel per satuan
    const distance = height / scale / half;
    this.camera.aspect = width / height;
    this.camera.far = distance + 20;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    // Puncak kotak sejajar dengan paku, jadi tali selalu mulai dari sana.
    this.camera.position.set(0, 0.1, distance);
    this.camera.lookAt(0, 0.1, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.span = width / scale;
    // Planet mengintip dari bawah jendela, ukurannya mengikuti jendelanya.
    const at = new Vector3(HOLE.x, HOLE.y, WALL).project(this.camera);
    const hole = HOLE.radius * scale;
    this.backdrop.place(this.camera, height, at.x / 2 + 0.5 + (hole * 0.5) / width, 0.5 - at.y / 2 + (hole * 1.45) / height, hole * 1.75);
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
    const drag = calm ? 0.96 : 0.994;
    this.points.forEach((point, index) => {
      if (index === 0) return;
      const { now, before } = point;
      const vx = (now.x - before.x) * drag;
      const vy = (now.y - before.y) * drag;
      const vz = (now.z - before.z) * drag;
      before.copy(now);
      now.x += vx;
      now.y += vy - (3.4 + Math.sin(this.clock * 0.6) * 1.6) * STEP * STEP;
      now.x += Math.sin(this.clock * 0.5 + index * 0.3) * 0.42 * STEP * STEP;
      now.z += vz + ((PEG.z - now.z) * 3 + Math.sin(this.clock * 0.43 + index * 0.25) * 0.5) * STEP * STEP;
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

    const goal = (this.flipped ? Math.PI : 0) + (calm ? 0 : Math.sin(this.clock * 0.37) * 0.2);
    this.yawSpeed += ((goal - this.yaw) * (calm ? 34 : 13) - this.yawSpeed * (calm ? 14 : 2.6)) * STEP;
    this.yaw += this.yawSpeed * STEP;
  }

  update({ step, time, calm, pointer, here, pan }) {
    this.clock = calm ? 0 : time % 3600;
    this.backdrop.uniforms.u_time.value = this.clock;
    this.backdrop.uniforms.u_spin.value = 1.1 - this.clock * 0.006;
    this.camera.position.x = -pan * this.span * 0.12;
    if (!this.started && ((here && Math.abs(pan) < 0.5) || calm)) {
      this.started = true;
      if (!calm) {
        // Kartu masuk melayang dari samping, lalu ditahan talinya.
        this.points.forEach((point, index) => {
          if (!index) return;
          point.now.set(PEG.x + Math.sin(index * 0.42) * 1.1, PEG.y - index * 0.24 - (index > LINKS ? TAIL * 0.8 : 0), PEG.z + 0.15);
          point.before.copy(point.now);
          point.before.x += 0.011;
        });
        this.yaw = -2.2;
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

  dispose() { this.backdrop.dispose(); disposeScene(this.scene); }
}
