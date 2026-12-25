import { SITE } from "../data/site.js";
import Scene from "../film/Scene.jsx";

const OPTIONS = { shot: "fajar" };

export default function Hero() {
  return (
    <section id="profil" tabIndex={-1} className="panel hero">
      <Scene kind="bumi" options={OPTIONS} onView={(view) => { if (import.meta.env.DEV) window.bumi = view; }} />
      <picture className="hero-poster">
        <source media="(max-aspect-ratio: 9/10)" srcSet="/images/orbit-tegak.webp" />
        <img src="/images/orbit.webp" alt="" fetchPriority="high" />
      </picture>
      <h1><span className="sr-only">{SITE.name}</span><span aria-hidden="true">Fajar</span></h1>
      <div className="hero-copy">
        <p>Saya bikin aplikasi web dan mobile, sambil kuliah akuntansi.</p>
        <p className="hero-links">
          <a href="#proyek">Lihat karya</a>
          <a href={SITE.cv} download>Unduh CV</a>
        </p>
      </div>
      <p className="hero-hint" aria-hidden="true">Gulir ke bawah</p>
    </section>
  );
}
