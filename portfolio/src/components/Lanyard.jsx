import { useRef, useState } from "react";
import { film } from "../film/registry.js";
import Scene from "../film/Scene.jsx";

const OPTIONS = { photo: "/images/fajar.webp" };
const CLICK_DISTANCE = 6;

export default function Lanyard() {
  const [flipped, setFlipped] = useState(false);
  const viewRef = useRef(null);
  const press = useRef(null);
  const side = flipped ? "belakang" : "depan";

  const locate = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2];
  };
  const flip = () => {
    viewRef.current?.flip();
    setFlipped((value) => !value);
  };
  const release = (event) => {
    if (!press.current) return;
    const moved = Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y);
    press.current = null;
    if (film.current) film.current.owned = false;
    viewRef.current?.drop();
    if (event.type === "pointerup" && moved < CLICK_DISTANCE) flip();
  };

  return (
    <div className="lanyard">
      <Scene kind="lanyard" options={OPTIONS} onView={(view) => { viewRef.current = view; if (view && flipped) view.flip(); }} />
      <div
        className="lanyard-stage"
        onPointerDown={(event) => {
          if (!viewRef.current?.grab(...locate(event))) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          // Selama kartunya dipegang, geseran jari menarik kartu, bukan halamannya.
          if (film.current) film.current.owned = true;
          press.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (press.current) viewRef.current?.move(...locate(event));
          else if (event.pointerType !== "touch") event.currentTarget.style.cursor = viewRef.current?.hits(...locate(event)) ? "grab" : "";
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <img className="lanyard-photo" src="/images/fajar.webp" alt="Foto Muhammad Istiqlal Fajar Sya'bani" width="760" height="1034" loading="lazy" />
      </div>
      <div className="lanyard-area" aria-hidden="true" />
      <button type="button" className="button button-quiet" onClick={flip}>
        Balik kartu<span className="sr-only">, sekarang sisi {side}</span>
      </button>
    </div>
  );
}
