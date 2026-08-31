// Checks that every package the published output imports is one the published package.json
// declares, and that it actually resolves from the installed package folder.
//
// This is the one publishing mistake nothing else here catches. `npm test` in the source repo
// resolves imports against the repo's own node_modules, where devDependencies are present, so
// moving a real dependency into devDependencies changes nothing locally. tsc in the testpack folder
// misses it too, because skipLibCheck suppresses unresolved imports inside a dependency's .d.ts,
// and a type-only dependency (`holders`, here) appears in .d.ts files and nowhere else.
//
// Usage: node scripts/check-package-deps.mjs <package-dir>
//        defaults to node_modules/<this package's name minus the "-test" testpack adds>
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, resolve } from 'node:path';

const packageDir = process.argv[2] ?? defaultPackageDir();
const pkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
const declared = new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
    ...Object.keys(pkg.optionalDependencies ?? {}),
]);
const builtins = new Set(builtinModules);
const require_ = createRequire(join(resolve(packageDir), 'package.json'));

/** Reads the name out of the nearest package.json, undoing testpack's "-test" suffix. */
function defaultPackageDir() {
    const name = JSON.parse(readFileSync('package.json', 'utf8')).name.replace(/-test$/, '');
    return join('node_modules', name);
}

function* walk(dir) {
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        // A bundled dependency is that dependency's problem, not ours. Note the test is on the
        // entry, not the path: packageDir itself is normally *inside* node_modules.
        if (entry === 'node_modules') continue;
        if (statSync(path).isDirectory()) yield* walk(path);
        else if (/\.(m?js|d\.ts)$/.test(entry)) yield path;
    }
}

// Matches the specifier in `from '...'`, `import '...'`, `import('...')` and `require('...')`.
// A regex is enough because this only ever runs over tsc's own output, which quotes uniformly and
// never puts an import inside a string literal or comment that would fool it.
const importRe = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"]([^'"]+)['"]/g;

/** Strips a subpath off a specifier: `mobx-react/foo` -> `mobx-react`, `@a/b/c` -> `@a/b`. */
function packageNameOf(specifier) {
    const parts = specifier.split('/');
    return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

const problems = [];
const seen = new Map(); // package name -> the file that first imported it
for (const file of walk(packageDir)) {
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(importRe)) {
        if (specifier.startsWith('.') || specifier.startsWith('#')) continue;
        if (specifier.startsWith('node:') || builtins.has(specifier)) continue;
        const name = packageNameOf(specifier);
        if (name === pkg.name) continue; // a self-reference goes through this package's own exports
        if (!seen.has(name)) seen.set(name, file);
        if (!declared.has(name))
            problems.push(`${file} imports "${specifier}", which ${pkg.name}'s package.json declares `
                + `in neither dependencies nor peerDependencies`);
    }
}

// Declaring it is necessary but not sufficient: the version range still has to install something.
for (const [name, file] of seen) {
    if (!declared.has(name)) continue;
    try {
        require_.resolve(join(name, 'package.json'));
    } catch {
        try {
            require_.resolve(name);
        } catch {
            problems.push(`${file} imports "${name}", which is declared but does not resolve from `
                + `${packageDir} -- check the version range`);
        }
    }
}

const imported = [...seen.keys()].sort();
console.log(`check-package-deps: ${pkg.name}@${pkg.version} imports ${imported.length} package(s): `
    + (imported.join(', ') || '(none)'));
if (problems.length) {
    for (const problem of problems) console.error(`check-package-deps: ERROR ${problem}`);
    process.exit(1);
}
