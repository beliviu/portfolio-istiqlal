import { useRef, useState } from "react";
import { career } from "../data/career.js";
import Scene from "../film/Scene.jsx";

const NOW = career.length - 1;

export default function Career() {
  const viewRef = useRef(null);
  const [active, setActive] = useState(NOW);
  const show = (index) => { setActive(index); viewRef.current?.highlight(index); };
  return (
    <section id="riwayat" tabIndex={-1} className="panel career">
      <Scene kind="planet" onView={(view) => { viewRef.current = view; view?.highlight(active); }} />
      <div className="planet-area" aria-hidden="true" />
      <div className="career-copy">
        <h2>Perjalanan sejauh ini.</h2>
        <ol>
          {career.map((item, index) => (
            <li key={item.title} data-active={active === index || undefined}>
              <button type="button" aria-pressed={active === index} onClick={() => show(index)} onPointerEnter={(event) => { if (event.pointerType !== "touch") show(index); }} onFocus={() => show(index)}>
                <span className="career-title">{item.title}</span>
                <span className="career-place">{item.place}, <span>{item.years}</span></span>
                <span className="career-note">{item.note}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
