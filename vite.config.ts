import { defineConfig } from 'vite';

// Builds the live-demo hero page (examples/) into docs/ for GitHub Pages.
// docs/manual.md is preserved (emptyOutDir: false).
export default defineConfig({
    root: 'examples',
    base: './',
    build: {
        outDir: '../docs',
        emptyOutDir: false,
    },
});
