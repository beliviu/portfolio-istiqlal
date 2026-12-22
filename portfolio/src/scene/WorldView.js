import {
  Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace,
  TextureLoader,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { clamp, damp, disposeScene, roundedPlane, smooth } from "./shared.js";
import { WORLDS } from "./worlds.js";

const loader = new TextureLoader();

class Screen {
  constructor(width, height, radius) {
    this.material = new MeshBasicMaterial({ color: "#000000", toneMapped: false });
    this.mesh = new Mesh(roundedPlane(width, height, radius), this.material);
    this.glow = 0;
    this.textures = new Map();
  }

  show(url, done) {
    this.wanted = url;
    const apply = (texture) => {
      if (this.wanted !== url) return;
      this.material.map = texture;
      this.material.needsUpdate = true;
      this.glow = 0;
      done?.();
    };
    if (this.textures.has(url)) { apply(this.textures.get(url)); return; }
    loader.load(url, (texture) => {
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      this.textures.set(url, texture);
      apply(texture);
    });
  }

  update(step, power) {
    this.glow = damp(this.glow, this.material.map ? 1 : 0, 7, step);
    this.material.color.setScalar(this.glow * power);
  }

  dispose() { for (const texture of this.textures.values()) texture.dispose(); }
}

function buildLaptop(material) {
  const group = new Group();
  const base = new Mesh(new RoundedBoxGeometry(3.5, 0.13, 2.36, 4, 0.06), material.metal);
  base.position.y = 0.065;
  const well = new Mesh(roundedPlane(3.06, 1.12, 0.05), material.dark);
  well.rotation.x = -Math.PI / 2;
  well.position.set(0, 0.1315, -0.32);
  const pad = new Mesh(roundedPlane(1.15, 0.66, 0.05), material.pad);
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.1315, 0.72);

  const keys = new InstancedMesh(new RoundedBoxGeometry(0.19, 0.03, 0.165, 2, 0.012), material.key, 75);
  const matrix = new Matrix4();
  for (let i = 0; i < 75; i += 1) {
    keys.setMatrixAt(i, matrix.makeTranslation((i % 15 - 7) * 0.2, 0.142, -0.72 + Math.floor(i / 15) * 0.2));
  }
  keys.receiveShadow = true;

  const lid = new Group();
  lid.position.set(0, 0.12, -1.14);
  const shell = new Mesh(new RoundedBoxGeometry(3.5, 2.28, 0.075, 4, 0.036), material.metal);
  shell.position.set(0, 1.14, -0.03);
  const bezel = new Mesh(roundedPlane(3.42, 2.2, 0.07), material.dark);
  bezel.position.set(0, 1.14, 0.009);
  const screen = new Screen(3.26, 2.0375, 0.035);
  screen.mesh.position.set(0, 1.15, 0.013);
  lid.add(shell, bezel, screen.mesh);
  for (const mesh of [base, shell]) { mesh.castShadow = true; mesh.receiveShadow = true; }
  group.add(base, well, pad, keys, lid);
  return { group, lid, screens: [screen] };
}

function buildPhone(material) {
  const group = new Group();
  const shell = new Mesh(new RoundedBoxGeometry(1.36, 2.84, 0.15, 6, 0.07), material.dark);
  const rim = new Mesh(new RoundedBoxGeometry(1.4, 2.88, 0.11, 6, 0.05), material.metal);
  const screen = new Screen(1.26, 2.7266, 0.13);
  screen.mesh.position.z = 0.0765;
  for (const mesh of [shell, rim]) { mesh.castShadow = true; mesh.receiveShadow = true; }
  group.add(shell, rim, screen.mesh);
  return { group, screen };
}

export class WorldView {
  constructor({ device, screens, side = 1, world }) {
    this.anchor = ".device-area";
    this.device = device;
    this.world = world;
    this.side = side;
    this.urls = screens;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(24, 1, 1, 120);
    this.live = WORLDS[world]({ scene: this.scene, side, compact: window.innerWidth < 760 });
    this.material = {
      metal: new MeshStandardMaterial({ color: "#e4e6e3", roughness: 0.34, metalness: 0.55 }),
      dark: new MeshStandardMaterial({ color: "#101412", roughness: 0.45 }),
      key: new MeshStandardMaterial({ color: "#2a312d", roughness: 0.6 }),
      pad: new MeshStandardMaterial({ color: "#cfd3cf", roughness: 0.4, metalness: 0.35 }),
      stand: new MeshStandardMaterial({ color: "#c08a5c", roughness: 0.5 }),
    };
    this.turn = { x: 0, y: 0, held: false };
    this.open = 0;
    this.lean = 0;
    this.root = new Group();

    if (device === "laptop") {
      this.laptop = buildLaptop(this.material);
      this.root.add(this.laptop.group);
      this.screens = this.laptop.screens;
    } else {
      this.phones = [buildPhone(this.material), buildPhone(this.material)];
      const spots = [[0.58 * side, 0.5, 0.03 * side], [-0.86 * side, -0.55, 0.3 * side]];
      this.phones.forEach((phone, index) => {
        const [x, z, yaw] = spots[index];
        const holder = new Group();
        const stand = new Mesh(new RoundedBoxGeometry(1.05, 0.16, 0.52, 3, 0.06), this.material.stand);
        stand.position.y = 0.08;
        stand.castShadow = true;
        stand.receiveShadow = true;
        holder.position.set(x, 0, z);
        holder.rotation.y = yaw;
        holder.add(stand, phone.group);
        this.root.add(holder);
      });
      this.screens = this.phones.map((phone) => phone.screen);
    }
    this.scene.add(this.root);
    this.select(0);
  }

  select(index) {
    this.screens.forEach((screen, offset) => screen.show(this.urls[(index + offset) % this.urls.length], () => this.wake?.()));
    this.wake?.();
  }

  // Dunia proyek punya cahayanya sendiri, jadi tidak ikut sakelar lampu.
  setTheme() {}

  resize(width, height, anchor) {
    const laptop = this.device === "laptop";
    const box = anchor ?? { x: 0, y: 0, width, height };
    const scale = Math.min(box.width / 5.4, box.height / (laptop ? 3.3 : 3.75));
    const distance = height / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    const pitch = { cafe: 0.25, table: 0.17, night: 0.1 }[this.world];
    const middle = laptop ? 1 : 1.5;
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.5, distance - 14);
    this.camera.far = distance + 60;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    this.camera.position.set(0, middle + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    this.camera.lookAt(0, middle, 0);
    // Kabut mengikuti jarak kamera, supaya kedalamannya sama di semua ukuran layar.
    const { fog } = this.scene;
    if (fog) { fog.near = distance + 6; fog.far = distance + 34; }
  }

  hold() { this.turn.held = true; }
  release() { this.turn.held = false; this.wake(); }
  drag(dx) {
    this.turn.y = clamp(this.turn.y + dx * 0.008, -2.6, 2.6);
    this.wake();
  }

  update({ step, time, calm, pointer, travel }) {
    this.live({ time, calm });
    this.open = calm ? 1 : damp(this.open, smooth((travel - 0.24) / 0.22), 6, step);
    const { turn } = this;
    if (!turn.held) turn.y = calm ? 0 : damp(turn.y, 0, 2.2, step);
    const lean = pointer.active && !calm && !turn.held ? clamp(pointer.x, -1.5, 1.5) * 0.12 : 0;
    this.lean = damp(this.lean, lean, 4, step);
    const scroll = calm ? 0 : (0.5 - travel) * 0.5;
    this.root.rotation.y = this.side * (scroll - (this.laptop ? 0.34 : 0.1)) + this.lean + turn.y;

    if (this.laptop) {
      this.laptop.lid.rotation.x = Math.PI / 2 - this.open * (Math.PI / 2 + 0.3);
    } else {
      this.phones.forEach((phone, index) => {
        const landed = smooth(this.open * 1.4 - index * 0.35);
        phone.group.position.set(0, 1.55 + (1 - landed) * 2.6, (1 - landed) * 0.3);
        phone.group.rotation.set(-0.13, (1 - landed) * -2.2 * this.side, 0);
      });
    }
    this.screens.forEach((screen, index) => screen.update(step, smooth(this.open * 1.6 - 0.6) * (index ? 0.88 : 1)));
  }

  dispose() {
    this.screens.forEach((screen) => screen.dispose());
    disposeScene(this.scene);
  }
}
