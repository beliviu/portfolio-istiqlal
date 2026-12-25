import { useRef, useState } from "react";
import { career } from "../data/career.js";
import Scene from "../film/Scene.jsx";

const OPTIONS = { items: career };

export default function Career() {
  const viewRef = useRef(null);
  const [active, setActive] = useState(-1);
  const show = (index) => { setActive(index); viewRef.current?.highlight(index); };
  return (
    <section id="riwayat" tabIndex={-1} className="panel career">
      <Scene kind="rasi" options={OPTIONS} onView={(view) => { viewRef.current = view; }} />
      <div className="career-grid">
        <div className="career-copy">
          <h2>Perjalanan sejauh ini.</h2>
          <ol onPointerLeave={() => show(-1)}>
            {career.map((item, index) => (
              <li key={item.title} data-active={active === index || undefined} style={{ "--warna": item.color }} onPointerEnter={() => show(index)}>
                <h3>{item.title}</h3>
                <p>{item.place}, <span>{item.years}</span></p>
                <p className="career-note">{item.note}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="rasi-area" aria-hidden="true" />
      </div>
    </section>
  );
}
