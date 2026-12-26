import { useCallback, useEffect, useRef, useState } from "react";
import { engine } from "./early.js";
import { Film } from "./Film.js";
import { fallAt } from "./motion.js";
import { film as shared, sides } from "./registry.js";

if (import.meta.env.DEV) Object.assign(window, { film: shared, fallAt }); // untuk memotret satu titik waktu saat pengembangan

export default function useFilm(pages) {
  const rootRef = useRef(null);
  const lensRef = useRef(null);
  const trackRef = useRef(null);
  const canvasRef = useRef(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    let gone = false;
    const film = new Film({ root: rootRef.current, lens: lensRef.current, track: trackRef.current, onIndex: (index) => {
      setCurrent(index);
      history.replaceState(null, "", index ? sides.get(film.pages[index])?.hash() ?? `#${pages[index].id}` : window.location.pathname + window.location.search);
    } });
    shared.current = film;
    // Tautan langsung seperti /#kontak dibuka tanpa animasi.
    const wanted = () => Math.max(0, pages.findIndex((page) => window.location.hash === `#${page.id}` || window.location.hash.startsWith(`#${page.id}-`)));
    const start = wanted();
    const onHash = () => film.go(wanted());
    window.addEventListener("hashchange", onHash);
    film.setIndex(start);
    film.pos = start;
    film.place();
    engine.then(({ Engine }) => { if (!gone) film.attach(new Engine(canvasRef.current)); }).catch((error) => {
      console.warn("Adegan 3D tidak bisa dimuat:", error);
      if (!gone) document.documentElement.dataset.gl = "gagal";
    });
    return () => { gone = true; window.removeEventListener("hashchange", onHash); film.dispose(); shared.current = null; };
  }, [pages]);

  const go = useCallback((id, { focus = false, hole = false } = {}) => {
    const index = pages.findIndex((page) => page.id === id);
    if (index < 0) return false;
    shared.current?.go(index, { hole });
    if (focus) document.getElementById(id)?.focus({ preventScroll: true });
    return true;
  }, [pages]);
  return { rootRef, lensRef, trackRef, canvasRef, current, go };
}
