import { useCallback, useEffect, useRef, useState } from "react";
import { quality } from "./quality.js";
import { barrel, currentPanel, landing, mixHex, reelAt } from "./reel.js";

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export default function useReel(panels) {
  const mainRef = useRef(null);
  const wordsRef = useRef(null);
  const jump = useRef(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const main = mainRef.current;
    const words = wordsRef.current;
    const root = document.documentElement;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sections = [...main.children];
    let tops = [];
    let heights = [];
    let size = { width: 0, height: 0 };
    let request = 0;
    let motion = null; // perpindahan yang sedang berjalan
    let lastY = window.scrollY;
    let direction = 1;
    let idle = 0;
    let touching = false;
    let shownWord = -1;

    const measure = () => {
      size = { width: main.offsetWidth, height: window.innerHeight };
      tops = sections.map((section) => section.offsetTop);
      heights = sections.map((section) => section.offsetHeight);
      paint();
    };

    const paint = () => {
      const y = window.scrollY;
      const { width, height } = size;
      const now = reelAt(tops, y, height);
      const amount = calm.matches ? 0 : Math.max(now.amount, motion?.spin ?? 0);
      quality.reel = amount;
      setCurrent(currentPanel(tops, y, height));

      if (amount <= 0.001) {
        main.style.transform = "";
        for (const section of sections) section.style.clipPath = "";
        root.style.removeProperty("--backdrop");
        words.style.opacity = 0;
        shownWord = -1;
        return;
      }
      const small = width < 760 ? 0.6 : 0.42;
      main.style.transformOrigin = `50% ${y + height / 2}px`;
      main.style.transform = `scale(${1 - (1 - small) * amount})`;
      const centre = y + height / 2;
      sections.forEach((section, i) => {
        const near = tops[i] < centre + height * 1.7 && tops[i] + heights[i] > centre - height * 1.7;
        section.style.clipPath = near ? barrel({ top: tops[i], height: heights[i], width, centre, view: height, amount }) : "";
      });

      const middle = currentPanel(tops, y, height);
      const word = motion?.target ?? (now.edge ? (now.t > 0.5 ? now.edge : now.edge - 1) : middle);
      const other = now.edge ? now.edge - 1 : middle;
      const next = now.edge || middle;
      root.style.setProperty("--backdrop", mixHex(panels[other].backdrop, panels[next].backdrop, now.edge ? now.t : 1));
      words.style.opacity = Math.min(1, Math.max(0, amount * 1.8 - 0.7));
      words.style.setProperty("--apart", `${(1 - amount) * 90}px`);
      if (word !== shownWord) {
        shownWord = word;
        words.dataset.tone = panels[word].tone;
        words.children[0].textContent = panels[word].words[0];
        words.children[1].textContent = panels[word].words[1];
      }
    };

    const travel = (to, { target = null, duration = 620 } = {}) => {
      cancelAnimationFrame(motion?.request);
      if (calm.matches) { window.scrollTo(0, to); return; }
      const from = window.scrollY;
      const started = performance.now();
      motion = { target, spin: 0, request: 0 };
      const step = (time) => {
        const t = Math.min(1, Math.max(0, (time - started) / duration));
        if (target !== null) motion.spin = Math.min(1, t * 4, (1 - t) * 4) ** 0.7;
        window.scrollTo(0, from + (to - from) * ease(t));
        if (t < 1) { motion.request = requestAnimationFrame(step); schedule(); } else { motion = null; schedule(); }
      };
      motion.request = requestAnimationFrame(step);
    };
    const stop = () => { if (motion) { cancelAnimationFrame(motion.request); motion = null; schedule(); } };

    jump.current = (index) => {
      measure();
      const far = Math.abs(tops[index] - window.scrollY) / size.height;
      if (far < 0.02) return;
      travel(tops[index], { target: index, duration: Math.min(2300, 950 + far * 170) });
    };

    const settle = () => {
      if (motion || touching || calm.matches || document.activeElement?.matches("textarea, input")) return;
      const to = landing(tops, window.scrollY, size.height, direction);
      if (to !== null) travel(to);
    };
    const schedule = () => { request ||= requestAnimationFrame(() => { request = 0; paint(); }); };
    const onScroll = () => {
      const y = window.scrollY;
      if (y !== lastY) direction = Math.sign(y - lastY);
      lastY = y;
      schedule();
      clearTimeout(idle);
      idle = setTimeout(settle, 170);
    };
    const onTouch = (event) => {
      touching = event.touches.length > 0;
      if (touching) stop();
      clearTimeout(idle);
      if (!touching) idle = setTimeout(settle, 170);
    };

    const watch = new ResizeObserver(measure);
    sections.forEach((section) => watch.observe(section));
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("keydown", stop);
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchend", onTouch, { passive: true });
    window.addEventListener("touchcancel", onTouch, { passive: true });
    calm.addEventListener("change", measure);
    measure();
    // Tautan langsung seperti /#kontak dibuka tanpa animasi.
    const start = panels.findIndex((panel) => `#${panel.id}` === window.location.hash);
    if (start > 0) window.scrollTo(0, tops[start]);
    return () => {
      watch.disconnect();
      stop();
      clearTimeout(idle);
      cancelAnimationFrame(request);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("keydown", stop);
      for (const name of ["touchstart", "touchend", "touchcancel"]) window.removeEventListener(name, onTouch);
      calm.removeEventListener("change", measure);
    };
  }, [panels]);

  const go = useCallback((id) => {
    const index = panels.findIndex((panel) => panel.id === id);
    if (index < 0) return false;
    jump.current?.(index);
    return true;
  }, [panels]);
  return { mainRef, wordsRef, current, go };
}
