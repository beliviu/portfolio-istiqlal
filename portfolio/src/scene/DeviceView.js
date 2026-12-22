import {
  Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace,
  TextureLoader,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { addGround, addLights, clamp, damp, disposeScene, PALETTE, roundedPlane, smooth } from "./shared.js";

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

export class DeviceView {
  constructor({ device, screens, side = 1 }) {
    this.device = device;
    this.side = side;
    this.urls = screens;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(24, 1, 1, 60);
    this.light = addLights(this.scene, { position: [-1.6 * side, 9, 4.5], bounds: 4, mapSize: 1024 });
    this.ground = addGround(this.scene, 0, 40);
    this.material = {
      metal: new MeshStandardMaterial({ roughness: 0.34, metalness: 0.55 }),
      dark: new MeshStandardMaterial({ color: "#101412", roughness: 0.45 }),
      key: new MeshStandardMaterial({ color: "#2a312d", roughness: 0.6 }),
      pad: new MeshStandardMaterial({ roughness: 0.4, metalness: 0.35 }),
    };
    this.turn = { x: 0, y: 0, vx: 0, vy: 0, held: false };
    this.open = 0;
    this.root = new Group();

    if (device === "laptop") {
      this.laptop = buildLaptop(this.material);
      this.root.add(this.laptop.group);
      this.screens = this.laptop.screens;
    } else {
      this.phones = [buildPhone(this.material), buildPhone(this.material)];
      this.phones[0].group.position.set(0.62 * side, 1.5, 0.35);
      this.phones[1].group.position.set(-0.86 * side, 1.5, -0.55);
      this.root.add(...this.phones.map((phone) => phone.group));
      this.screens = this.phones.map((phone) => phone.screen);
    }
    this.scene.add(this.root);
    this.select(0);
  }

  select(index) {
    this.screens.forEach((screen, offset) => screen.show(this.urls[(index + offset) % this.urls.length], () => this.wake?.()));
    this.wake?.();
  }

  setTheme(theme) {
    const palette = PALETTE[theme];
    this.light(palette);
    this.ground.material.opacity = palette.shadow;
    this.material.metal.color.set(palette.metal);
    this.material.pad.color.set(palette.metal);
  }

  resize(width, height) {
    const laptop = this.device === "laptop";
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * 2;
    const distance = Math.max((laptop ? 4.5 : 3.9) / (half * (width / height)), (laptop ? 3.5 : 3.7) / half);
    this.camera.aspect = width / height;
    this.camera.position.set(0, laptop ? distance * 0.3 + 0.9 : distance * 0.13 + 1.45, distance * 0.96);
    this.camera.lookAt(0, laptop ? 0.98 : 1.42, 0);
    this.camera.updateProjectionMatrix();
  }

  hold() { this.turn.held = true; }
  release() { this.turn.held = false; }
  drag(dx, dy) {
    this.turn.y = clamp(this.turn.y + dx * 0.008, -2.6, 2.6);
    this.turn.x = clamp(this.turn.x + dy * 0.003, -0.25, 0.35);
    this.wake();
  }

  update({ step, time, calm, pointer, travel }) {
    this.open = calm ? 1 : damp(this.open, smooth((travel - 0.2) / 0.26), 6, step);
    const { turn } = this;
    if (!turn.held) {
      turn.y = calm ? 0 : damp(turn.y, 0, 2.2, step);
      turn.x = calm ? 0 : damp(turn.x, 0, 2.2, step);
    }
    const lean = pointer.active && !calm && !turn.held ? clamp(pointer.x, -1.5, 1.5) * 0.1 : 0;
    const scroll = calm ? 0 : (0.5 - travel) * 0.55;
    this.lean = damp(this.lean ?? 0, lean, 4, step);
    this.root.rotation.y = -0.36 * this.side + this.side * scroll + this.lean + turn.y;
    this.root.rotation.x = turn.x;

    if (this.laptop) {
      this.laptop.lid.rotation.x = Math.PI / 2 - this.open * (Math.PI / 2 + 0.3);
    } else {
      this.phones.forEach((phone, index) => {
        const float = calm ? 0 : Math.sin(time * 0.9 + index * 1.7) * 0.03;
        const rise = (1 - this.open) * (index ? 1.5 : 0.9);
        phone.group.position.y = 1.62 + float - rise * 0.6;
        phone.group.rotation.set(-0.06, this.side * (index ? 0.34 : 0.04) * this.open, this.side * (index ? 0.05 : -0.045) * this.open);
      });
    }
    this.screens.forEach((screen, index) => screen.update(step, smooth(this.open * 1.6 - 0.6) * (index ? 0.82 : 1)));
  }

  dispose() {
    this.screens.forEach((screen) => screen.dispose());
    disposeScene(this.scene);
  }
}
