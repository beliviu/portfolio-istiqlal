import { useCallback, useEffect, useState } from "react";

const KEY = "lampu";
const COLORS = { terang: "#e4e9e1", gelap: "#0d1210" };

// Tema awal dipasang di index.html supaya tidak berkedip.
export default function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "terang");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COLORS[theme]);
    import("../scene/index.js").then(({ setSceneTheme }) => setSceneTheme(theme)).catch(() => {});
  }, [theme]);

  const toggle = useCallback(() => setTheme((current) => {
    const next = current === "terang" ? "gelap" : "terang";
    try { localStorage.setItem(KEY, next); } catch { /* mode privat */ }
    return next;
  }), []);
  return [theme, toggle];
}
