import { getEngine } from "./engine.js";
import { LanyardView } from "./LanyardView.js";
import { SawahView } from "./SawahView.js";
import { ScaleView } from "./ScaleView.js";
import { WorldView } from "./WorldView.js";

const VIEWS = { sawah: SawahView, lanyard: LanyardView, scale: ScaleView, world: WorldView };

export function mount(canvas, kind, options, onFirstFrame) {
  const view = new VIEWS[kind](options);
  const unmount = getEngine().add(canvas, view, onFirstFrame);
  return { view, unmount };
}
