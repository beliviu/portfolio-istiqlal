import { getEngine } from "./engine.js";
import { BookView } from "./BookView.js";
import { FieldView } from "./FieldView.js";
import { LanyardView } from "./LanyardView.js";
import { ScaleView } from "./ScaleView.js";
import { WorldView } from "./WorldView.js";

const VIEWS = { field: FieldView, lanyard: LanyardView, scale: ScaleView, book: BookView, world: WorldView };

export function mount(canvas, kind, options, onFirstFrame) {
  const view = new VIEWS[kind](options);
  const unmount = getEngine().add(canvas, view, onFirstFrame);
  return { view, unmount };
}

export const setSceneTheme = (theme) => getEngine().setTheme(theme);
