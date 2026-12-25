import { useMemo, useRef, useState } from "react";
import Scene from "../film/Scene.jsx";

export default function Project({ project, id }) {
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
  const picture = `${project.name}, layar ${screen.label}, memakai data contoh`;
  const switcher = (
    <div className="switcher" role="group" aria-label={`Layar ${project.name}`}>
      {project.screens.map((item, position) => (
        <button key={item.src} type="button" aria-pressed={position === index} onClick={() => choose(position)}>{item.label}</button>
      ))}
    </div>
  );

  return (
    <section id={id} tabIndex={-1} className={`panel project world-${project.world} ${project.side < 0 ? "mirrored" : ""}`}>
      <Scene kind="world" options={options} onView={(view) => { viewRef.current = view; view?.select(index); }} />
      <div className="project-grid">
        <div className="project-copy">
          <p className="project-kind">{project.kind}</p>
          <h2>{project.name}</h2>
          <p className="project-line">{project.line}</p>
          <div className="actions">
            <button type="button" className="button" onClick={() => dialogRef.current.showModal()}>Lihat detail</button>
            <a className="button button-quiet" href={project.repo} target="_blank" rel="noreferrer">GitHub</a>
          </div>
        </div>
        <div className="project-show">
          <div
            className="device-area"
            onPointerDown={(event) => {
              // Di layar sentuh, geseran dipakai untuk pindah halaman.
              if (event.pointerType === "touch" || event.button) return;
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
            <img src={screen.src} alt={picture} loading="lazy" draggable="false" />
          </div>
          {switcher}
        </div>
      </div>

      <dialog
        ref={dialogRef} className={`detail detail-${project.device}`} aria-labelledby={`${id}-detail`}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      >
        <div className="detail-body">
          <button type="button" className="detail-close" onClick={() => dialogRef.current.close()}>Tutup</button>
          <div className="detail-copy">
            <h3 id={`${id}-detail`}>{project.name}</h3>
            <p>{project.summary}</p>
            <ul>{project.points.map((point) => <li key={point}>{point}</li>)}</ul>
            <p className="detail-stack">{project.stack.join(", ")}</p>
            <a className="button" href={project.repo} target="_blank" rel="noreferrer">Buka di GitHub</a>
          </div>
          <div className="detail-show">
            <img src={screen.src} alt={picture} loading="lazy" />
            {switcher}
          </div>
        </div>
      </dialog>
    </section>
  );
}
