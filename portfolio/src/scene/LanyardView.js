import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, Path, PerspectiveCamera, Plane, Quaternion, Raycaster,
  RepeatWrapping, Scene, Shape, ShapeGeometry, TorusGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { QR } from "../data/qr.js";
import { Moon } from "./space/moon.js";
import { Sky } from "./space/sky.js";
import { addSun, canvasTexture, clamp, damp, disposeScene, FONT, FONT_THIN } from "./shared.js";

/*
 * Kartu nama melayang di depan Bulan, tertahan tali lanyard dari atas layar. Tali memakai simulasi verlet: titik-titik yang saling
 * terikat jarak, dan kartu adalah ruas terakhirnya. Kartu bisa ditarik, diayun, dan dibalik.
 */
const LINKS = 13;
const LINK = 0.33;
const CARD = { width: 2.3, height: 3.45, gap: 0.42, thick: 0.05, radius: 0.14 };
const TAIL = CARD.gap + CARD.height;
const PEG = new Vector3(0, 4.45, 0.42); // di luar tepi atas layar
const SUN = [-0.72, 0.42, 0.56];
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
  context.fillStyle = "#f4f4f2";
  context.fillRect(0, 0, W, H);
  // Latar foto studio: abu kebiruan, lebih terang di belakang kepala.
  const wall = context.createRadialGradient(W / 2, 460, 60, W / 2, 560, 820);
  wall.addColorStop(0, "#dfe5ea");
  wall.addColorStop(1, "#8f9dab");
  context.fillStyle = wall;
  context.fillRect(0, 0, W, 1070);
  if (photo) {
    const width = 740;
    const height = width * (photo.height / photo.width);
    context.save();
    context.beginPath();
    context.rect(0, 0, W, 1070);
    context.clip();
    context.drawImage(photo, (W - width) / 2, 190, width, height);
    context.restore();
  }
  spaced(context, "Fajar", 66, 1262, `190px ${FONT_THIN}`, "#12161f");
  spaced(context, "Muhammad Istiqlal Fajar Sya'bani", 72, 1362, `560 49px ${FONT}`, "#12161f");
  spaced(context, "Programmer, mahasiswa akuntansi", 72, 1436, `420 47px ${FONT}`, "#4c5563");
}

function paintBack(context) {
  context.fillStyle = "#10151f";
  context.fillRect(0, 0, W, H);
  spaced(context, "Freelance?", 66, 400, `164px ${FONT_THIN}`, "#f4f1ea");
  spaced(context, "Paruh waktu? Boleh.", 72, 496, `420 66px ${FONT}`, "#c9ced8");

  const modules = QR.profil;
  const size = 600;
  const cell = size / (modules.length + 6);
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.roundRect(72, 610, size, size, 18);
  context.fill();
  context.fillStyle = "#10151f";
  modules.forEach((row, y) => [...row].forEach((bit, x) => {
    if (bit === "1") context.fillRect(72 + (x + 3) * cell, 610 + (y + 3) * cell, cell + 0.6, cell + 0.6);
  }));
  spaced(context, "github.com/beliviu", 72, 1310, `560 56px ${FONT}`, "#f4f1ea");
  spaced(context, "Universitas Tazkia, S1 Akuntansi", 72, 1394, `420 46px ${FONT}`, "#aab2c0");
  spaced(context, "SMKN 1 Cibinong, RPL", 72, 1454, `420 46px ${FONT}`, "#aab2c0");
}

// Pita tenun biru tua: benang silang halus, jahitan di dua tepi.
function strapTexture() {
  const texture = canvasTexture(128, 1024, (context, width, height) => {
    context.fillStyle = "#1c2c50";
    context.fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 4) for (let x = (y / 4) % 2 ? 0 : 4; x < width; x += 8) {
      context.fillStyle = "rgb(255 255 255 / 7%)";
      context.fillRect(x, y, 4, 2);
    }
    context.fillStyle = "rgb(0 0 0 / 28%)";
    context.fillRect(0, 0, 8, height);
    context.fillRect(width - 8, 0, 8, height);
    context.translate(width / 2, height / 2);
    context.rotate(Math.PI / 2);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `62px ${FONT_THIN}`;
    context.fillStyle = "#e9ebf0";
    for (let i = -1; i < 2; i += 2) context.fillText("Fajar", (i * height) / 4, 3);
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
    addSun(this.scene, { from: SUN, power: 4.4, bounds: 6, env: 0.9 });
    this.sky = new Sky(this.scene, { milky: [1.02, 0.1, 74], band: 0.3, stars: 0.7 });
    this.moon = new Moon({ sun: SUN });
    this.scene.add(this.moon.mesh);
    this.ready = Promise.all([this.sky.ready, this.moon.ready.then((maps) => maps.forEach((map) => this.upload?.(map)))]);
    this.turning = new Vector2();

    const metal = new MeshStandardMaterial({ color: "#c9ced4", roughness: 0.28, metalness: 1 });
    const strapMaterial = new MeshStandardMaterial({ map: strapTexture(), roughness: 0.82, side: DoubleSide });
    this.straps = [new Strap(strapMaterial, -1), new Strap(strapMaterial, 1)];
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
      new MeshStandardMaterial({ color: "#e8eaec", roughness: 0.4 }),
    );
    body.position.z = -thick / 2;
    const plastic = { color: "#ffffff", roughness: 0.55, clearcoat: 0.8, clearcoatRoughness: 0.16 };
    const front = new Mesh(faceGeometry(shape), new MeshPhysicalMaterial({ ...plastic, map: canvasTexture(W, H, (context) => paintFront(context)) }));
    front.position.z = thick / 2 + 0.002;
    const back = new Mesh(faceGeometry(shape), new MeshPhysicalMaterial({ ...plastic, map: canvasTexture(W, H, paintBack) }));
    back.rotation.y = Math.PI;
    back.position.z = -thick / 2 - 0.002;
    this.card.add(body, front, back);

    for (const mesh of [crimp, swivel, ring, body, front, back]) { mesh.castShadow = true; mesh.receiveShadow = true; }
    this.scene.add(...this.straps.map((strap) => strap.mesh), this.clip, this.card);

    const image = new Image();
    this.clock = 0;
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
    this.camera.position.set(0, 0.1, distance);
    this.camera.lookAt(0, 0.1, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.sky.resize(width, height, 46);
    // Bulan di belakang kartu, sisi gelapnya menghadap ke tulisan.
    const tall = width / height < 0.9;
    if (tall) this.moon.place(width, height, width * 0.6, box.y + box.height * 0.53, width * 0.5);
    else this.moon.place(width, height, box.x + box.width * 0.72, height * 0.53, Math.min(height * 0.43, width * 0.29));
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
      this.points[i].now.z = Math.max(this.points[i].now.z, -0.6);
    }

    const goal = (this.flipped ? Math.PI : 0) + (calm ? 0 : Math.sin(this.clock * 0.37) * 0.2);
    this.yawSpeed += ((goal - this.yaw) * (calm ? 34 : 13) - this.yawSpeed * (calm ? 14 : 2.6)) * STEP;
    this.yaw += this.yawSpeed * STEP;
  }

  update({ step, time, calm, pointer, here, pan }) {
    this.clock = calm ? 0 : time % 3600;
    this.sky.look(this.camera.quaternion);
    // Bulan bergoyang tipis mengikuti kursor, seperti librasi.
    const lean = pointer.active && !calm;
    this.turning.x = damp(this.turning.x, (lean ? pointer.x * 0.07 : 0) + Math.sin(this.clock * 0.05) * 0.05, 1.4, step);
    this.turning.y = damp(this.turning.y, lean ? pointer.y * 0.04 : 0, 1.4, step);
    this.moon.uniforms.u_turn.value.copy(this.turning);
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

  dispose() { this.sky.dispose(); disposeScene(this.scene); }
}
