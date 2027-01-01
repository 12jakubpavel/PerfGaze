import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// We produce a single self-contained HTML file the Python package inlines.
// `vite-plugin-singlefile` keeps the asset count low; the Python side does a
// final pass to inline anything left over.
export default defineConfig({
    plugins: [react(), tailwindcss(), viteSingleFile()],
    resolve: {
        alias: { "@": path.resolve(__dirname, "src") },
    },
    build: {
        outDir: "dist",
        emptyOutDir: true,
        target: "es2020",
        cssCodeSplit: false,
        assetsInlineLimit: 100_000_000,
        rollupOptions: {
            output: { inlineDynamicImports: true },
        },
    },
});
