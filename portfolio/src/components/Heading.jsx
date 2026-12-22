import useInView from "../lib/useInView.js";

/* Judul yang melebar seperti kolom spreadsheet yang ditarik. */
export default function Heading({ lines, as: Tag = "h2", ...rest }) {
  const [ref, seen] = useInView();
  return (
    <Tag ref={ref} className={`heading ${seen ? "in" : ""}`} {...rest}>
      {lines.map((line, index) => <span key={line} style={{ "--i": index }}>{line}{index < lines.length - 1 ? " " : ""}</span>)}
    </Tag>
  );
}
