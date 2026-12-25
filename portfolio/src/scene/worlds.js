import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight,
  LatheGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector2,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { QR } from "../data/qr.js";
import { canvasTexture, FONT, smooth } from "./shared.js";
import { pebble } from "./space/props.js";

/* Planet tiap proyek, dan benda-benda yang melayang di sekitarnya. */
const random = (seed) => { const value = Math.sin(seed * 91.17) * 43758.5453; return value - Math.floor(value); };
const shaded = (...meshes) => { for (const mesh of meshes) { mesh.castShadow = true; mesh.receiveShadow = true; } };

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
  cup.add(bowl, saucer, handle, coffee);
  return cup;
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


// Benda melayang: naik turun dan berputar pelan, masing-masing dengan iramanya sendiri.
function drift(items) {
  const rest = items.map(({ object }) => ({ y: object.position.y, turn: object.rotation.clone() }));
  return ({ time, calm }) => items.forEach(({ object, sway = 0.12, spin = 0.12, pace = 0.5, wobble = 0 }, index) => {
    const t = calm ? 0 : time * pace + index * 2.1;
    object.position.y = rest[index].y + Math.sin(t) * sway;
    object.rotation.x = rest[index].turn.x + Math.sin(t * 0.7) * spin;
    object.rotation.z = rest[index].turn.z + Math.cos(t * 0.6) * spin;
    if (wobble) object.scale.set(1 + Math.sin(t * 3.1) * wobble, 1 + Math.sin(t * 3.1 + 2.1) * wobble, 1 + Math.sin(t * 2.6 + 4) * wobble).multiplyScalar(object.userData.size);
  });
}

function lights(scene, { sun, power, from, sky, ground, fill = 0.7, env = 0.35 }) {
  scene.environmentIntensity = env;
  const light = new DirectionalLight(sun, power);
  light.position.set(...from);
  scene.add(light, new HemisphereLight(sky, ground, fill));
}

function buildCafe({ scene, side }) {
  lights(scene, { sun: "#ffe3bd", power: 3, from: [-5 * side, 5, 5], sky: "#a99bff", ground: "#c9763c", fill: 1.1 });
  const cup = coffeeCup("#f8ead9");
  cup.position.set(2.35 * side, 1.75, 0.3);
  cup.rotation.set(0.5, -0.5 * side, 0.62 * side);
  cup.scale.setScalar(0.95);
  // Kopi yang tumpah tanpa gravitasi jadi butiran bulat.
  const brew = new MeshPhysicalMaterial({ color: "#5a2a12", roughness: 0.12, clearcoat: 1, envMapIntensity: 2.2 });
  const drops = [[1.62, 2.55, 0.5, 0.23], [1.2, 2.98, 0.1, 0.12], [1.98, 2.98, 0.2, 0.08], [0.82, 2.76, 0.6, 0.06], [1.45, 3.3, 0, 0.05]].map(([x, y, z, size]) => {
    const drop = new Mesh(new SphereGeometry(1, 32, 24), brew);
    drop.position.set(x * side, y, z);
    drop.scale.setScalar(size);
    drop.userData.size = size;
    return drop;
  });
  const paper = receipt();
  paper.position.set(-2.15 * side, 0.15, -0.7);
  paper.rotation.set(0.5, 0.5 * side, -0.3 * side);
  scene.add(cup, paper, ...drops);
  return drift([{ object: cup, sway: 0.09, spin: 0.09 }, { object: paper, spin: 0.2, pace: 0.4 }, ...drops.map((object, i) => ({ object, sway: 0.1, pace: 0.6 + i * 0.07, wobble: 0.07 }))]);
}

function buildMoon({ scene, side }) {
  lights(scene, { sun: "#fff0dc", power: 2.8, from: [5 * side, 4, 6], sky: "#9db4ff", ground: "#5a4a86", fill: 0.9 });
  const glass = icedDrink();
  glass.position.set(-2.0 * side, 2.05, 0.4);
  glass.rotation.set(0.25, 0, 0.42 * side);
  const sign = tableSign();
  sign.position.set(2.1 * side, 1.55, -0.4);
  sign.rotation.set(-0.1, -0.42 * side, -0.12 * side);
  scene.add(glass, sign);
  return drift([{ object: glass, sway: 0.13, spin: 0.1 }, { object: sign, sway: 0.1, spin: 0.05, pace: 0.42 }]);
}

function buildRing({ scene, side }) {
  lights(scene, { sun: "#ffe0f0", power: 2.7, from: [-5 * side, 6, 4], sky: "#b7a4ff", ground: "#5a2f8c", fill: 1.1 });
  const stone = new MeshStandardMaterial({ color: "#8f7bb5", roughness: 0.85 });
  const shape = pebble();
  const rocks = Array.from({ length: 13 }, (_, i) => {
    const rock = new Mesh(shape, stone);
    const angle = (i / 13) * 6.283 + random(i) * 0.4;
    rock.position.set(Math.cos(angle) * (2.5 + random(i + 3) * 0.9) * side, 1.1 + Math.sin(angle) * 0.75 + Math.cos(angle) * 0.7, Math.sin(angle) * -1.9);
    rock.rotation.set(random(i + 1) * 6, random(i + 2) * 6, 0);
    rock.scale.setScalar(0.05 + random(i + 5) ** 2 * 0.17);
    scene.add(rock);
    return { object: rock, sway: 0.07, spin: 0.5, pace: 0.3 + random(i + 7) * 0.3 };
  });
  return drift(rocks);
}

/* `planet`: letak di layar (x, y) dan jari-jarinya, dihitung dari tinggi layar. `sun`: arah datang cahaya. */
export const WORLDS = {
  cafe: {
    build: buildCafe,
    look: { kind: 1, lod: -0.4, spin: 0.4, deep: ["#0c0514"], nebA: ["#7a3a24", 0.36], nebB: ["#e08a4a", 0.16], air: ["#ffcf9e", 0.5], dusk: ["#e8894e", 0.8], sunCol: ["#fff0dc", 1.35], pA: ["#2a130c"], pB: ["#6b3a20"], pC: ["#d9b489"] },
    sun: [-0.62, 0.52, 0.42], wide: [0.8, 0.86, 0.66], tall: [0.62, 0.36, 0.25],
  },
  table: {
    build: buildMoon,
    look: { kind: 2, lod: -0.6, spin: 1.2, deep: ["#060a22"], nebA: ["#23489c", 0.42], nebB: ["#6a5ad0", 0.24], air: ["#9ab6ff", 0.3], dusk: ["#c9a08a", 0.5], sunCol: ["#fff2e2", 1.9], haze: 0.45, pA: ["#6e6a80"], pB: ["#b9b2bf"], pC: ["#efe6df"] },
    sun: [-0.66, 0.42, 0.46], wide: [0.31, 0.45, 0.39], tall: [0.5, 0.31, 0.21],
  },
  night: {
    build: buildRing,
    look: { kind: 3, lod: -0.4, ring: true, spin: 2, deep: ["#0b0524"], nebA: ["#5a2aa0", 0.42], nebB: ["#e05aa8", 0.24], air: ["#c08aff", 0.7], dusk: ["#ff6fb0", 1], sunCol: ["#fff0f6", 1.6], pA: ["#2e1466"], pB: ["#8a4fd0"], pC: ["#f0b8e6"] },
    sun: [-0.6, 0.5, 0.5], wide: [0.72, 0.4, 0.31], tall: [0.56, 0.29, 0.125],
  },
};
