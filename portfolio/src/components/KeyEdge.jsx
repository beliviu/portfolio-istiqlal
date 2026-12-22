import { useEffect, useRef } from "react";

const COUNT = 46;
const seeds = Array.from({ length: COUNT }, (_, index) => {
  const value = Math.sin((index + 1) * 78.233) * 43758.5453;
  return value - Math.floor(value);
});

/* Batas antarbagian: deretan tombol berwarna bagian berikutnya yang naik bergelombang saat di-scroll. */
export default function KeyEdge() {
  const ref = useRef(null);

  useEffect(() => {
    const row = ref.current;
    const keys = [...row.children];
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let request = 0;
    const draw = () => {
      request = 0;
      const { bottom, height } = row.getBoundingClientRect();
      const progress = (window.innerHeight - bottom) / window.innerHeight;
      if (progress < -0.3 || progress > 1.2) return;
      const swell = calm.matches ? 0.3 : Math.sin(Math.min(1, Math.max(0, progress + 0.12)) * Math.PI);
      keys.forEach((key, index) => {
        const wave = Math.sin(index * 0.36 + progress * 7) * 0.5 + 0.5;
        key.style.transform = `translateY(${height * (1 - swell * (0.12 + wave * 0.5 + seeds[index] * 0.34))}px)`;
      });
    };
    const schedule = () => { request ||= requestAnimationFrame(draw); };
    draw();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return <div className="edge" ref={ref} aria-hidden="true">{seeds.map((seed) => <span key={seed} />)}</div>;
}
