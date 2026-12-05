import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import MarkdownIt from 'markdown-it';
import { createHighlighter, Highlighter } from 'shiki';
import { defineConfig, Plugin } from 'vite';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Syntax highlighting runs here, at build time, so the pages ship colored markup and no
// highlighter: no extra script, no CDN, and the manual stays a page that works with JavaScript
// off. dark-plus is also TypeDoc's default dark theme, so code under api/ is already colored the
// same way. Languages have to be listed up front; anything else falls back to plain text.
const CODE_THEME = 'dark-plus';
const CODE_LANGS = ['tsx', 'css', 'bash'];
let highlighter: Promise<Highlighter> | undefined;
const getHighlighter = () =>
    (highlighter ??= createHighlighter({ themes: [CODE_THEME], langs: CODE_LANGS }));

/** Renders `code` as a `<pre>` of colored `<span>`s (shiki escapes the text as it goes, which is
 *  what makes generics and JSX tags survive the trip into HTML). The theme's own background and
 *  foreground are stripped off the `<pre>`, leaving site.css in charge of the block itself and
 *  the theme in charge of nothing but the token colors inside it. */
function highlight(hl: Highlighter, code: string, lang: string) {
    return hl.codeToHtml(code, {
        lang: CODE_LANGS.includes(lang) ? lang : 'text',
        theme: CODE_THEME,
        transformers: [{ pre: node => { delete node.properties.style; } }],
    });
}

// Fills in two kinds of placeholder in the docs' HTML:
//
// - <!--MANUAL--> in manual.html becomes docs/manual.md, rendered. That makes the manual a static
//   page needing no JavaScript and no Jekyll; before this, the build only copied the raw .md
//   through, and index.html's "Read the manual" link pointed at a page that did not exist.
// - <!--INSERT:path--> becomes the file at that path under docs/, highlighted and wrapped in its
//   own <pre>. The homepage shows the example itself rather than a copy of it, so the code on the
//   page is code that tsc has checked: it is covered by `npm run typecheck` like everything else
//   under docs/. Hand-copied example code drifts -- the code the tour used to show did not
//   compile, and could not have. It also could not show a `<DataTable>` tag: it sat in a CDATA
//   section, which is a bogus comment in HTML rather than the raw-text block it is in XML, so the
//   browser parsed the tags in the listing as tags. Going through the placeholder escapes it.
//
// manual.html has to be a real Vite entry point rather than a file this plugin writes by hand:
// Vite bundles and content-hashes the stylesheets that index.html links, so site.css does not
// exist under that name in the output, and a hand-written <link href="./site.css"> would 404.
// Going through transformIndexHtml lets Vite rewrite the manual's <link> tags the same way.
const buildDocs = (): Plugin => ({
    name: 'build-docs',
    transformIndexHtml: {
        order: 'pre',
        async handler(html, ctx) {
            const hl = await getHighlighter();
            if (ctx.filename.endsWith('manual.html')) {
                // markdown-it leaves a highlighter's output alone when it starts with `<pre`,
                // so the fenced blocks get the same treatment as the homepage's examples.
                const markdown = new MarkdownIt({
                    html: true, linkify: true,
                    highlight: (code, lang) => highlight(hl, code.replace(/\n$/, ''), lang),
                });
                html = html.replace('<!--MANUAL-->',
                    markdown.render(readFileSync(path('docs/manual.md'), 'utf8')));
            }
            return html.replace(/<!--INSERT:([.\/\w\d-]+)-->/g, (_, name) =>
                highlight(hl, readFileSync(path(`docs/${name}`), 'utf8').trimEnd(), 'tsx'));
        },
    },
});

// Builds the demo/docs site: docs/ (source) → docs-built/ (output). Never edit the output by hand;
// .gitignore excludes it, and the GitHub Pages workflow rebuilds it on every push to main.
export default defineConfig({
    root: 'docs',
    base: './',
    plugins: [buildDocs()],
    resolve: {
        // Lets the demo (and the editable examples) import 'datatable-tree' by name
        alias: { 'datatable-tree': path('src') },
    },
    build: {
        outDir: '../docs-built',
        emptyOutDir: true,
        rollupOptions: {
            input: { index: path('docs/index.html'), manual: path('docs/manual.html') },
        },
    },
});
