/*
 * Aturan posting jurnal, disederhanakan dari akuntansi Dailybrew
 * (Cafe-platform/supabase/usulan/07-akuntansi.sql). Kode dan nama akun sama dengan aslinya.
 */
export const MENU = [
  { id: "kopi", name: "Es Kopi Susu", price: 24000, cost: 8500 },
  { id: "matcha", name: "Matcha Latte", price: 30000, cost: 11500 },
  { id: "roti", name: "Banana Bread", price: 22000, cost: 9000 },
];

export const TAX_RATE = 0.1;
export const MAX_QTY = 9;

export const ACCOUNTS = {
  "1-1100": "Kas",
  "1-1150": "Saldo QRIS & e-wallet",
  "1-1300": "Piutang pesanan",
  "1-1400": "Persediaan bahan",
  "2-1200": "Utang pajak (PB1)",
  "4-1000": "Penjualan",
  "5-1000": "HPP bahan",
};

const CASH_ACCOUNT = { tunai: "1-1100", qris: "1-1150" };

export function buildJournal(quantities, method = "tunai") {
  let sales = 0;
  let cost = 0;
  for (const item of MENU) {
    const quantity = quantities[item.id] ?? 0;
    sales += item.price * quantity;
    cost += item.cost * quantity;
  }
  const tax = Math.round(sales * TAX_RATE);
  const total = sales + tax;

  const lines = [
    { id: "piutang-d", code: "1-1300", side: "debit", amount: total },
    { id: "jual", code: "4-1000", side: "kredit", amount: sales },
    { id: "pajak", code: "2-1200", side: "kredit", amount: tax },
    { id: "hpp", code: "5-1000", side: "debit", amount: cost },
    { id: "stok", code: "1-1400", side: "kredit", amount: cost },
    { id: "kas", code: CASH_ACCOUNT[method], side: "debit", amount: total },
    { id: "piutang-k", code: "1-1300", side: "kredit", amount: total },
  ]
    .filter((line) => line.amount > 0)
    .map((line) => ({ ...line, name: ACCOUNTS[line.code] }));

  return { lines, total, ...sumSides(lines) };
}

export function sumSides(lines) {
  let debit = 0;
  let kredit = 0;
  for (const line of lines) {
    if (line.side === "debit") debit += line.amount;
    else kredit += line.amount;
  }
  return { debit, kredit, balanced: debit === kredit };
}

const rupiah = new Intl.NumberFormat("id-ID");
export const formatNumber = (value) => rupiah.format(value);
export const formatRupiah = (value) => `Rp${rupiah.format(value)}`;
