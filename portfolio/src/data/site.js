export const SITE = {
  name: "Muhammad Istiqlal Fajar Sya'bani",
  email: "ikuraru0824@gmail.com",
  cv: "/CV-Muhammad-Istiqlal.pdf",
  links: [
    { label: "GitHub", href: "https://github.com/beliviu" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/muhammad-istiqlal-fajar-sya-bani-5a3887335" },
    { label: "Instagram", href: "https://www.instagram.com/islfajaar_/" },
  ],
};

export const SHEETS = [
  { id: "profil", label: "Profil", fx: "=GABUNG(programmer; akuntansi)" },
  { id: "jurnal", label: "Jurnal", fx: "=SUM(debit) = SUM(kredit)" },
  { id: "proyek", label: "Proyek", fx: "=FILTER(repo; dibangun=BENAR)" },
  { id: "riwayat", label: "Riwayat", fx: "=URUTKAN(perjalanan; tahun)" },
  { id: "kontak", label: "Kontak", fx: "=KIRIM(pesan; Fajar)" },
];

// Harga awal per layanan.
export const SERVICES = [
  { id: "web", label: "Aplikasi web", price: 2500000 },
  { id: "keuangan", label: "Sistem keuangan", price: 4000000 },
  { id: "otomasi", label: "Otomasi laporan", price: 3000000 },
];
