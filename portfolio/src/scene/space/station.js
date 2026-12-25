import {
  BoxGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Path,
  PlaneGeometry, RepeatWrapping, Shape, ShapeGeometry, TorusGeometry,
} from "three";
import { canvasTexture } from "../shared.js";
import { random } from "./random.js";

/* Interior stasiun: dinding berpanel dengan jendela berlubang sungguhan, jadi luar angkasa terlihat menembusnya. */
const PANEL = 9; // lebar satu ulangan tekstur dalam satuan dunia

// Panel tak seragam: [x, y, lebar, tinggi] dalam kisi 6 x 6.
const SHEETS = [[0, 0, 4, 2], [4, 0, 2, 3], [0, 2, 2, 2], [2, 2, 2, 2], [4, 3, 2, 1], [0, 4, 3, 2], [3, 4, 3, 2]];

function panels(base, seam, light) {
  const texture = canvasTexture(1536, 1536, (context, size) => {
    const next = random(12);
    const cell = size / 6;
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    for (const [cx, cy, cw, ch] of SHEETS) {
      const [x, y, w, h] = [cx * cell, cy * cell, cw * cell, ch * cell];
      context.fillStyle = `rgb(255 255 255 / ${2 + next() * 13}%)`;
      context.fillRect(x, y, w, h);
      context.strokeStyle = light;
      context.lineWidth = 3;
      context.strokeRect(x + 6, y + 6, w - 9, h - 9);
      context.strokeStyle = seam;
      context.lineWidth = 4;
      context.strokeRect(x, y, w, h);
      for (const [dx, dy] of [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]]) {
        context.fillStyle = seam;
        context.beginPath(); context.arc(x + dx, y + dy, 5, 0, 7); context.fill();
      }
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1 / PANEL, 1 / PANEL);
  return texture;
}

const lit = (...meshes) => { for (const mesh of meshes) { mesh.castShadow = true; mesh.receiveShadow = true; } };

function bolts(points, z, size, material) {
  const mesh = new InstancedMesh(new CylinderGeometry(size, size, size * 0.8, 6).rotateX(Math.PI / 2), material, points.length);
  const matrix = new Matrix4();
  points.forEach(([x, y], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
  mesh.castShadow = true;
  return mesh;
}

export function porthole({ z, center, radius }) {
  const group = new Group();
  const sheet = new Shape();
  sheet.moveTo(-34, -24); sheet.lineTo(34, -24); sheet.lineTo(34, 24); sheet.lineTo(-34, 24); sheet.lineTo(-34, -24);
  sheet.holes.push(new Path().absarc(center.x, center.y, radius, 0, Math.PI * 2, true));
  const wall = new Mesh(new ShapeGeometry(sheet, 48), new MeshStandardMaterial({ map: panels("#f0dfcd", "#c4a78e", "#fff8ee"), roughness: 0.7 }));
  wall.position.z = z;
  wall.receiveShadow = true;

  const white = new MeshStandardMaterial({ color: "#fbf5ee", roughness: 0.35 });
  const dark = new MeshStandardMaterial({ color: "#2a1650", roughness: 0.55 });
  // Lorong jendela ke luar, supaya dindingnya terasa tebal.
  const tunnel = new Mesh(new CylinderGeometry(radius, radius * 0.94, 0.9, 96, 1, true).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: "#cdb9a8", roughness: 0.6, side: DoubleSide }));
  tunnel.position.set(center.x, center.y, z - 0.44);
  const collar = new Mesh(new TorusGeometry(radius + 0.16, 0.2, 20, 96), white);
  collar.scale.z = 0.62;
  collar.position.set(center.x, center.y, z + 0.03);
  const gasket = new Mesh(new TorusGeometry(radius - 0.045, 0.055, 12, 96), dark);
  gasket.position.set(center.x, center.y, z + 0.04);
  const ring = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 6.283 + 0.2; return [center.x + Math.cos(a) * (radius + 0.17), center.y + Math.sin(a) * (radius + 0.17)]; });

  lit(collar, gasket);
  group.add(wall, tunnel, collar, gasket, bolts(ring, z + 0.17, 0.052, dark));
  return group;
}

function roundedRect(target, x, y, w, h, r) {
  target.moveTo(x + r, y);
  target.lineTo(x + w - r, y); target.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  target.lineTo(x + w, y + h - r); target.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  target.lineTo(x + r, y + h); target.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  target.lineTo(x, y + r); target.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return target;
}

/* Kantin: jendela lebar di belakang meja kasir. */
export function canteen({ floor, z }) {
  const group = new Group();
  const [x, y, w, h, r] = [-6.1, floor + 1.5, 12.2, 5.1, 1.4];
  const sheet = new Shape();
  sheet.moveTo(-40, floor - 1); sheet.lineTo(40, floor - 1); sheet.lineTo(40, 44); sheet.lineTo(-40, 44); sheet.lineTo(-40, floor - 1);
  sheet.holes.push(roundedRect(new Path(), x, y, w, h, r));
  const wall = new Mesh(new ShapeGeometry(sheet, 24), new MeshStandardMaterial({ map: panels("#f2a65c", "#c26d2c", "#ffca8c"), roughness: 0.7 }));
  wall.position.z = z;
  wall.receiveShadow = true;

  const cream = new MeshStandardMaterial({ color: "#fbf1e4", roughness: 0.38 });
  const frame = roundedRect(new Shape(), x - 0.36, y - 0.36, w + 0.72, h + 0.72, r + 0.36);
  frame.holes.push(roundedRect(new Path(), x, y, w, h, r));
  const rim = new Mesh(new ExtrudeGeometry(frame, { depth: 0.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 20 }), cream);
  rim.position.z = z;
  const post = new Mesh(new BoxGeometry(0.2, h, 0.24), cream);
  post.position.set(-1.9, y + h / 2, z + 0.02);
  const second = post.clone();
  second.position.x = 1.9;

  const top = new Mesh(new PlaneGeometry(110, 60), new MeshStandardMaterial({ color: "#f6e7d2", roughness: 0.42 }));
  top.rotation.x = -Math.PI / 2;
  top.position.set(0, floor, z + 30);
  top.receiveShadow = true;
  const stripe = new Mesh(new PlaneGeometry(110, 0.34), new MeshStandardMaterial({ color: "#ff7a2e", roughness: 0.45 }));
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.set(0, floor + 0.004, 4.3);
  stripe.receiveShadow = true;
  lit(rim, post, second);
  group.add(wall, rim, post, second, top, stripe);
  return group;
}
