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

/*
 * Urutan panel di halaman. `words` muncul di kiri dan kanan gulungan, `backdrop` warna di belakangnya,
 * `tone` warna tulisannya.
 */
export const PANELS = [
  { id: "profil", words: ["Selamat", "pagi"], backdrop: "#f6b58d", tone: "gelap" },
  { id: "kenalan", words: ["Kenalan", "dulu"], backdrop: "#bfe3d6", tone: "gelap" },
  { id: "proyek", words: ["Karya", "satu"], backdrop: "#f3a26d", tone: "gelap" },
  { id: "proyek-2", words: ["Karya", "dua"], backdrop: "#ffd08a", tone: "gelap" },
  { id: "proyek-3", words: ["Karya", "tiga"], backdrop: "#b9b1f0", tone: "gelap" },
  { id: "jurnal", words: ["Coba", "sendiri"], backdrop: "#ffe0a0", tone: "gelap" },
  { id: "riwayat", words: ["Sejauh", "ini"], backdrop: "#ff9d84", tone: "gelap" },
  { id: "kontak", words: ["Ngobrol,", "yuk"], backdrop: "#17265c", tone: "terang" },
];

export const MENU_LINKS = [
  { id: "kenalan", label: "Kenalan", covers: ["kenalan"] },
  { id: "proyek", label: "Karya", covers: ["proyek", "proyek-2", "proyek-3"] },
  { id: "jurnal", label: "Coba", covers: ["jurnal"] },
  { id: "riwayat", label: "Perjalanan", covers: ["riwayat"] },
  { id: "kontak", label: "Kontak", covers: ["kontak"] },
];

// Harga awal per layanan.
export const SERVICES = [
  { id: "web", label: "Aplikasi web", price: 2500000 },
  { id: "keuangan", label: "Sistem keuangan", price: 4000000 },
  { id: "otomasi", label: "Otomasi laporan", price: 3000000 },
];
