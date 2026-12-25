import { useEffect, useRef, useState } from "react";

/*
 * Tempat satu adegan 3D. Three.js dimuat setelah halaman tampil;
 * kalau WebGL tidak ada, `children` (gambar biasa) tetap terlihat.
 */
export default function Stage({ kind, options, className = "", onView, children, ...rest }) {
  const canvasRef = useRef(null);
  const watcher = useRef(null);
  const settings = useRef({ options, onView });
  settings.current = { options, onView };
  const [status, setStatus] = useState("memuat");

  useEffect(() => {
    let cancelled = false;
    let mounted = null;
    // Adegan baru dibangun saat pengunjung mendekat, bukan semuanya di awal.
    const near = new Promise((resolve) => {
      watcher.current = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) { watcher.current.disconnect(); resolve(); }
      }, { rootMargin: "150% 0px" });
      watcher.current.observe(canvasRef.current);
    });
    near.then(() => (cancelled ? Promise.reject(new Error("batal")) : import("../scene/index.js")))
      .then(async ({ mount }) => {
        await Promise.all([document.fonts.load('700 64px "Archivo Variable"'), document.fonts.load("64px Shrikhand")]).catch(() => {});
        if (cancelled) return;
        mounted = mount(canvasRef.current, kind, settings.current.options, () => setStatus("siap"));
        settings.current.onView?.(mounted.view);
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn("Adegan 3D tidak bisa dimuat:", error);
        setStatus("gagal");
      });
    return () => {
      cancelled = true;
      watcher.current?.disconnect();
      settings.current.onView?.(null);
      mounted?.unmount();
    };
  }, [kind]);

  return (
    <div className={`stage ${className}`} data-status={status} {...rest}>
      {children && <div className="stage-fallback">{children}</div>}
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
