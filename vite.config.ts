import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import MarkdownIt from 'markdown-it';
import { defineConfig, Plugin } from 'vite';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Renders docs/manual.md into the <main> of docs/manual.html, so the manual is a static page that
// needs no JavaScript and no Jekyll. Serving the raw .md instead (which the build used to do) left
// index.html's "Read the manual" link pointing at a page that did not exist.
//
// manual.html has to be a real Vite entry point rather than a file this plugin writes by hand:
// Vite bundles and content-hashes the stylesheets that index.html links, so site.css does not
// exist under that name in the output, and a hand-written <link href="./site.css"> would 404.
// Going through transformIndexHtml lets Vite rewrite the manual's <link> tags the same way.
const buildManual = (): Plugin => ({
    name: 'build-manual',
    transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
            if (!ctx.filename.endsWith('manual.html'))
                return;
            const markdown = new MarkdownIt({ html: true, linkify: true });
            return html.replace('<!--MANUAL-->', markdown.render(readFileSync(path('docs/manual.md'), 'utf8')));
        },
    },
});

// Builds the demo/docs site: docs/ (source) → docs-built/ (output). Never edit the output by hand;
// .gitignore excludes it, and the GitHub Pages workflow rebuilds it on every push to main.
export default defineConfig({
    root: 'docs',
    base: './',
    plugins: [buildManual()],
    resolve: {
        // Lets the demo (and the editable code snippets) import 'rx-datatable' by name
        alias: { 'rx-datatable': path('src') },
    },
    build: {
        outDir: '../docs-built',
        emptyOutDir: true,
        rollupOptions: {
            input: { index: path('docs/index.html'), manual: path('docs/manual.html') },
        },
    },
});
