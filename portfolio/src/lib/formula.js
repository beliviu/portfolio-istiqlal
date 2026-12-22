/*
 * Isi baris rumus. Bisa menghitung (=2*(3+4)), menjumlah (=SUM(1;2;3)),
 * dan menjalankan perintah situs (=PROYEK(2), =CV()).
 * Rumus diurai sendiri, tidak memakai eval.
 */
export const COMMANDS = [
  { name: "PROFIL", hint: "Kembali ke atas", action: "go", target: "profil" },
  { name: "JURNAL", hint: "Pesan kopi, lihat jurnalnya", action: "go", target: "jurnal" },
  { name: "PROYEK", hint: "Lihat proyek, bisa =PROYEK(1) sampai (3)", action: "go", target: "proyek" },
  { name: "RIWAYAT", hint: "Sekolah, kerja, organisasi", action: "go", target: "riwayat" },
  { name: "KONTAK", hint: "Hitung estimasi dan kirim pesan", action: "go", target: "kontak" },
  { name: "CV", hint: "Unduh CV (PDF)", action: "cv" },
  { name: "LAMPU", hint: "Ganti terang / gelap", action: "theme" },
];

const PROJECT_COUNT = 3;
const error = (code, text) => ({ type: "error", text: `${code} ${text}` });

export function suggest(input) {
  const query = input.replace(/^=/, "").trim().toUpperCase();
  if (!query) return COMMANDS;
  return COMMANDS.filter((command) => command.name.startsWith(query.replace(/\(.*$/, "")));
}

export function run(input) {
  const source = input.trim().replace(/^=/, "").trim();
  if (!source) return error("#KOSONG!", "Tulis rumus dulu, misalnya =PROYEK(1)");

  const call = source.match(/^([a-z]+)\s*(?:\(\s*([^()]*)\s*\))?$/i);
  if (call) {
    const command = COMMANDS.find((item) => item.name === call[1].toUpperCase());
    if (command) {
      const argument = (call[2] ?? "").trim();
      if (command.name === "PROYEK" && argument) {
        const number = Number(argument);
        if (!Number.isInteger(number) || number < 1 || number > PROJECT_COUNT) {
          return error("#REF!", `Proyeknya nomor 1 sampai ${PROJECT_COUNT}`);
        }
        return { type: "go", target: `proyek-${number}` };
      }
      return { type: command.action, target: command.target };
    }
  }

  try {
    const value = calculate(source);
    if (!Number.isFinite(value)) return error("#DIV/0!", "Tidak bisa dibagi nol");
    const text = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 }).format(value);
    return { type: "value", text };
  } catch {
    return error("#NAMA?", "Rumus tidak dikenal. Coba =PROYEK(1) atau =2*(3+4)");
  }
}

export function calculate(source) {
  const tokens = source.match(/\d+(?:[.,]\d+)?|SUM|[-+*/()%;^]|\S/gi) ?? [];
  let position = 0;
  const peek = () => tokens[position];
  const take = (expected) => {
    if (tokens[position] !== expected) throw new SyntaxError(`Butuh ${expected}`);
    position += 1;
  };

  function expression() {
    let value = term();
    while (peek() === "+" || peek() === "-") {
      value = tokens[position++] === "+" ? value + term() : value - term();
    }
    return value;
  }
  function term() {
    let value = power();
    while (peek() === "*" || peek() === "/") {
      value = tokens[position++] === "*" ? value * power() : value / power();
    }
    return value;
  }
  function power() {
    if (peek() === "-") {
      position += 1;
      return -power();
    }
    const base = percent();
    if (peek() !== "^") return base;
    position += 1;
    return base ** power();
  }
  function percent() {
    let value = atom();
    while (peek() === "%") {
      position += 1;
      value /= 100;
    }
    return value;
  }
  function atom() {
    const token = tokens[position++];
    if (token === "(") {
      const value = expression();
      take(")");
      return value;
    }
    if (token?.toUpperCase() === "SUM") {
      take("(");
      let total = expression();
      while (peek() === ";") {
        position += 1;
        total += expression();
      }
      take(")");
      return total;
    }
    if (token && /^\d/.test(token)) return Number(token.replace(",", "."));
    throw new SyntaxError("Rumus tidak lengkap");
  }

  const value = expression();
  if (position !== tokens.length) throw new SyntaxError("Ada sisa rumus");
  return value;
}
