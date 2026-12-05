// TypeDoc generates the API reference from the documentation comments in src/. The manual
// (docs/manual.md) is hand-written and covers usage patterns; this covers every export.
//
// The .mjs form rather than typedoc.json because TypeDoc rejects unknown keys, so a JSON config
// has nowhere to put a comment.
/** @type {Partial<import('typedoc').TypeDocOptions>} */
export default {
    entryPoints: ['src/index.ts'],

    // Excludes src/tests, and matches what the package actually publishes.
    tsconfig: 'tsconfig.build.json',

    // Inside the Vite output, so one folder holds the whole site. `npm run build:docs` therefore
    // has to run Vite first: build.emptyOutDir wipes docs-built/, which would take api/ with it.
    out: 'docs-built/api',

    name: 'datatable-tree API',

    // 'none' makes the module index the landing page. Using README.md instead duplicates the
    // homepage's pitch and drags README's relative links (src/DataTable.tsx, LICENSE) into the
    // output as downloadable copies under media/. The homepage and the manual are the narrative
    // entry points, and both link here.
    readme: 'none',

    // __SITE__/ is a sentinel that scripts/postbuild-docs.mjs turns into the right number of
    // "../" for each page's depth. It has to be, because TypeDoc writes these hrefs into every
    // page verbatim -- no relativeURL() treatment -- so a literal "../manual.html" resolves from
    // api/index.html and 404s from api/functions/DataTable.html.
    navigationLinks: {
        'Home': '__SITE__/index.html',
        'Manual': '__SITE__/manual.html',
        'GitHub': 'https://github.com/qwertie/datatable-tree',
    },

    sort: ['kind', 'alphabetical'],

    // A doc comment TypeDoc cannot parse, or a public type index.ts fails to export, is a
    // documentation bug that nothing else in this repo checks for. Failing the build is the only
    // way it gets noticed, because the output generates either way.
    treatWarningsAsErrors: true,
};
