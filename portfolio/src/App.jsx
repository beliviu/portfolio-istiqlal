import { useCallback, useEffect, useState } from "react";
import CellCursor from "./components/CellCursor.jsx";
import FormulaBar from "./components/FormulaBar.jsx";
import SheetTabs from "./components/SheetTabs.jsx";
import { SHEETS, SITE } from "./data/site.js";
import useTheme from "./lib/useTheme.js";
import Career from "./sections/Career.jsx";
import Contact from "./sections/Contact.jsx";
import Journal from "./sections/Journal.jsx";
import Profile from "./sections/Profile.jsx";
import Projects from "./sections/Projects.jsx";

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [sheet, setSheet] = useState("profil");
  const [hovered, setHovered] = useState(null);

  useEffect(() => {
    const observer = new IntersectionObserver((records) => {
      for (const record of records) if (record.isIntersecting) setSheet(record.target.dataset.sheet);
    }, { rootMargin: "-45% 0px -54% 0px" });
    document.querySelectorAll("[data-sheet]").forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  const onCommand = useCallback((command) => {
    if (command.type === "theme") { toggleTheme(); return; }
    if (command.type === "cv") {
      const link = document.createElement("a");
      link.href = SITE.cv;
      link.download = "";
      link.click();
      return;
    }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(command.target)?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  }, [toggleTheme]);

  const position = SHEETS.findIndex((item) => item.id === sheet);
  const cell = hovered ?? { ref: `${"ABCDE"[position]}1`, fx: SHEETS[position].fx };

  return (
    <>
      <a className="skip" href="#isi">Langsung ke isi</a>
      <FormulaBar cell={cell} theme={theme} onCommand={onCommand} onToggleTheme={toggleTheme} />
      <main id="isi" tabIndex={-1}>
        <Profile />
        <Journal />
        <Projects />
        <Career />
        <Contact />
      </main>
      <SheetTabs current={sheet} />
      <CellCursor onCell={setHovered} />
    </>
  );
}
