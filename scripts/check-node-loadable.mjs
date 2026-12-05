// Loads the published package in plain node -- no bundler, no jsdom, no vite -- and server-renders
// a table. Everything else in the testpack run goes through vite's resolver, which is far more
// forgiving than node's: it invents missing file extensions and it knows how to import CSS. So the
// suite passes without this check even when `node` cannot load the package at all, which breaks
// server-side rendering and a consumer's own vitest run.
//
// Concretely, this fails if src/index.ts ever imports './datatable.css' again, or if any internal
// import loses its explicit .js extension.
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

const { DataTable, darkTheme, themeToCssVars } = await import('datatable-tree');
const { mobxReactivityAdapter } = await import('datatable-tree/mobx');
const { applyTheme } = await import('datatable-tree/theme.js');

assert.equal(typeof DataTable, 'function', 'DataTable should be exported as a component');
assert.equal(typeof mobxReactivityAdapter, 'object', 'datatable-tree/mobx should export an adapter');
assert.equal(typeof applyTheme, 'function', 'a deep .js subpath should reach the same module');
assert.ok(themeToCssVars(darkTheme)['--dtbl-row-bg'], 'themes should produce --dtbl-* variables');

const html = renderToString(createElement(DataTable, {
    columns: [{ name: 'name', heading: 'Name' }, { name: 'size', heading: 'Size' }],
    list: [{ name: 'banana', size: 2 }, { name: 'apple', size: 3 }],
}));
assert.match(html, /banana/, 'server-rendered markup should contain the row data');
assert.match(html, /apple/, 'server-rendered markup should contain the row data');

console.log(`check-node-loadable: node imported the package and rendered ${html.length} bytes of `
    + `markup without a bundler`);
