import { useRef } from "react";
import { MENU_LINKS, SITE } from "../data/site.js";

export default function Nav({ current }) {
  const dialogRef = useRef(null);
  const links = (onClick) => MENU_LINKS.map((link) => (
    <li key={link.id}>
      <a href={`#${link.id}`} aria-current={link.covers.includes(current) ? "true" : undefined} onClick={onClick}>{link.label}</a>
    </li>
  ));
  const close = () => dialogRef.current.close();
  return (
    <header className="nav" data-home={current === "profil" || undefined}>
      <a className="nav-name" href="#profil">Fajar</a>
      <nav aria-label="Bagian halaman"><ul>{links()}</ul></nav>
      <button type="button" className="nav-open" onClick={() => dialogRef.current.showModal()}>Menu</button>
      <dialog ref={dialogRef} className="nav-sheet" aria-label="Menu">
        <button type="button" className="nav-close" onClick={close}>Tutup</button>
        <ul>
          {links(close)}
        </ul>
        <a className="nav-cv" href={SITE.cv} download>Unduh CV</a>
      </dialog>
    </header>
  );
}
