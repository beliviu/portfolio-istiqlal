export const projects = [
  {
    id: "dailybrew",
    name: "Dailybrew",
    kind: "Platform kafe",
    summary: "Kasir, dapur, stok, dan pembukuan kafe dalam satu sistem. Owner melihat laporan, staff mengurus pesanan, dan jurnalnya terisi sendiri.",
    points: [
      "Jurnal double-entry otomatis dari pesanan, pembayaran, dan stok. Semua laporan dihitung dari jurnal.",
      "Papan pesanan staff, kasir, struk ke printer thermal, dan pembayaran QRIS lewat Midtrans.",
      "Dashboard admin terpisah untuk langganan kafe, tagihan, log audit, dan login dua langkah.",
    ],
    stack: ["React", "Vite", "Supabase", "PostgreSQL", "Midtrans"],
    repo: "https://github.com/beliviu/Cafe-platform",
    device: "laptop",
    side: 1,
    screens: [
      { label: "Dashboard", src: "/karya/cafe-dashboard.webp" },
      { label: "Keuangan", src: "/karya/cafe-keuangan.webp" },
      { label: "Jurnal", src: "/karya/cafe-jurnal.webp" },
      { label: "Papan pesanan", src: "/karya/cafe-staff.webp" },
    ],
  },
  {
    id: "dailybrew-app",
    name: "Dailybrew Customer",
    kind: "Aplikasi mobile",
    summary: "Aplikasi pelanggan untuk Dailybrew. Scan QR di meja, pilih menu, lalu pantau pesanan sampai siap.",
    points: [
      "Tamu bisa pesan dari QR meja tanpa membuat akun.",
      "Voucher, poin, dan tingkat member untuk pelanggan yang masuk.",
      "Harga akhir, diskon, dan pajak dihitung di database, jadi angka di checkout sama dengan di kasir.",
    ],
    stack: ["React Native", "Expo", "Supabase"],
    repo: "https://github.com/beliviu/Cafe-platform-app",
    device: "phone",
    side: -1,
    screens: [
      { label: "Beranda", src: "/karya/app-home.webp" },
      { label: "Menu", src: "/karya/app-menu.webp" },
      { label: "Voucher", src: "/karya/app-voucher.webp" },
      { label: "Poin", src: "/karya/app-poin.webp" },
    ],
  },
  {
    id: "nexus",
    name: "NEXUS",
    kind: "Produktivitas pribadi",
    summary: "Satu ruang untuk tugas, jadwal, kebiasaan, keuangan pribadi, dan catatan kuliah, dengan suasana yang mengikuti jam.",
    points: [
      "Tulis satu kalimat, NEXUS memecahnya jadi tugas, jadwal, atau pengeluaran untuk diperiksa dulu.",
      "Catatan kuliah di kanvas bebas, peta pengetahuan, dan Mind Palace 3D.",
      "Bisa dipasang di HP, dengan pengingat dan bot Telegram.",
    ],
    stack: ["React", "Three.js", "Tiptap", "Supabase", "Gemini"],
    repo: "https://github.com/beliviu/Nexus_App",
    device: "laptop",
    side: 1,
    screens: [
      { label: "Beranda", src: "/karya/nexus-home.webp" },
      { label: "Keuangan", src: "/karya/nexus-finance.webp" },
      { label: "Kebiasaan", src: "/karya/nexus-growth.webp" },
      { label: "Dashboard", src: "/karya/nexus-dashboard.webp" },
    ],
  },
];

export const pivot = {
  columns: ["Dailybrew", "Customer", "NEXUS", "Situs ini"],
  rows: [
    { skill: "React", side: "debit", used: [1, 1, 1, 1] },
    { skill: "React Native", side: "debit", used: [0, 1, 0, 0] },
    { skill: "Supabase & PostgreSQL", side: "debit", used: [1, 1, 1, 0] },
    { skill: "Three.js", side: "debit", used: [0, 0, 1, 1] },
    { skill: "Pembukuan double-entry", side: "kredit", used: [1, 0, 0, 1] },
    { skill: "HPP & persediaan", side: "kredit", used: [1, 0, 0, 1] },
    { skill: "Pajak penjualan", side: "kredit", used: [1, 0, 0, 1] },
    { skill: "Arus uang pribadi", side: "kredit", used: [0, 0, 1, 0] },
  ],
};
