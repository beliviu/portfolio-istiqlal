import { useRef, useState } from "react";
import Heading from "../components/Heading.jsx";
import KeyEdge from "../components/KeyEdge.jsx";
import Lanyard from "../components/Lanyard.jsx";
import Stage from "../components/Stage.jsx";
import { SITE } from "../data/site.js";

const MIN = 62;
const MAX = 125;
const FIELD = { variant: "hero" };

function ColumnHandle({ width, onChange }) {
  const drag = useRef(null);
  const set = (value) => onChange(Math.round(Math.min(MAX, Math.max(MIN, value))));
  return (
    <span
      className="column-handle"
      role="slider"
      tabIndex={0}
      aria-label="Lebar kolom judul"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={width}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, width };
      }}
      onPointerMove={(event) => { if (drag.current) set(drag.current.width + (event.clientX - drag.current.x) / 4); }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[event.key];
        if (step) { event.preventDefault(); set(width + step); }
      }}
    />
  );
}

export default function Profile() {
  const [width, setWidth] = useState(106);
  const viewRef = useRef(null);
  const tap = (event) => {
    if (event.target.closest("a, button, h1, p")) return;
    const rect = event.currentTarget.getBoundingClientRect();
    viewRef.current?.tap(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
  };

  return (
    <section id="profil" data-sheet="profil">
      <div className="hero" onPointerDown={tap}>
        <Stage kind="field" options={FIELD} className="hero-stage" onView={(view) => { viewRef.current = view; }} />
        <div className="hero-copy">
          <p className="hero-name">{SITE.name}</p>
          <div className="hero-title">
            <h1 style={{ "--w": `${width}%` }} data-cell="B2" data-fx="=GABUNG(kode; akuntansi)">
              <span>Kode yang </span><span>selalu </span><span>balance.</span>
            </h1>
            <ColumnHandle width={width} onChange={setWidth} />
          </div>
          <p className="hero-text">Saya membangun aplikasi web dan mobile yang angkanya benar sampai ke jurnalnya.</p>
          <div className="actions">
            <a className="key key-main" href="#proyek" data-cell="B5" data-fx="=PROYEK()">Lihat proyek</a>
            <a className="key" href={SITE.cv} download data-cell="C5" data-fx="=CV()">Unduh CV</a>
          </div>
        </div>
      </div>

      <div className="about">
        <KeyEdge />
        <div className="about-grid wrap">
          <Lanyard />
          <div className="folio">
            <Heading lines={["Programmer yang", "membaca neraca."]} />
            <p>Saya belajar Rekayasa Perangkat Lunak di SMKN 1 Cibinong, magang di PT Indomedia Global, lalu masuk S1 Akuntansi di Universitas Tazkia.</p>
            <p>Jadi waktu membuat aplikasi, saya memikirkan layarnya sekaligus jurnal di belakangnya: uang masuk ke akun mana, pajaknya ke mana, dan apakah kedua sisinya sama.</p>
            <p className="status">Terbuka untuk freelance dan kerja paruh waktu</p>
            <span className="stamp" aria-hidden="true">Seimbang</span>
          </div>
        </div>
      </div>
    </section>
  );
}
