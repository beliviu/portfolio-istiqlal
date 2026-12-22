import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight,
  DoubleSide, Fog, Group, HemisphereLight, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Points, PointsMaterial, Quaternion, RepeatWrapping,
  ShaderMaterial, SphereGeometry, SpotLight, Sprite, SpriteMaterial, TorusGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { QR } from "../data/qr.js";
import { canvasTexture, clamp, FONT, smooth } from "./shared.js";

/*
 * Dunia tiap proyek. Semuanya disusun dari sel yang sama dengan halaman depan:
 * jadi keramik di kafe, dinding di kedai malam, dan gunung di NEXUS.
 */
const random = (seed) => { const value = Math.sin(seed * 91.17) * 43758.5453; return value - Math.floor(value); };
const shaded = (...meshes) => { for (const mesh of meshes) { mesh.castShadow = true; mesh.receiveShadow = true; } };

function sunlight(scene, { color, intensity, position, bounds, shadow = true }) {
  const light = new DirectionalLight(color, intensity);
  light.position.set(...position);
  light.castShadow = shadow;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.radius = 6;
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.03;
  Object.assign(light.shadow.camera, { left: -bounds, right: bounds, top: bounds, bottom: -bounds, near: 0.5, far: 40 });
  scene.add(light, light.target);
  return light;
}

// Keramik buatan tangan: tiap ubin sedikit miring, jadi pantulannya tidak pernah seragam.
export function tileWall({ width, bottom, top, z, size, tall = size, color, spread, roughness, tilt = 0.035 }) {
  const cols = Math.ceil(width / size);
  const rows = Math.ceil((top - bottom) / tall);
  const mesh = new InstancedMesh(
    new RoundedBoxGeometry(size * 0.955, tall - size * 0.045, 0.14, 1, 0.035),
    new MeshStandardMaterial({ roughness, metalness: 0.02 }),
    cols * rows,
  );
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const axis = new Vector3();
  const one = new Vector3(1, 1, 1);
  const tint = new Color();
  for (let i = 0; i < cols * rows; i += 1) {
    axis.set(random(i + 1) - 0.5, random(i + 2.3) - 0.5, 0).normalize();
    turn.setFromAxisAngle(axis, random(i + 7.7) * tilt);
    matrix.compose(new Vector3((i % cols - (cols - 1) / 2) * size, bottom + (Math.floor(i / cols) + 0.5) * tall, z + random(i * 3.1) * 0.03), turn, one);
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, tint.set(color).offsetHSL((random(i * 1.7) - 0.5) * 0.02, 0, (random(i * 5.3) - 0.5) * spread));
  }
  mesh.receiveShadow = true;
  return mesh;
}

function terrazzo() {
  const texture = canvasTexture(1024, 1024, (context, width, height) => {
    context.fillStyle = "#6f311a";
    context.fillRect(0, 0, width, height);
    const chips = ["#f3dcc4", "#c96f42", "#3d1a0e", "#e2a679", "#8d4425"];
    for (let i = 0; i < 620; i += 1) {
      const x = random(i + 0.1) * width;
      const y = random(i + 0.2) * height;
      const size = 5 + random(i + 0.3) ** 2 * 24;
      context.fillStyle = chips[Math.floor(random(i + 0.4) * chips.length)];
      context.beginPath();
      for (let k = 0; k < 6; k += 1) {
        const angle = (k / 6) * Math.PI * 2;
        const reach = size * (0.55 + random(i * 7 + k) * 0.6);
        context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach * 0.8);
      }
      context.fill();
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

export function wood({ base = "#4a2a18", dark = "24 11 5", light = "190 120 72", seam = "12 5 2" } = {}) {
  return canvasTexture(1024, 1024, (context, width, height) => {
    context.fillStyle = base;
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 260; i += 1) {
      const y = random(i + 0.5) * height;
      context.strokeStyle = random(i + 0.6) > 0.45 ? `rgb(${dark} / 26%)` : `rgb(${light} / 17%)`;
      context.lineWidth = 1 + random(i + 0.7) * 5;
      context.beginPath();
      // Satu gelombang penuh per lebar tekstur, supaya sambungannya tidak terlihat.
      for (let x = -64; x <= width + 64; x += 64) context.lineTo(x, y + Math.sin((x / width) * Math.PI * 2 + i * 0.2) * 9);
      context.stroke();
    }
    context.strokeStyle = `rgb(${seam} / 70%)`;
    context.lineWidth = 4;
    for (let y = 0; y < height; y += 170) { context.beginPath(); context.moveTo(-9, y); context.lineTo(width + 9, y); context.stroke(); }
  });
}

const STEAM = {
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
uniform float time; varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(27.1, 61.7))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vUv; p.x += (n(vec2(p.y * 3.0 - time * 0.5, 1.0)) - 0.5) * 0.45 * p.y;
  float body = smoothstep(0.34, 0.0, abs(p.x - 0.5));
  float puff = smoothstep(0.32, 0.85, n(vec2(p.x * 5.0, p.y * 4.0 - time * 0.9)));
  float fade = smoothstep(0.0, 0.16, p.y) * smoothstep(1.0, 0.3, p.y);
  gl_FragColor = vec4(vec3(1.0, 0.95, 0.9), body * puff * fade * 0.42);
}`,
};

function coffeeCup(color) {
  const cup = new Group();
  const glaze = new MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.7, side: DoubleSide });
  const profile = [[0, 0.1], [0.2, 0.1], [0.24, 0.13], [0.36, 0.34], [0.42, 0.62], [0.435, 0.64], [0.4, 0.62], [0.36, 0.5]];
  const bowl = new Mesh(new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 48), glaze);
  const saucer = new Mesh(new LatheGeometry([[0, 0.03], [0.3, 0.03], [0.62, 0.1], [0.64, 0.115], [0.6, 0.12], [0.3, 0.07], [0, 0.07]].map(([x, y]) => new Vector2(x, y)), 48), glaze);
  const handle = new Mesh(new TorusGeometry(0.14, 0.036, 12, 32, Math.PI * 1.2), glaze);
  handle.position.set(0.39, 0.4, 0);
  handle.rotation.z = -Math.PI * 0.6;
  const coffee = new Mesh(new CylinderGeometry(0.385, 0.385, 0.01, 40), new MeshStandardMaterial({ color: "#3b1b0c", roughness: 0.2 }));
  coffee.position.y = 0.55;
  shaded(bowl, saucer, handle);
  const steam = new Mesh(new PlaneGeometry(0.75, 1.5), new ShaderMaterial({
    ...STEAM, uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide,
  }));
  steam.position.y = 1.3;
  cup.add(bowl, saucer, handle, coffee, steam);
  return { cup, steam };
}

function receipt() {
  const steps = 40;
  const width = 0.66;
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    // Keluar lurus dari printer, lalu melengkung ke depan karena beratnya sendiri.
    const angle = smooth(t) * 2.5;
    const last = points.at(-1) ?? { y: 0.5, z: -0.02 };
    points.push(i ? { y: last.y + Math.cos(angle) * 0.043, z: last.z + Math.sin(angle) * 0.043 } : last);
  }
  const position = new Float32Array((steps + 1) * 6);
  const uv = new Float32Array((steps + 1) * 4);
  const index = [];
  points.forEach((point, i) => {
    position.set([-width / 2, point.y, point.z, width / 2, point.y, point.z], i * 6);
    uv.set([0, i / steps, 1, i / steps], i * 4);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const map = canvasTexture(400, 1024, (context, w, h) => {
    context.fillStyle = "#fdfbf6";
    context.fillRect(0, 0, w, h);
    context.fillStyle = "#1b1310";
    context.textAlign = "center";
    context.font = `800 46px ${FONT}`;
    context.fillText("KOPI SENJA", w / 2, 90);
    context.font = `600 32px ${FONT}`;
    const rows = [["Es Kopi Susu", "24.000"], ["Banana Bread", "22.000"], ["PB1 10%", "4.600"], ["Total", "50.600"], ["Debit", "118.700"], ["Kredit", "118.700"], ["Selisih", "0"]];
    rows.forEach(([name, value], row) => {
      const y = 190 + row * 78 + (row > 2 ? 40 : 0) + (row > 3 ? 40 : 0);
      context.textAlign = "left";
      context.fillText(name, 34, y);
      context.textAlign = "right";
      context.fillText(value, w - 34, y);
    });
    context.fillRect(34, 385, w - 68, 4);
    context.fillRect(34, 503, w - 68, 4);
  });
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.85, side: DoubleSide }));
  shaded(mesh);
  return mesh;
}

function buildCafe({ scene, side }) {
  scene.environmentIntensity = 0.42;
  scene.add(new HemisphereLight("#ffeede", "#7a3218", 0.8));
  sunlight(scene, { color: "#ffe6c8", intensity: 2.5, position: [-4.5 * side, 7, 6.5], bounds: 6 });

  const map = terrazzo();
  map.repeat.set(9, 1.4);
  const stone = new MeshStandardMaterial({ map, roughness: 0.34 });
  const rim = new MeshStandardMaterial({ color: "#5a2614", roughness: 0.4 });
  const counter = new Mesh(new BoxGeometry(44, 0.3, 5.6), [rim, rim, stone, rim, rim, rim]);
  counter.position.set(0, -0.15, -0.2);
  counter.receiveShadow = true;
  scene.add(
    tileWall({ width: 34, bottom: 0, top: 9, z: -3, size: 0.72, color: "#9d5438", spread: 0.055, roughness: 0.26 }),
    tileWall({ width: 34, bottom: -8.9, top: -0.3, z: 2.35, size: 0.72, color: "#74361f", spread: 0.04, roughness: 0.32 }),
    counter,
  );

  const { cup, steam } = coffeeCup("#f8ead9");
  cup.position.set(2.12 * side, 0, 1.6);
  cup.rotation.y = side > 0 ? -0.5 : 2.4;
  const printer = new Group();
  const shell = new MeshStandardMaterial({ color: "#241b18", roughness: 0.42 });
  const body = new Mesh(new RoundedBoxGeometry(1.05, 0.56, 1.1, 4, 0.1), shell);
  body.position.y = 0.28;
  const slot = new Mesh(new BoxGeometry(0.78, 0.02, 0.07), new MeshBasicMaterial({ color: "#050302" }));
  slot.position.set(0, 0.562, -0.02);
  const lamp = new Mesh(new SphereGeometry(0.03, 16, 12), new MeshBasicMaterial({ color: "#7dffa8" }));
  lamp.position.set(0.38, 0.5, 0.52);
  shaded(body);
  printer.add(body, slot, lamp, receipt());
  printer.position.set(2.3 * side, 0, -1.7);
  printer.rotation.y = -0.32 * side;
  scene.add(cup, printer);

  return ({ time, calm }) => { steam.material.uniforms.time.value = calm ? 3 : time; };
}

export function icedDrink([syrup, brew, blend, milk, foam] = ["#5a2c14", "#8d5530", "#e2bd94", "#efd3b0", "#8a4a1e"]) {
  const glass = new Group();
  const layers = canvasTexture(16, 256, (context, width, height) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, syrup);
    gradient.addColorStop(0.38, brew);
    gradient.addColorStop(0.62, blend);
    gradient.addColorStop(0.86, milk);
    gradient.addColorStop(1, foam);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  });
  const drink = new Mesh(new CylinderGeometry(0.33, 0.27, 0.98, 40), new MeshStandardMaterial({ map: layers, roughness: 0.3 }));
  drink.position.y = 0.55;
  const outer = new Mesh(new CylinderGeometry(0.385, 0.305, 1.24, 40, 1, true), new MeshPhysicalMaterial({
    color: "#ffffff", transparent: true, opacity: 0.17, roughness: 0.05, clearcoat: 1, side: DoubleSide, depthWrite: false,
  }));
  outer.position.y = 0.63;
  const ice = new MeshPhysicalMaterial({ color: "#f6e8da", transparent: true, opacity: 0.62, roughness: 0.12, clearcoat: 1 });
  for (let i = 0; i < 4; i += 1) {
    const cube = new Mesh(new RoundedBoxGeometry(0.23, 0.23, 0.23, 2, 0.04), ice);
    cube.position.set((random(i + 1) - 0.5) * 0.32, 1.04 + (i % 2) * 0.05, (random(i + 5) - 0.5) * 0.32);
    cube.rotation.set(random(i + 2) * 2, random(i + 3) * 2, 0);
    glass.add(cube);
  }
  const straw = new Mesh(new CylinderGeometry(0.032, 0.032, 1.55, 12), new MeshStandardMaterial({ color: "#dc3420", roughness: 0.4 }));
  straw.position.set(0.12, 0.98, 0);
  straw.rotation.z = -0.17;
  shaded(drink, straw);
  glass.add(drink, outer, straw);
  return glass;
}

function tableSign() {
  const sign = new Group();
  const map = canvasTexture(512, 700, (context, width, height) => {
    context.fillStyle = "#fbf4ea";
    context.fillRect(0, 0, width, height);
    const modules = QR.aplikasi;
    const cell = 400 / modules.length;
    context.fillStyle = "#1c120c";
    modules.forEach((row, y) => [...row].forEach((bit, x) => {
      if (bit === "1") context.fillRect(56 + x * cell, 60 + y * cell, cell + 0.6, cell + 0.6);
    }));
    context.textAlign = "center";
    context.font = `800 84px ${FONT}`;
    context.fillText("Meja 2", width / 2, 570);
    context.font = `500 44px ${FONT}`;
    context.fillText("Scan aku", width / 2, 636);
  });
  const board = new Mesh(new RoundedBoxGeometry(1.06, 1.44, 0.05, 3, 0.02), new MeshStandardMaterial({ color: "#c08a5c", roughness: 0.5 }));
  const face = new Mesh(new PlaneGeometry(0.98, 1.34), new MeshStandardMaterial({ map, roughness: 0.6 }));
  face.position.z = 0.027;
  const foot = new Mesh(new RoundedBoxGeometry(1.2, 0.14, 0.42, 3, 0.05), new MeshStandardMaterial({ color: "#2b170d", roughness: 0.5 }));
  foot.position.set(0, -0.72, 0);
  shaded(board, foot);
  sign.add(board, face, foot);
  sign.position.y = 0.79;
  return sign;
}

function buildTable({ scene, side }) {
  scene.environmentIntensity = 0.2;
  scene.add(new HemisphereLight("#ffd9b0", "#1a0d06", 0.42));
  sunlight(scene, { color: "#ffcf9a", intensity: 0.75, position: [3 * side, 4, 9], bounds: 5, shadow: false });

  const spot = new SpotLight("#ffc37e", 190, 22, 0.62, 0.75, 1.75);
  spot.position.set(0.2 * side, 6.4, 1.5);
  spot.target.position.set(0, 0, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.radius = 6;
  spot.shadow.bias = -0.0008;
  scene.add(spot, spot.target);

  const table = new Mesh(new CylinderGeometry(3.7, 3.62, 0.2, 96), [
    new MeshStandardMaterial({ color: "#3a1f11", roughness: 0.5 }),
    new MeshStandardMaterial({ map: wood(), roughness: 0.42 }),
    new MeshStandardMaterial({ color: "#1a0d06" }),
  ]);
  table.position.y = -0.1;
  table.rotation.y = 0.35;
  shaded(table);
  const leg = new Mesh(new CylinderGeometry(0.22, 0.3, 9, 32), new MeshStandardMaterial({ color: "#120a06", roughness: 0.5 }));
  leg.position.y = -4.7;
  scene.add(
    tileWall({ width: 34, bottom: -9, top: 10, z: -4.4, size: 0.84, color: "#4a2a19", spread: 0.05, roughness: 0.3 }),
    table, leg,
  );

  const lamp = new Group();
  const shade = new Mesh(new LatheGeometry([[0.1, 0.62], [0.16, 0.6], [0.34, 0.42], [0.95, 0.02], [0.97, 0], [0.93, 0.01]].map(([x, y]) => new Vector2(x, y)), 64),
    new MeshStandardMaterial({ color: "#b5713a", roughness: 0.32, metalness: 0.75, side: DoubleSide }));
  const bulb = new Mesh(new SphereGeometry(0.2, 24, 16), new MeshBasicMaterial({ color: "#fff0cf", toneMapped: false }));
  bulb.position.y = 0.13;
  const cable = new Mesh(new CylinderGeometry(0.018, 0.018, 14, 8), new MeshStandardMaterial({ color: "#0c0705" }));
  cable.position.y = 7.6;
  lamp.add(shade, bulb, cable);
  lamp.position.set(0, 4.02, -0.7);
  const glow = new PointLight("#ffb56b", 9, 9, 1.8);
  glow.position.set(0, 3.9, -1.6);
  scene.add(lamp, glow);

  const glass = icedDrink();
  glass.position.set(-2.15 * side, 0, 0.95);
  const sign = tableSign();
  sign.position.x = 2.25 * side;
  sign.position.z = -0.35;
  sign.rotation.set(-0.12, -0.42 * side, 0);
  scene.add(glass, sign);

  return ({ time, calm }) => {
    const swing = calm ? 0 : Math.sin(time * 0.7) * 0.02;
    lamp.rotation.z = swing;
    spot.position.x = 0.2 * side + swing * 14;
  };
}

function buildNight({ scene, side, compact }) {
  scene.environmentIntensity = 0.16;
  scene.fog = new Fog("#5b4480", 14, 46);
  scene.add(new HemisphereLight("#8f86d8", "#171536", 1.15));
  const moonAt = new Vector3(-5.2 * side, 3.7, -22);
  sunlight(scene, { color: "#bff5e2", intensity: 1.7, position: [-3.6 * side, 7, -5.5], bounds: 6 });
  sunlight(scene, { color: "#a79cf0", intensity: 0.85, position: [3 * side, 5, 9], bounds: 5, shadow: false });

  const size = 0.62;
  const cols = compact ? 44 : 74;
  const rows = compact ? 46 : 48;
  const near = compact ? 5.9 : 7.1;
  const land = new InstancedMesh(new RoundedBoxGeometry(size * 0.95, 8, size * 0.95, 1, 0.05), new MeshStandardMaterial({ roughness: 0.62 }), cols * rows);
  land.receiveShadow = true;
  land.frustumCulled = false;
  const matrix = new Matrix4();
  const tint = new Color();
  const water = [];
  const trees = [];
  const peaks = [[-9.5, -18, 3.3, 3.6], [-0.8, -20.5, 4.7, 4.6], [5.2, -18, 3.7, 3.8], [9.6, -20.5, 4.9, 4.8], [-14.5, -20, 4, 5], [15.5, -19, 3.8, 4.6], [-20, -19, 4, 5]];
  for (let i = 0; i < cols * rows; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = (col - (cols - 1) / 2) * size;
    const z = near - row * size;
    const rough = random(col * 13.7 + row * 7.31);
    let height = -9;
    for (const [px, pz, top, reach] of peaks) {
      const away = Math.hypot(x - px * side, (z - pz) * 0.95) / reach;
      height = Math.max(height, top * (1 - away) + 0.3);
    }
    const shore = -10.8 + Math.sin(x * 0.4) * 0.8;
    if (z < shore) height = Math.max(height, 0.12 + rough * 0.35); else height = -1;
    const deck = Math.abs(x) < 2.75 && z > -1.95 && z < 2.2;
    if (deck) {
      matrix.makeTranslation(x, -4 - 0.01, z);
      tint.set("#4b3f7d").offsetHSL(0, 0, (rough - 0.5) * 0.045);
    } else if (height < 0) {
      water.push({ index: i, x, z, seed: rough });
      matrix.makeTranslation(x, -4.42, z);
      const path = Math.exp(-(((x - moonAt.x * (0.2 + clamp(-z / 11) * 0.45)) / 1.15) ** 2)) * clamp((3 - z) / 9);
      tint.set("#2b2a63").lerp(new Color("#8fe3cf"), path * (0.25 + rough * 0.55)).offsetHSL(0, 0, (rough - 0.5) * 0.03);
    } else {
      const y = height + (rough - 0.5) * 0.5;
      matrix.makeTranslation(x, y - 4, z);
      if (y > 3 + rough * 0.6) tint.set("#ece6ff");
      else tint.set("#332a63").lerp(new Color("#7d67ad"), clamp(y / 5)).offsetHSL(0, 0, (rough - 0.5) * 0.04);
      if (y < 0.75 && rough > 0.55 && z > shore - 2.6) trees.push({ x, y, z, scale: 0.45 + random(i) * 0.5 });
    }
    land.setMatrixAt(i, matrix);
    land.setColorAt(i, tint);
  }
  // Alas gelap supaya langit tidak tembus dari celah antarsel.
  const bed = new Mesh(new PlaneGeometry(90, 40), new MeshBasicMaterial({ color: "#15133a" }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(0, -0.7, -8);
  scene.add(land, bed);

  // Pohon pinus bertumpuk tiga.
  const pines = new InstancedMesh(new ConeGeometry(0.42, 0.8, 4, 1), new MeshStandardMaterial({ color: "#1f3a45", roughness: 0.8, flatShading: true }), trees.length * 3);
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 4);
  trees.forEach((tree, index) => {
    for (let level = 0; level < 3; level += 1) {
      const width = tree.scale * (1 - level * 0.24);
      matrix.compose(new Vector3(tree.x, tree.y + tree.scale * (0.4 + level * 0.42), tree.z), turn, new Vector3(width, tree.scale, width));
      pines.setMatrixAt(index * 3 + level, matrix);
    }
  });
  scene.add(pines);

  const moon = new Mesh(new SphereGeometry(1.55, 48, 32), new MeshBasicMaterial({ color: "#9fe6d2", fog: false, toneMapped: false }));
  moon.position.copy(moonAt);
  const halo = new Sprite(new SpriteMaterial({
    map: canvasTexture(256, 256, (context) => {
      const gradient = context.createRadialGradient(128, 128, 20, 128, 128, 128);
      gradient.addColorStop(0, "rgb(159 230 210 / 60%)");
      gradient.addColorStop(0.4, "rgb(159 230 210 / 16%)");
      gradient.addColorStop(1, "rgb(159 230 210 / 0%)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 256, 256);
    }),
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  }));
  halo.position.copy(moonAt);
  halo.scale.setScalar(10.5);

  const count = 320;
  const stars = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) stars.set([(random(i + 0.11) - 0.5) * 70, 2 + random(i + 0.22) * 26, -30 - random(i + 0.33) * 8], i * 3);
  const sky = new BufferGeometry();
  sky.setAttribute("position", new BufferAttribute(stars, 3));
  const starlight = new Points(sky, new PointsMaterial({ color: "#f3efff", size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false }));
  scene.add(halo, moon, starlight);

  let drawn = false;
  return ({ time, calm }) => {
    if (calm && drawn) return;
    drawn = true;
    starlight.material.opacity = calm ? 0.85 : 0.72 + Math.sin(time * 1.3) * 0.16;
    for (const cell of water) {
      const y = Math.sin(cell.x * 0.9 + time * 0.9) * 0.05 + Math.sin(cell.z * 1.3 - time * 1.2 + cell.seed) * 0.05;
      land.setMatrixAt(cell.index, matrix.makeTranslation(cell.x, y - 4.42, cell.z));
    }
    land.instanceMatrix.needsUpdate = true;
  };
}

export const WORLDS = { cafe: buildCafe, table: buildTable, night: buildNight };
