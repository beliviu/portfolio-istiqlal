import { DeviceView } from "./DeviceView.js";
import { getEngine } from "./engine.js";
import { FieldView } from "./FieldView.js";
import { ScaleView } from "./ScaleView.js";

const VIEWS = { field: FieldView, scale: ScaleView, device: DeviceView };

export function mount(canvas, kind, options, onFirstFrame) {
  const view = new VIEWS[kind](options);
  const unmount = getEngine().add(canvas, view, onFirstFrame);
  return { view, unmount };
}

export const setSceneTheme = (theme) => getEngine().setTheme(theme);
