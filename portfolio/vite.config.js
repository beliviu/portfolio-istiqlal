import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Gambar preview saat link dibagikan harus memakai alamat lengkap. Vercel mengisi domainnya saat build.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = domain ? `https://${domain}` : "";

export default defineConfig({
  plugins: [react(), { name: "site-url", transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", siteUrl) }],
  // three.js dimuat terpisah setelah halaman tampil, jadi batas peringatannya dinaikkan.
  build: { chunkSizeWarningLimit: 800 },
});
