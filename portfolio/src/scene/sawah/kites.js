import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial,
  SRGBColorSpace, Vector3,
} from "three";
import { damp, FONT_SIGN } from "../shared.js";
import { groundY } from "./terrain.js";

/* Layang-layang, satu untuk tiap babak perjalanan. */
const CORNERS = [[0, 1.12], [0.92, 0.3], [0, -1.12], [-0.92, 0.3]];
const TAIL = 16;
const STRING = 26;

function paper({ label, color, ink }, index) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 620;
  const c = canvas.getContext("2d");
  const at = ([x, y]) => [256 + x * 270, 310 - y * 270];
  c.beginPath();
  CORNERS.forEach((corner, i) => c[i ? "lineTo" : "moveTo"](...at(corner)));
  c.closePath();
  c.clip();
  c.fillStyle = color;
  c.fillRect(0, 0, 512, 620);
  c.fillStyle = ink;
  // Motif berbeda di tiap layangan, semuanya bentuk sederhana seperti potongan kertas minyak.
  if (index === 0) { c.beginPath(); c.moveTo(0, 230); c.lineTo(256, 0); c.lineTo(512, 230); c.lineTo(256, 150); c.fill(); }
  if (index === 1) { for (let i = 0; i < 12; i += 1) { c.beginPath(); c.moveTo(256, 612); c.arc(256, 612, 330, -Math.PI + (i * Math.PI) / 6, -Math.PI + ((i + 0.5) * Math.PI) / 6); c.fill(); } }
  if (index === 2) { c.fillRect(0, 0, 256, 232); c.fillRect(256, 340, 256, 300); }
  if (index === 3) { c.beginPath(); c.arc(256, 640, 230, 0, 7); c.fill(); c.beginPath(); c.arc(256, -30, 170, 0, 7); c.fill(); }
  c.font = `150px ${FONT_SIGN}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 26;
  c.lineJoin = "round";
  c.strokeStyle = color;
  c.strokeText(label, 250, 285);
  c.fillStyle = ink;
  c.fillText(label, 250, 285);
  c.strokeStyle = "rgb(60 34 14 / 65%)";
  c.lineWidth = 7;
  c.beginPath(); c.moveTo(...at(CORNERS[0])); c.lineTo(...at(CORNERS[2])); c.moveTo(...at(CORNERS[3])); c.quadraticCurveTo(256, 190, ...at(CORNERS[1])); c.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function sheet() {
  // Permukaan sedikit melengkung ke belakang seperti layangan yang menahan angin.
  const position = [];
  const uv = [];
  const index = [];
  const grid = 10;
  for (let j = 0; j <= grid; j += 1) for (let i = 0; i <= grid; i += 1) {
    const v = j / grid;
    const y = 1.12 - v * 2.24;
    const half = y > 0.3 ? (0.92 * (1.12 - y)) / 0.82 : (0.92 * (y + 1.12)) / 1.42;
    const x = (i / grid) * 2 * half - half;
    position.push(x, y, -0.34 * x * x);
    uv.push((256 + x * 270) / 512, 1 - (310 - y * 270) / 620);
    if (i < grid && j < grid) { const a = j * (grid + 1) + i; index.push(a, a + grid + 1, a + 1, a + 1, a + grid + 1, a + grid + 2); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  return geometry;
}

export class Kites {
  constructor(items, view) {
    this.view = view;
    this.group = new Group();
    this.active = -1;
    const face = sheet();
    this.items = items.map((item, index) => {
      const holder = new Group();
      const mesh = new Mesh(face, new MeshBasicMaterial({ map: paper(item, index), side: DoubleSide, transparent: true, alphaTest: 0.4 }));
      holder.add(mesh);
      const tail = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: new Color(item.color), side: DoubleSide }));
      tail.geometry.setAttribute("position", new BufferAttribute(new Float32Array((TAIL + 1) * 6), 3));
      tail.geometry.setIndex(Array.from({ length: TAIL }, (_, i) => [i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3]).flat());
      const string = new Line(new BufferGeometry(), new LineBasicMaterial({ color: "#fff3e2", transparent: true, opacity: 0.5 }));
      string.geometry.setAttribute("position", new BufferAttribute(new Float32Array((STRING + 1) * 3), 3));
      for (const object of [mesh, tail, string]) object.frustumCulled = false;
      this.group.add(holder, tail, string);
      return { holder, mesh, tail, string, home: new Vector3(), foot: new Vector3(), near: 0, at: new Vector3() };
    });
  }

  // Layangan disebar di kotak kosong pada layout, di ukuran layar apa pun.
  arrange(anchor) {
    const { camera, size, frame } = this.view;
    if (!size || !frame) return;
    camera.fov = frame.fov;
    camera.position.set(...frame.from);
    camera.lookAt(...frame.to);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const box = anchor ?? { x: size.width * 0.45, y: size.height * 0.08, width: size.width * 0.52, height: size.height * 0.62 };
    const spots = [[0.2, 0.72, 25], [0.42, 0.24, 24], [0.68, 0.62, 21], [0.86, 0.2, 18.5]];
    this.items.forEach((item, index) => {
      const [u, v, distance] = spots[index % spots.length];
      const x = ((box.x + box.width * u) / size.width) * 2 - 1;
      const y = 1 - ((box.y + box.height * v) / size.height) * 2;
      const ray = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      item.home.copy(camera.position).addScaledVector(ray, distance);
      // Ukurannya ikut kotak, supaya empat layangan tidak saling menutupi.
      const seen = (2 * Math.tan((frame.fov * Math.PI) / 360) * distance * Math.min(box.width * 0.24, box.height * 0.36)) / size.height;
      item.scale = seen / 1.84;
      const footX = -7 + index * 2.6;
      item.foot.set(footX, groundY(footX, -3) + 0.6, -3 - index);
    });
  }

  highlight(index) { this.active = index; this.view.wake?.(); }

  update({ step, time, calm }) {
    const { camera } = this.view;
    this.items.forEach((item, index) => {
      item.near = damp(item.near, this.active === index ? 1 : 0, 4.5, step);
      const t = calm ? index : time * (0.62 + index * 0.07) + index * 2.1;
      const calmDown = 1 - item.near * 0.65;
      const { at, holder } = item;
      at.copy(item.home);
      at.x += (Math.sin(t) * 0.62 + Math.sin(t * 2.3) * 0.16) * calmDown;
      at.y += (Math.sin(t * 1.7 + 1) * 0.36 + Math.cos(t * 0.6) * 0.24) * calmDown;
      at.lerp(camera.position, item.near * 0.2);
      holder.position.copy(at);
      holder.lookAt(camera.position);
      holder.rotateX(-0.22 + Math.sin(t * 1.3) * 0.08 * calmDown);
      holder.rotateY(Math.sin(t * 0.9) * 0.24 * calmDown);
      holder.rotateZ((Math.cos(t) * 0.2 + Math.sin(t * 2.9) * 0.04) * calmDown);
      holder.scale.setScalar(item.scale);
      holder.updateMatrixWorld();

      const end = new Vector3(0, -1.12, 0).applyMatrix4(holder.matrixWorld);
      const tail = item.tail.geometry.attributes.position;
      for (let i = 0; i <= TAIL; i += 1) {
        const k = i / TAIL;
        const wave = Math.sin(time * 3.1 - k * 6 + index) * k * 0.5 * item.scale;
        const x = end.x + wave - k * 0.9 * item.scale;
        const y = end.y - k * 2.7 * item.scale + Math.cos(time * 2.4 - k * 5) * k * 0.12;
        const w = 0.075 * item.scale * (1 - k * 0.65);
        tail.setXYZ(i * 2, x - w, y, end.z + wave * 0.4);
        tail.setXYZ(i * 2 + 1, x + w, y + 0.03, end.z + wave * 0.4);
      }
      tail.needsUpdate = true;

      const string = item.string.geometry.attributes.position;
      const from = new Vector3(0, 0.1, 0.05).applyMatrix4(holder.matrixWorld);
      for (let i = 0; i <= STRING; i += 1) {
        const k = i / STRING;
        string.setXYZ(i, from.x + (item.foot.x - from.x) * k, from.y + (item.foot.y - from.y) * k - Math.sin(k * Math.PI) * 1.5, from.z + (item.foot.z - from.z) * k);
      }
      string.needsUpdate = true;
    });
  }

  dispose() { for (const { mesh } of this.items) mesh.material.map.dispose(); }
}
