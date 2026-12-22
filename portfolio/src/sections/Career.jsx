import Heading from "../components/Heading.jsx";
import { career, YEARS } from "../data/career.js";
import useInView from "../lib/useInView.js";

export default function Career() {
  const [ref, seen] = useInView();
  return (
    <section id="riwayat" data-sheet="riwayat" className="career wrap">
      <div className="section-head"><Heading lines={["Empat tahun,", "satu lembar."]} /></div>
      <div className={`gantt ${seen ? "in" : ""}`} ref={ref}>
        <div className="gantt-years" aria-hidden="true">{YEARS.map((year) => <span key={year}>{year}</span>)}</div>
        <ol>
          {career.map((item, index) => {
            const range = item.ongoing ? `${item.from}–sekarang` : `${item.from}–${item.to}`;
            return (
              <li key={item.title} data-cell={`B${70 + index}`} data-fx={`=DURASI(${item.from}; ${item.ongoing ? "SEKARANG()" : item.to})`}>
                <div className="gantt-track" aria-hidden="true">
                  <span className={`gantt-bar ${item.tone} ${item.ongoing ? "ongoing" : ""}`} style={{ gridColumn: `${item.from - YEARS[0] + 1} / ${item.to - YEARS[0] + 2}`, "--i": index }}>{range}</span>
                </div>
                <div className="gantt-text">
                  <h3>{item.title}</h3>
                  <p className="gantt-place">{item.place}, <span>{range}</span></p>
                  <p>{item.note}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
