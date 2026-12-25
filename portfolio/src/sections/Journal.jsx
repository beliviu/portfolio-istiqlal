import { useEffect, useMemo, useRef, useState } from "react";
import Scene from "../film/Scene.jsx";
import { buildJournal, formatNumber, formatRupiah, MAX_QTY, MENU, sumSides } from "../lib/journal.js";

const FAKE = { id: "curang", name: "Penjualan fiktif", side: "kredit", fake: true };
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

  const dialogRef = useRef(null);
  const cash = method === "tunai" ? journal.total : 0;

  useEffect(() => { viewRef.current?.setLines(lines); }, [lines]);
  useEffect(() => { viewRef.current?.setOrder(quantities, cash); }, [quantities, cash]);
  useEffect(() => {
    if (cheat !== "masuk") return undefined;
    const timer = setTimeout(() => setCheat("ditolak"), 2100);
    return () => clearTimeout(timer);
  }, [cheat]);

  const change = (id, amount) => {
    setCheat("tidak");
    setQuantities((current) => ({ ...current, [id]: Math.min(MAX_QTY, Math.max(0, current[id] + amount)) }));
  };

  const [state, status] = {
    tidak: empty ? ["kosong", "Tambah satu menu dulu."] : ["seimbang", "Seimbang, tersimpan."],
    masuk: ["periksa", "Memeriksa penjualan fiktif…"],
    ditolak: ["ditolak", "Tidak seimbang. Penjualan fiktifnya ditolak."],
  }[cheat];

  return (
    <section id="jurnal" tabIndex={-1} className="panel journal">
      <Scene kind="scale" onView={(view) => { viewRef.current = view; view?.setLines(lines); view?.setOrder(quantities, cash); }} />
      <div className="journal-head">
        <h2>Silakan pesan dulu.</h2>
        <p>Di Dailybrew, tiap pesanan langsung jadi jurnal yang selalu seimbang. Coba pesan, lalu coba curangi.</p>
      </div>
      <div className="scale-area" aria-hidden="true" />

      <div className="order">
        <ul className="menu">
          {MENU.map((item) => (
            <li key={item.id}>
              <span className="menu-name">{item.name}<small>{formatRupiah(item.price)}</small></span>
              <span className="stepper">
                <button type="button" onClick={() => change(item.id, -1)} disabled={quantities[item.id] === 0} aria-label={`Kurangi ${item.name}`}>−</button>
                <output aria-label={`Jumlah ${item.name}`}>{quantities[item.id]}</output>
                <button type="button" onClick={() => change(item.id, 1)} disabled={quantities[item.id] === MAX_QTY} aria-label={`Tambah ${item.name}`}>+</button>
              </span>
            </li>
          ))}
        </ul>
        <div className="order-row">
          <fieldset className="switcher">
            <legend className="sr-only">Cara bayar</legend>
            {[["tunai", "Tunai"], ["qris", "QRIS"]].map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="bayar" checked={method === value} onChange={() => { setCheat("tidak"); setMethod(value); }} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="button button-quiet" onClick={() => dialogRef.current.showModal()}>Buka struk</button>
        </div>
      </div>

      <div className="audit" data-state={state}>
        <dl>
          <div><dt>Debit</dt><dd>{formatNumber(sums.debit)}</dd></div>
          <div><dt>Kredit</dt><dd>{formatNumber(sums.kredit)}</dd></div>
        </dl>
        <p role="status">{status}</p>
        <button type="button" className="button" disabled={empty || cheat === "masuk"} onClick={() => setCheat("masuk")}>Coba curangi</button>
      </div>

      <dialog ref={dialogRef} className="struk" aria-label="Struk dan jurnal pesanan" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="struk-body">
          <button type="button" className="detail-close" onClick={() => dialogRef.current.close()}>Tutup</button>
          <div className="receipt"><div className="receipt-paper">
            <table className="ledger">
              <caption className="sr-only">Jurnal pesanan</caption>
              <thead><tr><th scope="col">Akun</th><th scope="col">Debit</th><th scope="col">Kredit</th></tr></thead>
              <tbody>
                {journal.lines.map((line) => (
                  <tr key={line.id} className={`is-${line.side}`}>
                    <th scope="row"><small>{line.code}</small>{line.name}</th>
                    <td>{line.side === "debit" ? formatNumber(line.amount) : ""}</td>
                    <td>{line.side === "kredit" ? formatNumber(line.amount) : ""}</td>
                  </tr>
                ))}
                {empty && <tr><td colSpan="3" className="ledger-empty">Belum ada pesanan. Tambah satu menu dulu.</td></tr>}
              </tbody>
              <tfoot><tr><th scope="row">Total</th><td>{formatNumber(journal.debit)}</td><td>{formatNumber(journal.kredit)}</td></tr></tfoot>
            </table>
            <p className="journal-source">Menu dan harga hanya contoh. <a href={SOURCE} target="_blank" rel="noreferrer">Baca kode aslinya</a></p>
          </div></div>
        </div>
      </dialog>
    </section>
  );
}
