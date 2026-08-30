import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { defineConfig, Plugin } from 'vite';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The manual is served as raw Markdown rather than compiled, so no HTML entry point refers to
// it and Vite would not otherwise emit it. Copying it here rather than with a `cp` in the
// build script keeps the build cross-platform: npm runs scripts through cmd.exe on Windows,
// which has no `cp` unless something like Git's coreutils happens to be on PATH.
const copyManual = (): Plugin => ({
    name: 'copy-manual',
    apply: 'build',
    closeBundle() {
        copyFileSync(path('docs/manual.md'), path('docs-built/manual.md'));
    },
});

// Builds the demo/docs site: docs/ (source) → docs-built/ (output; never edit it by hand).
// The design-*.html pages are alternative visual designs of the same homepage.
export default defineConfig({
    root: 'docs',
    base: './',
    plugins: [copyManual()],
    resolve: {
        // Lets the demo (and the editable code snippets) import 'datatable-b' by name
        alias: { 'datatable-b': path('src') },
    },
    build: {
        outDir: '../docs-built',
        emptyOutDir: true,
        rollupOptions: {
            input: {
                index: path('docs/index.html'),
                'design-b': path('docs/design-b.html'),
                'design-c': path('docs/design-c.html'),
                'design-d': path('docs/design-d.html'),
            },
        },
    },
});
