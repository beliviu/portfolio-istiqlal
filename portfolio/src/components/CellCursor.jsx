import { useEffect, useRef } from "react";

/* Kotak seleksi spreadsheet: meluncur ke elemen [data-fx] yang disorot atau difokus. */
export default function CellCursor({ onCell }) {
  const boxRef = useRef(null);
  const callback = useRef(onCell);
  callback.current = onCell;

  useEffect(() => {
    const box = boxRef.current;
    let target = null;
    let placed = false;

    const place = () => {
      if (!target?.isConnected) { box.classList.remove("on"); placed = false; return; }
      const rect = target.getBoundingClientRect();
      const fixed = Boolean(target.closest(".bar, .tabs"));
      box.style.position = fixed ? "fixed" : "absolute";
      // Warna kotak mengikuti bagian yang sedang disorot, supaya terlihat di latar apa pun.
      box.style.setProperty("--cursor", getComputedStyle(target).getPropertyValue("--focus"));
      const x = rect.left + (fixed ? 0 : window.scrollX) - 6;
      const y = rect.top + (fixed ? 0 : window.scrollY) - 6;
      if (!placed) box.style.transition = "none";
      box.style.width = `${rect.width + 12}px`;
      box.style.height = `${rect.height + 12}px`;
      box.style.transform = `translate(${x}px, ${y}px)`;
      if (!placed) { box.getBoundingClientRect(); box.style.transition = ""; placed = true; }
      box.classList.add("on");
    };
    const choose = (event) => {
      if (event.pointerType === "touch") return;
      const next = event.target.closest?.("[data-fx]") ?? null;
      if (next === target) return;
      if (Boolean(target?.closest(".bar, .tabs")) !== Boolean(next?.closest(".bar, .tabs"))) placed = false;
      target = next;
      place();
      callback.current(next ? { ref: next.dataset.cell, fx: next.dataset.fx } : null);
    };

    // Rumus bisa berubah karena kliknya sendiri, misalnya saat kartu dibalik.
    const refresh = () => setTimeout(() => {
      if (target?.isConnected) callback.current({ ref: target.dataset.cell, fx: target.dataset.fx });
    }, 0);

    document.addEventListener("pointerover", choose);
    document.addEventListener("click", refresh);
    document.addEventListener("focusin", choose);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerover", choose);
      document.removeEventListener("focusin", choose);
      document.removeEventListener("click", refresh);
      window.removeEventListener("resize", place);
    };
  }, []);

  return <div className="cursor" ref={boxRef} aria-hidden="true" />;
}
