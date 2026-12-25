import { useRef, useState } from "react";
import Stage from "../components/Stage.jsx";
import { career } from "../data/career.js";

const OPTIONS = { shot: "kites", time: 3, kites: career, anchor: ".kite-area" };

export default function Career() {
  const viewRef = useRef(null);
  const [active, setActive] = useState(-1);
  const show = (index) => { setActive(index); viewRef.current?.kites.highlight(index); };
  return (
    <section id="riwayat" tabIndex={-1} className="panel career">
      <Stage kind="sawah" options={OPTIONS} className="fill-stage" onView={(view) => { viewRef.current = view; }} />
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
        <div className="kite-area" aria-hidden="true" />
      </div>
    </section>
  );
}
