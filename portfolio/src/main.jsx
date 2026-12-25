import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/shrikhand/latin-400.css";
import "@fontsource/italiana/latin-400.css";
import "./styles/base.css";
import "./styles/sections.css";
import "./styles/journal.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
