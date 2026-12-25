import {
  Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace,
  TextureLoader,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { clamp, damp, disposeScene, roundedPlane, smooth } from "./shared.js";
import { Backdrop } from "./space/backdrop.js";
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
      done?.(texture);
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
    this.side = side;
    this.urls = screens;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(24, 1, 1, 120);
    this.world = WORLDS[world];
    this.live = this.world.build({ scene: this.scene, side });
    this.backdrop = new Backdrop(this.world.look);
    this.backdrop.uniforms.u_sunDir.value.set(...this.world.sun).normalize();
    this.scene.add(this.backdrop.mesh);
    this.material = {
      metal: new MeshStandardMaterial({ color: "#e4e6e3", roughness: 0.34, metalness: 0.55 }),
      dark: new MeshStandardMaterial({ color: "#101412", roughness: 0.45 }),
      key: new MeshStandardMaterial({ color: "#2a312d", roughness: 0.6 }),
      pad: new MeshStandardMaterial({ color: "#cfd3cf", roughness: 0.4, metalness: 0.35 }),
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
        holder.position.set(x, 0, z);
        holder.rotation.y = yaw;
        holder.add(phone.group);
        this.root.add(holder);
      });
      this.screens = this.phones.map((phone) => phone.screen);
    }
    this.scene.add(this.root);
    this.select(0);
  }

  select(index) {
    this.screens.forEach((screen, offset) => screen.show(this.urls[(index + offset) % this.urls.length], (texture) => { this.upload?.(texture); this.wake?.(); }));
    this.wake?.();
  }

  resize(width, height, anchor) {
    const laptop = this.device === "laptop";
    const box = anchor ?? { x: 0, y: 0, width, height };
    const scale = Math.min(box.width / 5.4, box.height / (laptop ? 3.3 : 3.75));
    const distance = height / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    const pitch = laptop ? 0.2 : 0.06;
    const middle = laptop ? 1.15 : 1.5;
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.5, distance - 14);
    this.camera.far = distance + 60;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    this.home = [0, middle + Math.sin(pitch) * distance, Math.cos(pitch) * distance];
    this.middle = middle;
    this.span = width / scale;
    this.camera.position.set(...this.home);
    this.camera.lookAt(0, middle, 0);
    this.camera.updateMatrixWorld();
    const [x, y, radius] = width / height < 0.9 ? this.world.tall : this.world.wide;
    this.backdrop.place(this.camera, height, x, y, radius * height);
  }

  hold() { this.turn.held = true; }
  release() { this.turn.held = false; this.wake(); }
  drag(dx) {
    this.turn.y = clamp(this.turn.y + dx * 0.008, -2.6, 2.6);
    this.wake();
  }

  update({ step, time, calm, pointer, here, pan }) {
    this.live({ time, calm });
    const clock = calm ? 20 : time % 3600;
    this.backdrop.uniforms.u_time.value = clock;
    this.backdrop.uniforms.u_spin.value = (this.world.look.spin ?? 0) + (calm ? 0 : clock * 0.012);
    // Terbuka sekali saat pertama didatangi, sesudah itu tetap terbuka.
    if (here && Math.abs(pan) < 0.45) this.arrived = true;
    this.open = calm ? 1 : damp(this.open, this.arrived ? 1 : 0, 3.6, step);
    const { turn } = this;
    if (!turn.held) turn.y = calm ? 0 : damp(turn.y, 0, 2.2, step);
    const lean = pointer.active && !calm && !turn.held ? clamp(pointer.x, -1.5, 1.5) * 0.12 : 0;
    this.lean = damp(this.lean, lean, 4, step);
    const bob = calm ? 0 : clock;
    this.root.rotation.set(Math.sin(bob * 0.43) * 0.035, this.side * (pan * 0.55 - (this.laptop ? 0.34 : 0.1)) + this.lean + turn.y, Math.sin(bob * 0.37) * 0.03);
    this.root.position.y = Math.sin(bob * 0.6) * 0.07;
    this.camera.position.set(this.home[0] - pan * this.span * 0.16, this.home[1], this.home[2]);
    this.camera.rotation.y = 0;
    this.camera.lookAt(-pan * this.span * 0.16, this.middle, 0);
    this.camera.rotateY(pan * 0.05);

    if (this.laptop) {
      this.laptop.lid.rotation.x = Math.PI / 2 - this.open * (Math.PI / 2 + 0.3);
    } else {
      this.phones.forEach((phone, index) => {
        const landed = smooth(this.open * 1.4 - index * 0.35);
        phone.group.position.set(0, 1.5 + (1 - landed) * 2.2 + Math.sin(bob * 0.7 + index * 2) * 0.06, (1 - landed) * 0.3);
        phone.group.rotation.set(-0.06, (1 - landed) * -2.2 * this.side, (index ? 0.07 : -0.05) * this.side);
      });
    }
    this.screens.forEach((screen, index) => screen.update(step, smooth(this.open * 1.6 - 0.6) * (index ? 0.88 : 1)));
  }

  dispose() {
    this.screens.forEach((screen) => screen.dispose());
    this.backdrop.dispose();
    disposeScene(this.scene);
  }
}
