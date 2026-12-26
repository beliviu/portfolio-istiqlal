import Lanyard from "../components/Lanyard.jsx";

export default function Meet() {
  return (
    <section id="kenalan" tabIndex={-1} className="panel meet">
      <Lanyard />
      <div className="meet-copy">
        <h2>Halo, saya Fajar.</h2>
        <p>Lulusan Rekayasa Perangkat Lunak SMKN 1 Cibinong, sekarang kuliah akuntansi di Universitas Tazkia.</p>
        <p>Kalau membuat aplikasi, saya memikirkan layarnya sekaligus angka di baliknya.</p>
        <p className="meet-open">Terbuka untuk freelance dan paruh waktu.</p>
      </div>
    </section>
  );
}
