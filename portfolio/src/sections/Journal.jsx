import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Stage from "../components/Stage.jsx";
import { buildJournal, formatNumber, formatRupiah, MAX_QTY, MENU, sumSides } from "../lib/journal.js";

const FAKE = { id: "curang", code: "?", name: "Penjualan fiktif", side: "kredit", fake: true };
const SOURCE = "https://github.com/beliviu/Cafe-platform/blob/HEAD/supabase/usulan/07-akuntansi.sql";

export default function Journal() {
  const [quantities, setQuantities] = useState({ kopi: 1, matcha: 0, roti: 1 });
  const [method, setMethod] = useState("tunai");
  const [cheat, setCheat] = useState("tidak"); // tidak | masuk | ditolak
  const viewRef = useRef(null);
  const journal = useMemo(() => buildJournal(quantities, method), [quantities, method]);
  const empty = journal.lines.length === 0;
  const fake = useMemo(() => ({ ...FAKE, amount: Math.round((journal.total * 0.6) / 100) * 100 }), [journal.total]);
  const lines = useMemo(() => (cheat === "masuk" ? [...journal.lines, fake] : journal.lines), [cheat, fake, journal]);
  const sums = sumSides(lines);

  const paperRef = useRef(null);
  const paperHeight = useRef(0);
  const cash = method === "tunai" ? journal.total : 0;

  useEffect(() => { viewRef.current?.setLines(lines); }, [lines]);
  useEffect(() => { viewRef.current?.setOrder(quantities, cash); }, [quantities, cash]);
  // Struk keluar dari printer sejauh pertambahan panjangnya, tersendat seperti printer thermal.
  useLayoutEffect(() => {
    const paper = paperRef.current;
    const height = paper.offsetHeight;
    const feed = Math.max(28, height - paperHeight.current);
    const first = paperHeight.current === 0;
    paperHeight.current = height;
    if (first || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    paper.animate([{ transform: `translateY(${-feed}px)` }, { transform: "none" }], { duration: 260 + feed * 5, easing: `steps(${Math.ceil(feed / 7)}, end)` });
  }, [lines]);
  useEffect(() => {
    if (cheat !== "masuk") return undefined;
    const timer = setTimeout(() => setCheat("ditolak"), 2100);
    return () => clearTimeout(timer);
  }, [cheat]);

  const change = (id, amount) => {
    setCheat("tidak");
    setQuantities((current) => ({ ...current, [id]: Math.min(MAX_QTY, Math.max(0, current[id] + amount)) }));
  };

  return (
    <section id="jurnal" tabIndex={-1} className="panel journal">
      <Stage kind="scale" className="journal-stage" onView={(view) => { viewRef.current = view; view?.setLines(lines); view?.setOrder(quantities, cash); }} />
      <div className="journal-body">
      <div className="section-head">
        <h2>Silakan pesan dulu.</h2>
        <p>Di Dailybrew, tiap pesanan langsung jadi jurnal yang selalu seimbang. Coba pesan, lalu coba curangi.</p>
      </div>

      <div className="journal-grid">
        <div className="order">
          <ul className="menu">
            {MENU.map((item, index) => (
              <li key={item.id} data-cell={`B${14 + index}`} data-fx={`=${quantities[item.id]} * ${formatNumber(item.price)}`}>
                <span className="menu-name">{item.name}<small>{formatRupiah(item.price)}</small></span>
                <span className="stepper">
                  <button type="button" onClick={() => change(item.id, -1)} disabled={quantities[item.id] === 0} aria-label={`Kurangi ${item.name}`}>−</button>
                  <output aria-label={`Jumlah ${item.name}`}>{quantities[item.id]}</output>
                  <button type="button" onClick={() => change(item.id, 1)} disabled={quantities[item.id] === MAX_QTY} aria-label={`Tambah ${item.name}`}>+</button>
                </span>
              </li>
            ))}
          </ul>
          <fieldset className="switcher">
            <legend className="sr-only">Cara bayar</legend>
            {[["tunai", "Tunai"], ["qris", "QRIS"]].map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="bayar" checked={method === value} onChange={() => { setCheat("tidak"); setMethod(value); }} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
        </div>

        <div className="scale-area" aria-hidden="true" />

        <div className="ledger-area">
          <div className="printer" aria-hidden="true" />
          <div className="receipt"><div className="receipt-paper" ref={paperRef}>
          <table className="ledger">
            <caption className="sr-only">Jurnal pesanan</caption>
            <thead><tr><th scope="col">Akun</th><th scope="col">Debit</th><th scope="col">Kredit</th></tr></thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id} className={`is-${line.side} ${line.fake ? "is-fake" : ""}`}>
                  <th scope="row"><small>{line.code}</small>{line.name}</th>
                  <td>{line.side === "debit" ? formatNumber(line.amount) : ""}</td>
                  <td>{line.side === "kredit" ? formatNumber(line.amount) : ""}</td>
                </tr>
              ))}
              {empty && <tr><td colSpan="3" className="ledger-empty">Belum ada pesanan. Tambah satu menu dulu.</td></tr>}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th><td>{formatNumber(sums.debit)}</td><td>{formatNumber(sums.kredit)}</td>
              </tr>
            </tfoot>
          </table>

          <div className="verdict" role="status" data-state={cheat}>
            {cheat === "tidak" && <p>{empty ? "Belum ada jurnal." : "Seimbang. Jurnal tersimpan."}</p>}
            {cheat === "masuk" && <p>Memeriksa jurnal…</p>}
            {cheat === "ditolak" && (
              <p><b>Jurnal tidak seimbang: debit {formatNumber(journal.debit)} ≠ kredit {formatNumber(journal.kredit + fake.amount)}</b> Ditolak, baris palsunya dibuang.</p>
            )}
          </div>
          </div></div>
          <button type="button" className="button" disabled={empty || cheat === "masuk"} onClick={() => setCheat("masuk")}>
            Selipkan penjualan fiktif
          </button>
          <p className="journal-source">Menu dan harga hanya contoh. <a href={SOURCE} target="_blank" rel="noreferrer">Baca kode aslinya</a></p>
        </div>
      </div>
      </div>
    </section>
  );
}
