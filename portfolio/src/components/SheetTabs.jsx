import { SHEETS } from "../data/site.js";

export default function SheetTabs({ current }) {
  return (
    <nav className="tabs" aria-label="Lembar">
      {SHEETS.map((sheet) => (
        <a key={sheet.id} href={`#${sheet.id}`} aria-current={sheet.id === current ? "true" : undefined}>{sheet.label}</a>
      ))}
    </nav>
  );
}
