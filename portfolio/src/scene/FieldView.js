import {
  Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Plane, PlaneGeometry, Raycaster, Scene, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { addGround, addLights, canvasTexture, clamp, damp, disposeScene, FONT, PALETTE, smooth } from "./shared.js";

/*
 * Hamparan sel: setiap sel spreadsheet adalah satu tombol keyboard.
 * Dua batang yang menonjol membentuk "=": debit (biru) dan kredit (merah).
 */
const COLS = 74;
const ROWS = 60;
const KEY_HEIGHT = 5;
const GROUND = -0.55;
const SUNK = GROUND - 0.3;
const ATLAS = 6;
const GLYPHS = [
  "{ }", "=>", "</>", "if", "( )", ";", "[ ]", "&&", "let", "//", "fx", "#",
  "Rp", "Db", "Kr", "%", "Σ", "PPN", "HPP", "Kas", "+", "−", "×", "÷",
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ",00", "A1",
];

// Bagian Kontak: hamparan yang sama, seluruhnya biru.
const BLUE = { key: "#2c4fe6", keyLow: "#1b38c0", glyph: "#b7c5ff", shadow: 0.45, sun: 2, sky: 0.95, env: 0.22 };

const hash = (x, y) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

function glyphMaterial() {
  const cell = 128;
  const map = canvasTexture(cell * ATLAS, cell * ATLAS, (context) => {
    context.fillStyle = "#ffffff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    GLYPHS.forEach((glyph, index) => {
      context.font = `650 ${glyph.length > 2 ? 50 : 66}px ${FONT}`;
      context.fillText(glyph, (index % ATLAS + 0.5) * cell, (Math.floor(index / ATLAS) + 0.54) * cell);
    });
  });
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 glyph;")
      .replace("#include <uv_vertex>", `#include <uv_vertex>\nvMapUv = (vMapUv + glyph) / ${ATLAS.toFixed(1)};`);
  };
  return material;
}

/* Cahaya sore lewat jendela: kisi-kisi dan bayangan daun, digambar langsung di permukaan sel. */
const WINDOW_LIGHT = `
uniform float sunTime; uniform vec3 sunGlow; uniform vec3 sunShade;
varying vec3 vField;
float leafHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.54); }
float leafNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(leafHash(i), leafHash(i + vec2(1, 0)), f.x), mix(leafHash(i + vec2(0, 1)), leafHash(i + vec2(1, 1)), f.x), f.y);
}
float windowLight(vec3 p) {
  vec2 q = p.xz + vec2(-0.72, -0.5) * p.y;
  q = mat2(0.866, -0.5, 0.5, 0.866) * q;
  q.x += sin(sunTime * 0.05) * 1.5;
  vec2 bay = vec2(mod(q.x + 6.0, 21.0) - 6.0, q.y + 9.0);
  vec2 pane = bay / vec2(5.4, 6.4);
  vec2 bar = abs(fract(pane) - 0.5);
  float glass = smoothstep(0.485, 0.43, max(bar.x, bar.y));
  float frame = smoothstep(-0.03, 0.03, pane.x) * smoothstep(2.03, 1.97, pane.x) * smoothstep(-0.03, 0.03, pane.y) * smoothstep(3.03, 2.97, pane.y);
  vec2 sway = vec2(sin(sunTime * 0.6 + q.y * 0.3), cos(sunTime * 0.45 + q.x * 0.3)) * 0.16;
  float leaves = smoothstep(0.5, 0.62, leafNoise(q * vec2(0.55, 1.05) + sway) * 0.62 + leafNoise(q * 1.5 + sway * 2.0) * 0.38);
  float branch = smoothstep(3.0, -1.0, pane.y + pane.x * 0.5);
  return glass * frame * (1.0 - leaves * branch * 0.85);
}`;

function lit(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vField;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvField = (instanceMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${WINDOW_LIGHT}`)
      .replace("#include <opaque_fragment>", "outgoingLight *= mix(sunShade, sunGlow, windowLight(vField));\n#include <opaque_fragment>");
  };
  return material;
}

export class FieldView {
  constructor({ variant = "hero" } = {}) {
    this.variant = variant;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(26, 1, 1, 120);
    this.light = addLights(this.scene, { position: [-13, 17, -9], bounds: 24 });
    this.ground = addGround(this.scene, GROUND);
    this.intro = 0;
    this.press = [];
    this.bump = { x: 0, z: 0, strength: 0 };
    this.raycaster = new Raycaster();
    this.touchPlane = new Plane(new Vector3(0, 1, 0), -0.4);
    this.hit = new Vector3();
    this.matrix = new Matrix4();

    const clip = [new Plane(new Vector3(0, 1, 0), -GROUND + 0.01)];
    this.sun = { sunTime: { value: 0 }, sunGlow: { value: new Color() }, sunShade: { value: new Color() } };
    this.keys = new InstancedMesh(
      new RoundedBoxGeometry(0.93, KEY_HEIGHT, 0.93, 1, 0.1),
      lit(new MeshStandardMaterial({ roughness: 0.52, metalness: 0, clippingPlanes: clip, clipShadows: true }), this.sun),
      COLS * ROWS,
    );
    this.keys.castShadow = true;
    this.keys.receiveShadow = true;
    this.keys.frustumCulled = false;

    const face = new PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2);
    this.glyphAttribute = new InstancedBufferAttribute(new Float32Array(COLS * ROWS * 2), 2);
    face.setAttribute("glyph", this.glyphAttribute);
    this.marks = new InstancedMesh(face, glyphMaterial(), COLS * ROWS);
    this.marks.material.clippingPlanes = clip;
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 2;
    this.scene.add(this.keys, this.marks);

    this.all = [];
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const x = col - (COLS - 1) / 2;
        const z = row - (ROWS - 1) / 2;
        const inBar = variant !== "contact" && Math.abs(x) <= 5;
        const group = inBar && z >= -3 && z <= -1 ? "debit" : inBar && z >= 1 && z <= 3 ? "kredit" : null;
        const seed = hash(col, row);
        this.all.push({
          x, z, group, seed,
          distance: Math.hypot(x, z),
          glyph: !group && hash(col + 9, row + 5) < 0.42 ? Math.floor(hash(col + 3, row + 17) * GLYPHS.length) : -1,
          y: SUNK, velocity: 0, quiet: 0,
        });
      }
    }
    this.active = [];
  }

  setTheme(theme) {
    const contact = this.variant === "contact";
    this.palette = contact ? BLUE : PALETTE[theme];
    this.light(this.palette);
    this.ground.material.opacity = this.palette.shadow;
    this.marks.material.color.set(this.palette.glyph);
    const night = theme === "gelap";
    this.sun.sunGlow.value.setRGB(...(contact ? [1.22, 1.22, 1.15] : night ? [1.5, 1.72, 2.3] : [1.13, 1.07, 0.93]));
    this.sun.sunShade.value.setRGB(...(contact ? [0.8, 0.8, 0.84] : night ? [0.72, 0.78, 0.86] : [0.66, 0.73, 0.8]));
    this.paint();
  }

  paint() {
    const tint = new Color();
    const low = new Color(this.palette.keyLow);
    this.active.forEach((cell, index) => {
      if (cell.group) tint.set(this.palette[cell.group]).offsetHSL(0, 0, (cell.seed - 0.5) * 0.025);
      else tint.set(this.palette.key).lerp(low, cell.seed * 0.7 * (1 - cell.quiet * 0.7));
      this.keys.setColorAt(index, tint);
    });
    if (this.keys.instanceColor) this.keys.instanceColor.needsUpdate = true;
  }

  resize(width, height) {
    const portrait = width / height < 0.95;
    const hero = this.variant === "hero";
    const contact = this.variant === "contact";
    const aspect = width / height;
    // Letak "=" di layar dan lebar dunia yang harus muat.
    const anchor = hero
      ? portrait ? { x: 0.52, y: 0.76, wide: 15, tall: 33 } : { x: 0.735, y: 0.53, wide: 31, tall: 17 }
      : contact ? { x: 0.5, y: 0.5, wide: portrait ? 13 : 29, tall: 16 }
      : { x: 0.5, y: portrait ? 0.7 : 0.68, wide: portrait ? 14 : 27, tall: 16 };
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * 2;
    const distance = Math.max(anchor.wide / (half * aspect), anchor.tall / half);
    const polar = hero ? 0.72 : 0.62;
    const azimuth = hero ? -0.46 : contact ? 0.46 : 0;
    this.home = new Vector3(
      Math.sin(azimuth) * Math.sin(polar), Math.cos(polar), Math.cos(azimuth) * Math.sin(polar),
    ).multiplyScalar(distance);
    this.camera.aspect = aspect;
    this.camera.far = distance + 60;
    this.camera.setViewOffset(width, height, (0.5 - anchor.x) * width, (0.5 - anchor.y) * height, width, height);
    this.camera.position.copy(this.home);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();

    // Sisakan ruang kosong untuk teks: sel di belakang teks tidak digambar.
    const point = new Vector3();
    this.active = this.all.filter((cell) => {
      point.set(cell.x, 0, cell.z).project(this.camera);
      const x = (point.x + 1) / 2;
      const y = (1 - point.y) / 2;
      if (x < -0.08 || x > 1.1 || y < -0.1 || y > 1.16) return false;
      if (cell.group) return true;
      if (contact) { cell.quiet = portrait ? 0.75 : smooth((0.62 - x) / 0.2); return true; }
      if (!hero) return y > (portrait ? 0.46 : 0.4) + cell.seed * 0.09;
      // Sel di belakang teks dibuat tenang: rendah, rata, tanpa simbol.
      cell.quiet = portrait ? smooth((0.6 - y) / 0.1) : smooth((0.56 - x) / 0.14);
      return true;
    });
    let marks = 0;
    for (const cell of this.active) {
      if (cell.glyph < 0 || cell.quiet > 0.3) { cell.mark = -1; continue; }
      cell.mark = marks;
      this.glyphAttribute.setXY(marks, cell.glyph % ATLAS, ATLAS - 1 - Math.floor(cell.glyph / ATLAS));
      marks += 1;
    }
    this.glyphAttribute.needsUpdate = true;
    this.keys.count = this.active.length;
    this.marks.count = marks;
    if (this.palette) this.paint();
  }

  // Titik di halaman (NDC) ke titik di permukaan sel.
  pick(x, y) {
    this.raycaster.setFromCamera(new Vector2(x, y), this.camera);
    return this.raycaster.ray.intersectPlane(this.touchPlane, this.hit);
  }

  tap(x, y) {
    const point = this.pick(x, y);
    if (!point) return;
    this.press.push({ x: point.x, z: point.z, age: 0 });
    this.wake();
  }

  update({ step, time, calm, pointer, top, travel, viewport }) {
    this.intro = calm ? 1 : Math.min(1, this.intro + step / 2.1);
    const hero = this.variant === "hero";
    const leaving = hero ? clamp(-top / (viewport * 0.85)) : 0;
    // Penutup: sel awalnya acak, lalu rata saat halaman sampai di bawah.
    const level = hero ? 0 : smooth((travel - 0.22) / 0.26);

    const point = pointer.inside && !calm ? this.pick(pointer.x, pointer.y) : null;
    if (point) { this.bump.x = damp(this.bump.x, point.x, 14, step); this.bump.z = damp(this.bump.z, point.z, 14, step); }
    this.bump.strength = damp(this.bump.strength, point ? 1 : 0, 6, step);

    if (!calm && this.home) {
      const sway = pointer.inside ? pointer : { x: 0, y: 0 };
      this.camera.position.x = damp(this.camera.position.x, this.home.x + sway.x * 1.3, 3, step);
      this.camera.position.y = damp(this.camera.position.y, this.home.y + sway.y * 0.8 + leaving * 3, 3, step);
      this.camera.lookAt(0, 0, 0);
    }

    for (const wave of this.press) wave.age += step;
    this.press = this.press.filter((wave) => wave.age < 2.4);

    const amplitude = calm ? 0 : 1;
    this.sun.sunTime.value = calm ? 4 : time;
    this.active.forEach((cell, index) => {
      const drift = Math.sin(cell.x * 0.42 + time * 0.75) * Math.cos(cell.z * 0.36 - time * 0.6);
      let target;
      if (hero) {
        target = cell.group ? 1.75 + drift * 0.06 * amplitude : (cell.seed * 0.22 + drift * (0.2 + leaving * 0.5) * amplitude) * (1 - cell.quiet * 0.8);
      } else if (this.variant === "contact") {
        target = (cell.seed * 0.55 + drift * 0.4 * amplitude) * (1 - cell.quiet * 0.65);
      } else {
        const rough = cell.seed * 2.1 + drift * 0.35 * amplitude;
        target = rough * (1 - level) + 0.35 * level;
      }
      const away = Math.hypot(cell.x - this.bump.x, cell.z - this.bump.z);
      target += Math.exp(-(away * away) / 5) * (cell.group ? -0.55 : 0.95 - cell.quiet * 0.6) * this.bump.strength;
      for (const wave of this.press) {
        const ring = Math.hypot(cell.x - wave.x, cell.z - wave.z) - wave.age * 11;
        target += Math.exp(-ring * ring * 0.7) * -1.05 * (1 - wave.age / 2.4);
      }
      const order = Math.min(1, cell.distance / 34);
      const shown = smooth(this.intro * 1.9 - order * 0.9);
      target = SUNK + (target - SUNK) * shown;

      if (calm) { cell.y = target; cell.velocity = 0; } else {
        cell.velocity += (target - cell.y) * 130 * step;
        cell.velocity *= Math.exp(-13 * step);
        cell.y += cell.velocity * step;
      }
      this.matrix.makeTranslation(cell.x, cell.y - KEY_HEIGHT / 2, cell.z);
      this.keys.setMatrixAt(index, this.matrix);
      if (cell.mark >= 0) {
        this.matrix.makeTranslation(cell.x, cell.y + 0.012, cell.z);
        this.marks.setMatrixAt(cell.mark, this.matrix);
      }
    });
    this.keys.instanceMatrix.needsUpdate = true;
    this.marks.instanceMatrix.needsUpdate = true;
  }

  dispose() { disposeScene(this.scene); }
}
