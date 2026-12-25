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

// Urutan bingkai di strip film. `label` tercetak di tepi filmnya.
export const PAGES = [
  { id: "profil", label: "Fajar" },
  { id: "kenalan", label: "Kenalan" },
  { id: "proyek", label: "Dailybrew" },
  { id: "proyek-2", label: "Dailybrew Customer" },
  { id: "proyek-3", label: "NEXUS" },
  { id: "jurnal", label: "Coba sendiri" },
  { id: "riwayat", label: "Perjalanan" },
  { id: "kontak", label: "Kontak" },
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
