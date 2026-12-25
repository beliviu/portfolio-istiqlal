import { useEffect, useRef } from "react";
import { SITE } from "../data/site.js";
import { film } from "../film/registry.js";
import Scene from "../film/Scene.jsx";

const OPTIONS = { shot: "hero", intro: true };
const HOLD_AFTER = 160;

export default function Hero() {
  const viewRef = useRef(null);
  const sectionRef = useRef(null);
  const spotRef = useRef(null);
  const timer = useRef(0);

  const onView = (view) => {
    viewRef.current = view;
    if (!view) return;
    view.onFrame = (intro) => {
      if (intro < 0.45 || sectionRef.current?.dataset.terbit) return;
      sectionRef.current.dataset.terbit = "ya";
      const at = view.astronaut();
      spotRef.current.style.left = `${at.x}%`;
      spotRef.current.style.top = `${at.y}%`;
    };
  };

  const release = () => { clearTimeout(timer.current); viewRef.current?.hold(false); };
  const press = (event) => {
    if (event.button || event.target.closest("a, button")) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => viewRef.current?.hold(true), HOLD_AFTER);
  };
  // Begitu jari mulai menggeser halaman, planetnya berhenti diputar.
  useEffect(() => { if (film.current) film.current.onDrag = release; });

  return (
    <section
      id="profil" tabIndex={-1} ref={sectionRef} className="panel hero"
      onPointerDown={press} onPointerUp={release} onPointerCancel={release} onPointerLeave={release} onContextMenu={(event) => { if (!event.target.closest("a")) event.preventDefault(); }}
    >
      <Scene kind="orbit" options={OPTIONS} onView={onView} />
      <picture className="hero-poster">
        <source media="(max-aspect-ratio: 9/10)" srcSet="/images/orbit-tegak.webp" />
        <img src="/images/orbit.webp" alt="" fetchPriority="high" />
      </picture>
      <div className="hero-copy">
        <h1>
          <span className="sr-only">{SITE.name}</span>
          <span className="hero-word" aria-hidden="true">Fa<span className="hero-j">j<i /></span>ar</span>
        </h1>
        <p className="hero-text">Saya bikin aplikasi web dan mobile, sambil kuliah akuntansi.</p>
        <div className="actions">
          <a className="button" href="#proyek">Lihat karya</a>
          <a className="button button-quiet" href={SITE.cv} download>Unduh CV</a>
        </div>
      </div>
      <a className="hero-spot" ref={spotRef} href="#kenalan"><span>Itu saya, lagi ngoding</span></a>
      <p className="hero-hint">Tahan layar untuk memutar planet</p>
    </section>
  );
}
