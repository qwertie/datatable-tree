// Finishes the docs site after `vite build && typedoc`, then refuses to let a broken link ship.
//
// Usage: node scripts/postbuild-docs.mjs [site-dir]   (default: docs-built)
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const siteDir = process.argv[2] ?? 'docs-built';
const SENTINEL = '__SITE__/';

function* htmlFiles(dir) {
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) yield* htmlFiles(path);
        else if (entry.endsWith('.html')) yield path;
    }
}

// TypeDoc writes navigationLinks into every page's toolbar verbatim -- `href: url`, with none of
// the relativeURL() treatment it gives the link right beside them -- so one hard-coded "../" cannot
// serve both api/index.html and api/functions/DataTable.html. typedoc.config.mjs therefore points
// those links at __SITE__/, and we turn the sentinel into the right number of "../" per page.
// A sentinel rather than rewriting "../index.html" directly, because TypeDoc's own breadcrumbs
// legitimately emit that exact string and rewriting those would break them.
function resolveSentinels() {
    let count = 0;
    for (const file of htmlFiles(siteDir)) {
        const html = readFileSync(file, 'utf8');
        if (!html.includes(SENTINEL)) continue;
        const depth = relative(siteDir, dirname(file)).split(sep).filter(Boolean).length;
        writeFileSync(file, html.replaceAll(SENTINEL, '../'.repeat(depth) || './'));
        count++;
    }
    console.log(`postbuild-docs: resolved site-root links in ${count} page(s)`);
}

// index.html's "Read the manual" link pointed at a page that did not exist for who knows how long,
// because nothing checked. Cheap to check: the whole site is static files on disk.
function checkLinks() {
    const broken = new Set();
    let checked = 0;
    for (const file of htmlFiles(siteDir)) {
        const html = readFileSync(file, 'utf8');
        for (const [, href] of html.matchAll(/(?:href|src)=["']([^"'#]+)["']/g)) {
            if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue; // absolute or protocol-relative
            checked++;
            let target = resolve(dirname(file), decodeURI(href.split('?')[0]));
            try {
                if (statSync(target).isDirectory()) target = join(target, 'index.html');
            } catch { /* reported below */ }
            try {
                statSync(target);
            } catch {
                broken.add(`${relative(siteDir, file)} -> ${href}`);
            }
        }
    }
    console.log(`postbuild-docs: checked ${checked} relative link(s) across ${siteDir}`);
    if (broken.size) {
        for (const problem of broken) console.error(`postbuild-docs: BROKEN ${problem}`);
        process.exit(1);
    }
}

resolveSentinels();
checkLinks();
