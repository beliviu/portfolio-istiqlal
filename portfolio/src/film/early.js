/* Mengambil mesin 3D dan foto halaman pembuka secepatnya, sebelum React selesai memasang halamannya. */
export const BIG = Math.min(window.screen.width, window.screen.height) > 700;
export const engine = import("./engine.js");
engine.catch(() => {}); // kegagalannya ditangani di useFilm

if (!window.location.hash) {
  for (const name of BIG ? ["bumi-2048", "malam-4096", "awan-3072"] : ["bumi-1024", "malam-2048", "awan-1536"]) {
    const image = new Image();
    image.crossOrigin = "anonymous"; // sama dengan cara three.js memintanya, supaya tidak diunduh dua kali
    image.src = `/langit/${name}.webp`;
  }
}
