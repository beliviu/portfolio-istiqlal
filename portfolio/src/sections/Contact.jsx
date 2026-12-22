import { useRef, useState } from "react";
import Heading from "../components/Heading.jsx";
import KeyEdge from "../components/KeyEdge.jsx";
import Stage from "../components/Stage.jsx";
import { SERVICES, SITE } from "../data/site.js";
import { formatRupiah } from "../lib/journal.js";

const FIELD = { variant: "closing" };
const BLUE_FIELD = { variant: "contact" };

export default function Contact() {
  const [chosen, setChosen] = useState(["web"]);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");
  const viewRef = useRef(null);
  // Setiap sentuhan di bagian ini mengirim riak ke hamparan tombol di belakangnya.
  const ripple = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    viewRef.current?.tap(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
  };
  const services = SERVICES.filter((service) => chosen.includes(service.id));
  const total = services.reduce((sum, service) => sum + service.price, 0);

  const toggle = (id) => setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const body = [
    "Halo Fajar,", "",
    services.length ? `Saya butuh: ${services.map((service) => service.label).join(", ")}.` : "Saya ingin berdiskusi soal proyek.",
    ...(total ? [`Estimasi awal dari situs: mulai ${formatRupiah(total)}.`] : []),
    ...(note.trim() ? ["", note.trim()] : []), "", "Terima kasih.",
  ].join("\r\n");
  const subject = services.length ? `Proyek: ${services.map((service) => service.label).join(", ")}` : "Diskusi proyek";
  const mail = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(SITE.email); setCopied("Email tersalin"); } catch { setCopied(SITE.email); }
    setTimeout(() => setCopied(""), 2400);
  };

  return (
    <>
      <section id="kontak" data-sheet="kontak" className="contact" onPointerDown={ripple}>
        <KeyEdge />
        <Stage kind="field" options={BLUE_FIELD} className="contact-stage" onView={(view) => { viewRef.current = view; }} />
        <div className="wrap contact-grid">
          <div>
            <Heading lines={["Mulai dari", "satu rumus."]} />
            <p>Pilih yang dibutuhkan, tulis ceritanya, lalu kirim. Biasanya saya balas dalam 1×24 jam.</p>
            <p className="contact-mail">{SITE.email}</p>
            <button type="button" className="key" onClick={copy}><span role="status">{copied || "Salin email"}</span></button>
          </div>

          <div className="quote">
            <fieldset>
              <legend>Kebutuhan</legend>
              {SERVICES.map((service) => (
                <label key={service.id} className="service">
                  <input type="checkbox" checked={chosen.includes(service.id)} onChange={() => toggle(service.id)} />
                  <span className="cap" aria-hidden="true" />
                  <span>{service.label}</span>
                  <span className="service-price">mulai {formatRupiah(service.price)}</span>
                </label>
              ))}
            </fieldset>
            <label className="note">Cerita singkat
              <textarea rows="3" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Misalnya: butuh kasir untuk dua cabang" />
            </label>
            <p className="quote-total"><span>Mulai dari</span><output>{total ? formatRupiah(total) : "Dibahas dulu"}</output></p>
            <a className="key key-main" href={mail}>Kirim lewat email</a>
          </div>
        </div>
      </section>

      <footer className="closing" data-sheet="kontak">
        <KeyEdge />
        <Stage kind="field" options={FIELD} className="closing-stage" />
        <div className="closing-copy">
          <p className="closing-title">Selisih: Rp0</p>
          <ul>{SITE.links.map((link) => <li key={link.label}><a href={link.href} target="_blank" rel="noreferrer">{link.label}</a></li>)}</ul>
          <small>© {new Date().getFullYear()} {SITE.name}</small>
        </div>
      </footer>
    </>
  );
}
