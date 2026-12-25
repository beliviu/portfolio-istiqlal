import { useState } from "react";
import Stage from "../components/Stage.jsx";
import { SERVICES, SITE } from "../data/site.js";
import { formatRupiah } from "../lib/journal.js";

const OPTIONS = { shot: "night", time: 4 };

export default function Contact() {
  const [chosen, setChosen] = useState([]);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");
  const services = SERVICES.filter((service) => chosen.includes(service.id));

  const toggle = (id) => setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const body = [
    "Halo Fajar,", "",
    services.length ? `Saya butuh: ${services.map((service) => service.label).join(", ")}.` : "Saya ingin berdiskusi soal proyek.",
    ...(note.trim() ? ["", note.trim()] : []), "", "Terima kasih.",
  ].join("\r\n");
  const subject = services.length ? `Proyek: ${services.map((service) => service.label).join(", ")}` : "Diskusi proyek";
  const mail = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const copy = async () => {
    try { await navigator.clipboard.writeText(SITE.email); setCopied("Tersalin"); } catch { setCopied("Belum tersalin"); }
    setTimeout(() => setCopied(""), 2400);
  };

  return (
    <section id="kontak" tabIndex={-1} className="panel contact">
      <Stage kind="sawah" options={OPTIONS} className="fill-stage" />
      <div className="contact-copy">
        <h2>Ngobrol, yuk.</h2>
        <p>Lampu saung masih nyala. Biasanya saya balas dalam 1×24 jam.</p>
        <fieldset>
          <legend>Butuh apa?</legend>
          {SERVICES.map((service) => (
            <label key={service.id} className="need">
              <input type="checkbox" checked={chosen.includes(service.id)} onChange={() => toggle(service.id)} />
              <span>{service.label}<small>mulai {formatRupiah(service.price)}</small></span>
            </label>
          ))}
        </fieldset>
        <label className="note">Ceritanya
          <textarea rows="2" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Misalnya: butuh kasir untuk dua cabang" />
        </label>
        <div className="actions">
          <a className="button" href={mail}>Kirim lewat email</a>
          <button type="button" className="button button-quiet" onClick={copy}><span role="status">{copied || "Salin alamat email"}</span></button>
        </div>
        <p className="contact-mail">{SITE.email}</p>
      </div>
      <footer>
        <ul>{SITE.links.map((link) => <li key={link.label}><a href={link.href} target="_blank" rel="noreferrer">{link.label}</a></li>)}</ul>
        <small>© {new Date().getFullYear()} {SITE.name}</small>
      </footer>
    </section>
  );
}
