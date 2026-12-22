import { useEffect, useRef, useState } from "react";
import { run, suggest } from "../lib/formula.js";

export default function FormulaBar({ cell, theme, onCommand, onToggleTheme }) {
  const inputRef = useRef(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("=");
  const [picked, setPicked] = useState(-1);
  const [answer, setAnswer] = useState(null);
  const options = editing ? suggest(text) : [];

  useEffect(() => {
    const onKey = (event) => {
      const typing = event.target.closest?.("input, textarea, select, [contenteditable]");
      const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (shortcut || (event.key === "=" && !typing && !event.ctrlKey && !event.metaKey)) {
        event.preventDefault();
        inputRef.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const start = () => { setEditing(true); setText("="); setPicked(-1); setAnswer(null); };

  const execute = (source) => {
    const result = run(source);
    if (result.type === "value" || result.type === "error") { setAnswer(result); return; }
    inputRef.current.blur();
    onCommand(result);
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape") { inputRef.current.blur(); return; }
    if (event.key === "Enter") {
      event.preventDefault();
      execute(picked >= 0 && options[picked] ? options[picked].name : text);
      return;
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length) {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setPicked((index) => (index + direction + options.length) % options.length);
    }
  };

  return (
    <header className="bar">
      <span className="bar-name" aria-hidden="true">{cell.ref}</span>
      <div className="bar-formula">
        <label className="bar-fx" htmlFor="rumus">fx</label>
        <input
          id="rumus"
          ref={inputRef}
          value={editing ? text : cell.fx}
          onFocus={start}
          onBlur={() => setEditing(false)}
          onChange={(event) => { setText(event.target.value); setPicked(-1); setAnswer(null); }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-label="Baris rumus. Ketik perintah, misalnya =PROYEK(1)"
          aria-expanded={editing}
          aria-controls="daftar-rumus"
          aria-activedescendant={picked >= 0 ? `rumus-${picked}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck="false"
          enterKeyHint="go"
        />
        <kbd className="bar-key" aria-hidden="true">Ctrl K</kbd>
        <div className="bar-menu" hidden={!editing}>
          {answer && (
            <p className={`bar-answer is-${answer.type}`}>{answer.type === "value" ? `= ${answer.text}` : answer.text}</p>
          )}
          <ul id="daftar-rumus" role="listbox" aria-label="Perintah">
            {options.map((option, index) => (
              <li
                key={option.name}
                id={`rumus-${index}`}
                role="option"
                aria-selected={index === picked}
                onPointerDown={(event) => { event.preventDefault(); execute(option.name); }}
              >
                <b>={option.name}()</b><span>{option.hint}</span>
              </li>
            ))}
          </ul>
          <p className="bar-help">Bisa buat berhitung juga: =2*(3+4)</p>
        </div>
        <span className="sr-only" role="status">{answer ? answer.text : ""}</span>
      </div>
      <button
        type="button"
        className="lamp"
        role="switch"
        aria-checked={theme === "terang"}
        aria-label="Lampu"
        data-cell="Z1"
        data-fx={theme === "terang" ? "=LAMPU(MATI)" : "=LAMPU(NYALA)"}
        onClick={onToggleTheme}
      >
        <span className="lamp-key" />
      </button>
    </header>
  );
}
