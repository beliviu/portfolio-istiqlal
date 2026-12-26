import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { projects } from "../data/projects.js";
import { releaseOf } from "../film/motion.js";
import { sides } from "../film/registry.js";
import Scene from "../film/Scene.jsx";

const LAST = projects.length - 1;
// #proyek, #proyek-2, #proyek-3 membuka halaman ini langsung di proyeknya.
const fromHash = () => { const found = /^#proyek(?:-(\d))?$/.exec(window.location.hash); return found ? Math.min(LAST, Math.max(0, (found[1] ?? 1) - 1)) : -1; };
const hashOf = (index) => (index ? `#proyek-${index + 1}` : "#proyek");

function Detail({ project, screen, choose, chosen, dialogRef }) {
  const picture = project.screens[screen];
  return (
    <dialog
      ref={dialogRef} className={`detail detail-${project.device}`} aria-labelledby={`${project.id}-detail`}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="detail-body">
        <button type="button" className="detail-close" onClick={() => dialogRef.current.close()}>Tutup</button>
        <div className="detail-copy">
          <h3 id={`${project.id}-detail`}>{project.name}</h3>
          <p>{project.summary}</p>
          <ul>{project.points.map((point) => <li key={point}>{point}</li>)}</ul>
          <p className="detail-stack">{project.stack.join(", ")}</p>
          <a className="button" href={project.repo} target="_blank" rel="noreferrer">Buka di GitHub</a>
        </div>
        <div className="detail-show">
          <img src={picture.src} alt={`${project.name}, layar ${picture.label}, memakai data contoh`} loading="lazy" />
          <Tabs project={project} chosen={chosen} choose={choose} />
        </div>
      </div>
    </dialog>
  );
}

function Tabs({ project, chosen, choose }) {
  return (
    <div className="tabs" role="group" aria-label={`Layar ${project.name}`}>
      {project.screens.map((item, index) => (
        <button key={item.src} type="button" aria-pressed={index === chosen} onClick={() => choose(index)}>{item.label}</button>
      ))}
    </div>
  );
}

export default function Works() {
  const [at, setAt] = useState(() => Math.max(0, fromHash()));
  const [picked, setPicked] = useState(() => projects.map(() => 0));
  const pageRef = useRef(null);
  const viewRef = useRef(null);
  const now = useRef(at);
  const drag = useRef(null);
  const dialogs = useRef(projects.map(() => ({ current: null })));
  const options = useMemo(() => ({ projects, at: now.current }), []);

  const move = useCallback((wanted) => {
    const to = Math.min(LAST, Math.max(0, wanted));
    viewRef.current?.go(to);
    if (to === now.current) return;
    now.current = to;
    setAt(to);
    window.history.replaceState(null, "", hashOf(to));
  }, []);

  useEffect(() => {
    const page = pageRef.current;
    sides.set(page, { step: (direction) => move(now.current + direction), lean: (amount) => viewRef.current?.lean(amount), hash: () => hashOf(now.current) });
    const onHash = () => { const wanted = fromHash(); if (wanted >= 0) move(wanted); };
    window.addEventListener("hashchange", onHash);
    return () => { sides.delete(page); window.removeEventListener("hashchange", onHash); };
  }, [move]);

  const choose = (index, screen) => {
    setPicked((current) => current.map((value, i) => (i === index ? screen : value)));
    viewRef.current?.select(index, screen);
  };
  const release = (event) => {
    if (!drag.current) return;
    const { x, time } = drag.current;
    drag.current = null;
    const moved = x - event.clientX;
    const direction = event.type === "pointerup" ? releaseOf(moved, moved / Math.max(16, event.timeStamp - time), event.currentTarget.clientWidth) : 0;
    if (direction) move(now.current + direction); else viewRef.current?.lean(0);
  };

  return (
    <section id="proyek" ref={pageRef} tabIndex={-1} className="panel works">
      <Scene kind="karya" options={options} onView={(view) => { viewRef.current = view; if (view) { view.go(now.current); picked.forEach((screen, index) => view.select(index, screen)); } }} />
      <h2 className="sr-only">Karya</h2>
      <div className="works-head">
        {projects.map((project, index) => (
          <div key={project.id} className="work" data-active={index === at || undefined} data-side={index < at ? "kiri" : "kanan"} inert={index === at ? undefined : ""}>
            <h3>{project.name}</h3>
            <p>{project.line}</p>
          </div>
        ))}
      </div>
      <div
        className="works-stage"
        onPointerDown={(event) => {
          // Jari sudah diurus strip film; ini untuk menyeret dengan tetikus.
          if (event.pointerType === "touch" || event.button) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, time: event.timeStamp };
        }}
        onPointerMove={(event) => { if (drag.current) viewRef.current?.lean((drag.current.x - event.clientX) / event.currentTarget.clientWidth); }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className="work-area" aria-hidden="true" />
        <img className="work-photo" src={projects[at].screens[picked[at]].src} alt={`${projects[at].name}, layar ${projects[at].screens[picked[at]].label}, memakai data contoh`} loading="lazy" draggable="false" />
      </div>
      <div className="works-foot">
        <div className="works-tabs">
          {projects.map((project, index) => (
            <div key={project.id} className="work" data-active={index === at || undefined} inert={index === at ? undefined : ""}>
              <Tabs project={project} chosen={picked[index]} choose={(screen) => choose(index, screen)} />
            </div>
          ))}
        </div>
        <nav className="works-nav" aria-label="Pilih proyek">
          <button type="button" className="works-arrow" onClick={() => move(at - 1)} disabled={at === 0} aria-label="Proyek sebelumnya"><i aria-hidden="true" /></button>
          <ol>
            {projects.map((project, index) => (
              <li key={project.id}><button type="button" aria-current={index === at || undefined} aria-label={project.name} onClick={() => move(index)}><i aria-hidden="true" /></button></li>
            ))}
          </ol>
          <button type="button" className="works-arrow is-next" onClick={() => move(at + 1)} disabled={at === LAST} aria-label="Proyek berikutnya"><i aria-hidden="true" /></button>
        </nav>
        <div className="actions">
          <button type="button" className="button" onClick={() => dialogs.current[at].current.showModal()}>Lihat detail</button>
          <a className="button button-quiet" href={projects[at].repo} target="_blank" rel="noreferrer">GitHub</a>
        </div>
      </div>
      {projects.map((project, index) => (
        <Detail key={project.id} project={project} screen={picked[index]} chosen={picked[index]} choose={(screen) => choose(index, screen)} dialogRef={dialogs.current[index]} />
      ))}
    </section>
  );
}
