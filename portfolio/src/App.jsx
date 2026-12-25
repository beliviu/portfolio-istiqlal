import { useEffect } from "react";
import Nav from "./components/Nav.jsx";
import { PAGES } from "./data/site.js";
import { projects } from "./data/projects.js";
import useFilm from "./film/useFilm.js";
import Career from "./sections/Career.jsx";
import Contact from "./sections/Contact.jsx";
import Hero from "./sections/Hero.jsx";
import Journal from "./sections/Journal.jsx";
import Meet from "./sections/Meet.jsx";
import Project from "./sections/Project.jsx";

const edge = (side) => (
  <div className={`edge edge-${side}`} aria-hidden="true">
    {PAGES.map((page, index) => <span key={page.id} style={{ "--i": index }}>{index + 1}<b>{page.label}</b></span>)}
  </div>
);

export default function App() {
  const { rootRef, lensRef, trackRef, canvasRef, current, go, step } = useFilm(PAGES);

  // Semua tautan "#bagian" menggeser strip film, bukan melompat bawaan browser.
  useEffect(() => {
    const onClick = (event) => {
      const link = event.target.closest?.('a[href^="#"]');
      if (!link || event.metaKey || event.ctrlKey) return;
      // Menu kanan atas lewat lubang hitam, tautan lain menggeser strip.
      if (go(link.hash.slice(1), { focus: true, hole: Boolean(link.closest(".nav")) })) event.preventDefault();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [go]);

  return (
    <>
      <a className="skip" href="#kenalan">Langsung ke isi</a>
      <Nav current={PAGES[current].id} onStep={step} first={current === 0} last={current === PAGES.length - 1} />
      <main className="film" ref={rootRef}>
        <canvas className="film-canvas" ref={canvasRef} aria-hidden="true" />
        <div className="film-lens" ref={lensRef}>
          <div className="film-track" ref={trackRef} style={{ "--n": PAGES.length }}>
            {edge("top")}
            <Hero />
            <Meet />
            {projects.map((project, index) => <Project key={project.id} project={project} id={index ? `proyek-${index + 1}` : "proyek"} />)}
            <Journal />
            <Career />
            <Contact />
            {edge("bottom")}
          </div>
        </div>
      </main>
    </>
  );
}
