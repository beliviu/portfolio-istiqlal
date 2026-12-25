import { useEffect } from "react";
import Nav from "./components/Nav.jsx";
import { PANELS } from "./data/site.js";
import { projects } from "./data/projects.js";
import useReel from "./lib/useReel.js";
import Career from "./sections/Career.jsx";
import Contact from "./sections/Contact.jsx";
import Hero from "./sections/Hero.jsx";
import Journal from "./sections/Journal.jsx";
import Meet from "./sections/Meet.jsx";
import Project from "./sections/Project.jsx";

export default function App() {
  const { mainRef, wordsRef, current, go } = useReel(PANELS);

  // Semua tautan "#bagian" lewat gulungan, bukan lompatan bawaan browser.
  useEffect(() => {
    const onClick = (event) => {
      const link = event.target.closest?.('a[href^="#"]');
      if (!link || event.metaKey || event.ctrlKey) return;
      const id = link.hash.slice(1);
      if (!go(id)) return;
      event.preventDefault();
      history.replaceState(null, "", link.hash);
      document.getElementById(id)?.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [go]);

  return (
    <>
      <a className="skip" href="#kenalan">Langsung ke isi</a>
      <Nav current={PANELS[current].id} />
      <div className="reel-words" ref={wordsRef} aria-hidden="true"><span /><span /></div>
      <main className="reel" ref={mainRef}>
        <Hero />
        <Meet />
        {projects.map((project, index) => <Project key={project.id} project={project} id={index ? `proyek-${index + 1}` : "proyek"} />)}
        <Journal />
        <Career />
        <Contact />
      </main>
    </>
  );
}
