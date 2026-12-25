import { useRef, useState } from "react";
import Stage from "../components/Stage.jsx";
import { SITE } from "../data/site.js";

const OPTIONS = { shot: "hero", time: 0, intro: true };
const HOURS = ["Subuh", "Fajar", "Siang", "Senja", "Malam"];
const HOLD_AFTER = 180;

export default function Hero() {
  const viewRef = useRef(null);
  const sectionRef = useRef(null);
  const knobRef = useRef(null);
  const spotRef = useRef(null);
  const timer = useRef(0);
  const [hour, setHour] = useState(0);

  const onView = (view) => {
    viewRef.current = view;
    if (!view) return;
    view.onTime = (time, intro) => {
      const index = Math.round(time) % HOURS.length;
      setHour(index);
      sectionRef.current?.style.setProperty("--jam", time.toFixed(3));
      if (sectionRef.current) sectionRef.current.dataset.siap = intro >= 0.3 ? "ya" : "";
      if (knobRef.current) knobRef.current.dataset.bulan = time > 3.55 || time < 0.35 ? "ya" : "";
      const at = view.desk();
      if (spotRef.current) { spotRef.current.style.left = `${at.x}%`; spotRef.current.style.top = `${at.y}%`; }
    };
  };

  const locate = (event) => {
    const rect = sectionRef.current.getBoundingClientRect();
    return [((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2];
  };
  const press = (event) => {
    if (event.button || event.target.closest("a, button")) return;
    viewRef.current?.tap(...locate(event));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => viewRef.current?.hold(true), HOLD_AFTER);
  };
  const release = () => { clearTimeout(timer.current); viewRef.current?.hold(false); };

  return (
    <section
      id="profil" tabIndex={-1} ref={sectionRef} className="panel hero" data-jam={HOURS[hour].toLowerCase()}
      onPointerDown={press} onPointerUp={release} onPointerCancel={release} onPointerLeave={release}
    >
      <Stage kind="sawah" options={OPTIONS} className="hero-stage" onView={onView}>
        <picture>
          <source media="(max-aspect-ratio: 9/10)" srcSet="/images/sawah-tegak.webp" />
          <img src="/images/sawah.webp" alt="" fetchPriority="high" />
        </picture>
      </Stage>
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
      <div className="hours">
        <p className="hours-hint">Tahan layar untuk memutar hari</p>
        <div className="hours-row" role="group" aria-label="Pilih waktu">
          <i className="hours-knob" ref={knobRef} aria-hidden="true" />
          {HOURS.map((label, index) => (
            <button key={label} type="button" aria-pressed={hour === index} onClick={() => viewRef.current?.setTime(index)}>{label}</button>
          ))}
        </div>
      </div>
    </section>
  );
}
