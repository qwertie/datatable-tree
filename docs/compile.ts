import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';

import * as datatableTree from 'datatable-tree';

// Modules that edited example code is allowed to import
const modules: Record<string, unknown> = {
    'react': React,
    'react/jsx-runtime': jsxRuntime,
    'datatable-tree': datatableTree,
};

/** Compiles TypeScript/JSX example code in the browser (with sucrase, loaded on demand)
 *  and runs it, returning its exports. Imports are resolved from a fixed map of modules;
 *  there is no network access or bundling involved. */
export async function compileAndRun(source: string): Promise<{ default?: unknown }> {
    const { transform } = await import('sucrase');
    const js = transform(source, {
        transforms: ['typescript', 'jsx', 'imports'],
        jsxRuntime: 'automatic',
        production: true,
    }).code;

    const require = (name: string) => {
        if (name in modules) {
            return modules[name];
        }
        throw new Error(`Only these imports are available in this sandbox: ${Object.keys(modules).join(', ')}`);
    };
    const exports = {};
    const module = { exports };
    new Function('require', 'exports', 'module', js)(require, exports, module);
    return module.exports;
}
