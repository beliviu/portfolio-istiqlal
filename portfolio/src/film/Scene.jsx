import { useEffect, useRef } from "react";
import { scenes } from "./registry.js";

// Penanda tak terlihat: "halaman ini memakai adegan 3D jenis `kind`".
export default function Scene({ kind, options, onView }) {
  const ref = useRef(null);
  const latest = useRef(onView);
  latest.current = onView;
  useEffect(() => {
    const page = ref.current.closest("section");
    scenes.set(page, { kind, options, onView: (view) => latest.current?.(view) });
    return () => { latest.current?.(null); scenes.delete(page); };
  }, [kind, options]);
  return <span ref={ref} hidden />;
}
