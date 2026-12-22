import { useEffect, useRef, useState } from "react";

/*
 * Tempat satu adegan 3D. Three.js dimuat setelah halaman tampil;
 * kalau WebGL tidak ada, `children` (gambar biasa) tetap terlihat.
 */
export default function Stage({ kind, options, className = "", onView, children, ...rest }) {
  const canvasRef = useRef(null);
  const settings = useRef({ options, onView });
  settings.current = { options, onView };
  const [status, setStatus] = useState("memuat");

  useEffect(() => {
    let cancelled = false;
    let mounted = null;
    import("../scene/index.js")
      .then(async ({ mount }) => {
        await document.fonts.load('700 64px "Archivo Variable"').catch(() => {});
        if (cancelled) return;
        mounted = mount(canvasRef.current, kind, settings.current.options, () => setStatus("siap"));
        settings.current.onView?.(mounted.view);
      })
      .catch((error) => {
        console.warn("Adegan 3D tidak bisa dimuat:", error);
        if (!cancelled) setStatus("gagal");
      });
    return () => {
      cancelled = true;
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
