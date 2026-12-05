import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

// Lets docs/examples/*.test.tsx import the examples, which refer to the library by name the way a
// consumer would. The library's own tests under src/tests use relative imports and do not need it.
//
// Conditional because testpack copies this file into its own folder, where src/ holds nothing but
// the copied tests and the library has to come from node_modules. An unconditional alias would
// point every `datatable-tree` import at a directory with no entry point and fail the whole run.
const entryPoint = fileURLToPath(new URL('src/index.ts', import.meta.url));
const alias = existsSync(entryPoint)
    ? { 'datatable-tree': fileURLToPath(new URL('src', import.meta.url)) }
    : {};

export default defineConfig({
    test: {
        environment: 'jsdom',
    },
    resolve: { alias },
});
