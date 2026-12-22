import { useMemo, useRef, useState } from "react";
import Heading from "../components/Heading.jsx";
import KeyEdge from "../components/KeyEdge.jsx";
import Stage from "../components/Stage.jsx";
import { pivot, projects } from "../data/projects.js";
import useInView from "../lib/useInView.js";

function Project({ project, number }) {
  const [index, setIndex] = useState(0);
  const viewRef = useRef(null);
  const drag = useRef(null);
  const dialogRef = useRef(null);
  const screen = project.screens[index];
  const options = useMemo(() => ({
    device: project.device, side: project.side, world: project.world, screens: project.screens.map((item) => item.src),
  }), [project]);

  const choose = (next) => { setIndex(next); viewRef.current?.select(next); };
  const release = () => { drag.current = null; viewRef.current?.release(); };

  return (
    <article className={`project world-${project.world} ${project.side < 0 ? "mirrored" : ""}`} id={`proyek-${number}`}>
      <KeyEdge />
      <Stage kind="world" options={options} className="world-stage" onView={(view) => { viewRef.current = view; view?.select(index); }} />
      <div className="project-grid wrap">
        <div className="project-copy">
          <p className="project-kind">{project.kind}</p>
          <Heading as="h3" lines={project.name.split(" ")} />
          <p className="project-summary">{project.summary}</p>
          <ul className="project-points">{project.points.map((point) => <li key={point}>{point}</li>)}</ul>
          <p className="project-stack">{project.stack.join(", ")}</p>
          <a className="key" href={project.repo} target="_blank" rel="noreferrer" data-cell={`B${30 + number * 8}`} data-fx={`=REPO("${project.repo.split("/").pop()}")`}>Buka di GitHub</a>
        </div>

        <div className="project-show">
          <div
            className="device-area"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = event.clientX;
              viewRef.current?.hold();
            }}
            onPointerMove={(event) => {
              if (drag.current === null) return;
              viewRef.current?.drag(event.clientX - drag.current);
              drag.current = event.clientX;
            }}
            onPointerUp={release}
            onPointerCancel={release}
          >
            <img src={screen.src} alt={`${project.name}, layar ${screen.label}, memakai data contoh`} loading="lazy" draggable="false" />
          </div>
          <div className="screens">
            <div className="switcher" role="group" aria-label={`Layar ${project.name}`}>
              {project.screens.map((item, position) => (
                <button key={item.src} type="button" aria-pressed={position === index} onClick={() => choose(position)}>{item.label}</button>
              ))}
            </div>
            <button type="button" className="text-button" onClick={() => dialogRef.current.showModal()}>Perbesar</button>
          </div>
        </div>
      </div>

      <dialog ref={dialogRef} className="lightbox" aria-label={`${project.name}, ${screen.label}`} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <img src={screen.src} alt={`${project.name}, layar ${screen.label}, memakai data contoh`} loading="lazy" />
        <button type="button" className="key" onClick={() => dialogRef.current.close()}>Tutup</button>
      </dialog>
    </article>
  );
}

function Pivot() {
  const [ref, seen] = useInView();
  return (
    <div className={`pivot ${seen ? "in" : ""}`} ref={ref}>
      <Heading as="h3" lines={["Dipakai di mana"]} />
      <div className="pivot-scroll" tabIndex={0} role="group" aria-label="Tabel keahlian per proyek">
        <table>
          <thead><tr><td />{pivot.columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
          <tbody>
            {pivot.rows.map((row, rowIndex) => (
              <tr key={row.skill}>
                <th scope="row">{row.skill}</th>
                {row.used.map((used, column) => (
                  <td key={pivot.columns[column]}>
                    <span className={`cap ${used ? row.side : ""}`} style={{ "--i": rowIndex + column }}>
                      <span className="sr-only">{used ? "Dipakai" : "Tidak dipakai"}</span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="legend"><span className="cap debit" /> Kode <span className="cap kredit" /> Akuntansi</p>
    </div>
  );
}

export default function Projects() {
  return (
    <section id="proyek" data-sheet="proyek" className="projects">
      <KeyEdge />
      <div className="section-head wrap">
        <Heading lines={["Yang sudah", "saya bangun."]} />
        <p>Semua layar di bawah diambil dari aplikasinya langsung, memakai data contoh. Tarik perangkatnya untuk memutar.</p>
      </div>
      {projects.map((project, index) => <Project key={project.id} project={project} number={index + 1} />)}
      <div className="pivot-band">
        <KeyEdge />
        <div className="wrap"><Pivot /></div>
      </div>
    </section>
  );
}
