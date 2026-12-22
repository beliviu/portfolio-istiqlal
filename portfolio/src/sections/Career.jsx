import { useRef } from "react";
import Heading from "../components/Heading.jsx";
import KeyEdge from "../components/KeyEdge.jsx";
import Stage from "../components/Stage.jsx";
import { career } from "../data/career.js";

export default function Career() {
  const viewRef = useRef(null);
  return (
    <section id="riwayat" data-sheet="riwayat" className="career">
      <KeyEdge />
      <Stage kind="book" className="career-stage" onView={(view) => { viewRef.current = view; }} />
      <div className="wrap">
        <Heading lines={["Empat tahun,", "satu buku."]} />
        <div className="career-grid">
          <div className="book-area" aria-hidden="true" />
          <ol onPointerLeave={() => viewRef.current?.highlight(-1)}>
            {career.map((item, index) => {
              const range = item.ongoing ? `${item.from}–sekarang` : `${item.from}–${item.to}`;
              return (
                <li
                  key={item.title}
                  data-cell={`B${70 + index}`}
                  data-fx={`=DURASI(${item.from}; ${item.ongoing ? "SEKARANG()" : item.to})`}
                  onPointerEnter={() => viewRef.current?.highlight(index)}
                >
                  <span className={`cap ${item.tone}`} aria-hidden="true" />
                  <h3>{item.title}</h3>
                  <p className="career-place">{item.place}, <span>{range}</span></p>
                  <p className="career-note">{item.note}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
