# datatable-tree

I built [this npm package](https://www.npmjs.com/package/datatable-tree) for a real commercial 
app in response to my frustrations with other options that were available in 2022.

![Screenshot](docs/nestable.gif)

Features:

- User can **sort & resize columns** (your code can constrain this)
- Supports **selections** (single-select, multi-select or no select)
- **Mixing data types**: you can define more than one type of row in the same table via `getRowConfig`
- **Trees are easy** — provide `getChildren` or `getParents` and mark one column
  `isTreeCol`; parents expand/collapse
- Supports **Pinning, col-spans and reactivity**
- **Row virtualization** for large lists, selection/multiselect, sticky headers, column
  resizing, custom renderers at three levels (`getValue` → `renderCell` → `RenderCell`).
- **No hard UI-framework or state-library dependencies**
- **CSS-variable theming**

The library provides:

| Component | Functionality | Core variant (no wrapper element) |
|---|---|---|
| `ListBox` | selection, multiselect, virtualization | `ListCore` |
| `TreeList` | nesting, expand/collapse | `TreeListCore` |
| `DataTable` | columns, headings, sorting, resizing | `DataTableCore` |

`DataTable` is built upon `DataTableCore` which is built on `TreeListCore` which is built upon `ListBoxCore`.

I let AI write the rest of this, sorry.

The library is a layered stack — `ListBox`/`ListCore` (selection) → `TreeList`/`TreeListCore`
(nesting) → `DataTable`/`DataTableCore` (columns) — and every layer is exported and usable on
its own. Start with the big doc comment in
[`src/DataTable.tsx`](https://github.com/qwertie/datatable-tree/blob/main/src/DataTable.tsx), which
includes a complete multi-row-type "file browser" example.

## Quick links

- [Live demo](https://qwertie.github.io/datatable-tree/) · [Manual](https://qwertie.github.io/datatable-tree/manual.html) ([`docs/manual.md`](https://github.com/qwertie/datatable-tree/blob/main/docs/manual.md)) · [API reference](https://qwertie.github.io/datatable-tree/api/) — interactive examples, quick-start guide, and generated TypeDoc.
- [`src/DataTable.tsx`](https://github.com/qwertie/datatable-tree/blob/main/src/DataTable.tsx) — `DataTable` / `DataTableCore` props, `DataTableColumn`, sorting (`compareByLocale`, `columnsToSortBy`), resizing, multi-row-type `getRowConfig`, col-spans, and `getValue` / `renderCell` / `RenderCell`.
- [`src/TreeList.tsx`](https://github.com/qwertie/datatable-tree/blob/main/src/TreeList.tsx) — `TreeList` / `TreeListCore`, `getParents` / `getChildren` / `getParentPathsOf`, `expandedParents`, `indentPerLevel`, and tree-level `sortComparer`.
- [`src/ListBox.tsx`](https://github.com/qwertie/datatable-tree/blob/main/src/ListBox.tsx) — `ListBox` / `ListCore` base props inherited by trees & tables: `selMode`, `selection`, `getKey`, `getSelKey`, `filter`, `itemProps`, `readOnly`, `placeholder`.
- [`src/ListVirtualizer.ts`](https://github.com/qwertie/datatable-tree/blob/main/src/ListVirtualizer.ts) — `VirtualizationSettings` (`virtualize={{ height, margin }}`) for large lists.
- [`src/theme.ts`](https://github.com/qwertie/datatable-tree/blob/main/src/theme.ts) & [`src/datatable.css`](https://github.com/qwertie/datatable-tree/blob/main/src/datatable.css) — `TableTheme` presets (`darkTheme`, `darkGrayTheme`, `auto*`, `compactMetrics`, `stripedRows`), `applyTheme`, `themeProps`, and `--dtbl-*` CSS variables.
- [`src/config.tsx`](https://github.com/qwertie/datatable-tree/blob/main/src/config.tsx) — `<TableConfig>` app-wide theme, custom sort/expand `icons`, and `renderIconButton`.
- [`src/reactivity.ts`](https://github.com/qwertie/datatable-tree/blob/main/src/reactivity.ts) & [`src/mobx-adapter.ts`](https://github.com/qwertie/datatable-tree/blob/main/src/mobx-adapter.ts) — `ReactivityAdapter`, `setReactivityAdapter`, `WatchableSet`/`WatchableArray`, and MobX integration.

*Tip: every `src/*` file above ships in the npm package, and compact `.d.ts` files with full doc comments (without implementation code) live in `dist/`.*

## Requirements

React 16.14 or newer. The floor is set by the two oldest things this library uses: hooks
(React 16.8) and the automatic JSX runtime, `react/jsx-runtime` (React 17, backported to
16.14). Nothing here calls a React 18 API.

`dist/` is ES2017 ESM. The target is deliberately below the syntax this source uses, so that
the published code contains no optional chaining or nullish coalescing: webpack 4 and other
older parsers choke on those, and because bundlers exclude `node_modules` from Babel by
default, the resulting failure would reach the browser instead of the build. ES2017 still
emits arrow functions, `let`/`const` and `class`, so a consumer who must ship ES5 does need
to run this package through Babel/SWC rather than excluding it:

```js
// webpack: transpile us too, instead of exclude: /node_modules/
exclude: /node_modules\/(?!datatable-tree)/
```

Preact works, because this library imports `react` and never `react-dom`. Alias `react` and
`react/jsx-runtime` to `preact/compat` and `preact/compat/jsx-runtime` the way you already
would, and no further shims are needed. The `datatable-tree/mobx` entry point is the exception:
it pulls in `mobx-react`, whose own requirements apply.

## Quick start

```bash
npm install datatable-tree
```

```tsx
import 'datatable-tree/datatable.css';        // once, anywhere in your app
import { DataTable } from 'datatable-tree';

<DataTable
    list={files}
    columns={[
        { name: 'name', heading: 'Name', width: 300 },
        { name: 'size', heading: 'Size', width: 100 },
    ]}/>
```

Optional app-level configuration (icons, theme, MobX):

```tsx
import { applyTheme, setReactivityAdapter, TableConfig, darkTheme } from 'datatable-tree';
import { mobxReactivityAdapter } from 'datatable-tree/mobx'; // requires mobx & mobx-react

setReactivityAdapter(mobxReactivityAdapter); // once, before rendering (skip if not using MobX)
applyTheme(darkTheme); // alternative to <TableConfig theme>; also themes portals and *Core

root.render(
    <TableConfig theme={darkTheme}
                 icons={{ expanded: <MyChevronDown/>, collapsed: <MyChevronRight/> }}>
        <App/>
    </TableConfig>);
```

Every module is also published as its own subpath, so you can import one widget instead of 
everything:

```tsx
import { TreeList } from 'datatable-tree/TreeList';
```

No entry point imports `datatable.css` for you. A CSS import inside library code makes the
package unloadable by anything without a CSS-aware bundler — which is what breaks plain Node,
server-side rendering, and a consumer's `vitest` run — so importing it is your job, once, as
the quick start shows. This also retires an old hazard: when the entry point did import it,
adding a `sideEffects` field to package.json made Vite on Windows tree-shake that import away
and silently produce unstyled tables.

## Developing

```bash
npm install       # note: .npmrc sets legacy-peer-deps
npm test          # vitest (jsdom)
npm run typecheck
npm run build     # emits dist/ (tsc + datatable.css)
npm run dev       # dev server on docs/ with live reload (edits to src/ apply too)
npm run build:docs # docs/ + manual.md + TypeDoc -> docs-built/, then check every link
npm run serve     # build:docs, then serve docs-built/ so you see the current sources
npm run testpack  # run the tests against the *packaged* library (see below)
```

### The docs site

`npm run build:docs` assembles three things into `docs-built/`, in this order:

1. **Vite** builds `docs/index.html` (the homepage and the editable live demo) and
   `docs/manual.html`. The manual is a real Vite entry point whose `<main>` is empty in the
   source; a plugin in `vite.config.ts` renders `docs/manual.md` into it at build time. It has to
   be an entry point rather than a file the plugin writes itself, because Vite content-hashes the
   stylesheets, so `site.css` does not exist under that name in the output.
2. **TypeDoc** generates the API reference into `docs-built/api/` from the doc comments in `src/`.
   It runs after Vite because `build.emptyOutDir` would otherwise delete it. `treatWarningsAsErrors`
   is on, so a doc comment TypeDoc cannot parse — or a public type `index.ts` forgets to export —
   fails the build. Nothing else here checks either of those.
3. **`scripts/postbuild-docs.mjs`** rewrites the `__SITE__/` sentinel in TypeDoc's toolbar links to
   the right number of `../` for each page's depth (TypeDoc emits `navigationLinks` verbatim, so one
   literal prefix cannot serve both `api/index.html` and `api/functions/DataTable.html`), then
   checks that every relative link in the site resolves to a file that exists.

`npm run dev` serves only step 1, so the "API reference" links 404 until you run `npm run serve`.

Publishing is automatic — [`.github/workflows/pages.yml`](.github/workflows/pages.yml) typechecks,
tests, builds and deploys to GitHub Pages on every push to `main`. To redeploy without a commit,
run the workflow from the Actions tab.

It does need the repository configured once, under **Settings → Pages → Build and deployment →
Source: "GitHub Actions"**. Until that is set, every run fails at the deploy step with "Get Pages
site failed". The workflow cannot do it for you: `actions/configure-pages` offers an
`enablement: true` input for exactly this, but `GITHUB_TOKEN` is refused ("Resource not accessible
by integration") because creating a Pages site needs admin rights the workflow token lacks.

### Testing the package, not the working tree

`npm test` proves the source works. It cannot prove the *published* package works, because it
resolves `../DataTable.js` straight to the TypeScript in `src/` and it resolves dependencies out of
this repo's own `node_modules`, where devDependencies are present. Plenty of mistakes hide in that
gap: a file missing from `files`, an `exports` entry pointing at a path that does not exist, a real
dependency parked in devDependencies, or a `.d.ts` that disagrees with the `.js` beside it.

`npm run testpack` closes the gap. [testpack](https://www.npmjs.com/package/testpack-cli) packs the
package, installs the tarball into `../datatable-tree-testpack`, copies the tests there, rewrites
their relative imports into package imports, and runs them. The tests then reach the library the
way a consumer does — some through the root entry point, one through `datatable-tree/mobx`, one
through the deep `datatable-tree/ListVirtualizer.js` subpath — so a broken `exports` map fails the
run.

Two extra checks run first, because the vitest suite alone would miss them:

- `scripts/check-package-deps.mjs` reads every bare import in `dist/`, then insists package.json
  declares it and that it resolves. tsc will not do this for us: `skipLibCheck` suppresses
  unresolved imports inside a dependency's `.d.ts`, and `holders` is type-only, so it appears in
  `.d.ts` files and nowhere else.
- `scripts/check-node-loadable.mjs` imports the package in plain `node` and server-renders a table.
  Everything else in the run goes through vite's resolver, which invents missing file extensions and
  understands CSS imports; `node` does neither. This is what keeps server-side rendering working, and
  what fails if `src/index.ts` ever imports `datatable.css` again.

`npm run safePublish` runs `testpack` and then `npm publish`.

Run it before publishing and after any change to `exports`, `files`, `dependencies`, or the build.
Each run reinstalls from scratch and takes about a minute; add `--dirty --setup-command=` to reuse
the previous install while iterating.

## Using this repo inside a bigger repo (git-subrepo)

This library is developed both standalone and embedded in a host application's monorepo
(originally [Barreleye](https://barreleyesoftware.com)).
The embedding uses [git-subrepo](https://github.com/ingydotnet/git-subrepo), which stores a
plain copy of this repo in a subdirectory of the host repo — teammates need no special tools
or workflow; only the person syncing changes needs git-subrepo installed.

### One-time setup in a host repo

```bash
git subrepo clone <URL-of-this-repo> path/to/DataTable
```

This creates `path/to/DataTable/` containing this repo's files plus a `.gitrepo` file that
records the remote URL, branch, and the upstream commit the copy corresponds to. Commit is
automatic. (If the copy already exists and you need to re-point it at a new remote, edit
`.gitrepo` or run `git subrepo clone --force <new-url> path/to/DataTable`.)

### Day-to-day in the host repo

Edit files under `path/to/DataTable/` and commit to the host repo as normal — subrepo changes
can even be mixed with host-repo changes in one commit (though separate commits make cleaner
upstream history).

### Pushing host-repo changes upstream (to this repo)

```bash
# from the host repo's root, with a clean index:
git subrepo push path/to/DataTable
```

git-subrepo extracts the host commits that touched the subdirectory, replays them onto the
upstream branch recorded in `.gitrepo`, and pushes. Add `-b <branch>` to push to a different
upstream branch (e.g. for review).

### Pulling upstream changes into the host repo

```bash
git subrepo pull path/to/DataTable
```

This fetches the upstream branch and squash-merges new upstream commits into the
subdirectory, creating one host commit (add `--method rebase` if you prefer). If the same
lines changed both upstream and in the host repo, you'll get a normal git conflict to resolve;
then `git subrepo commit path/to/DataTable`.

### Tips & troubleshooting

- Run subrepo commands from the host repo root with a **clean index** (commit or stash first).
- `git subrepo status path/to/DataTable` shows the recorded remote/branch/commit.
- The `.gitrepo` file is metadata maintained by git-subrepo — don't edit it during normal work,
  and do commit it when subrepo commands change it.
- If a `push` is rejected because upstream moved, `git subrepo pull` first, then push again.
- History note: `push` replays *squashed-per-host-commit* changes; fine-grained host history
  stays in the host repo.

## License

MIT (see [LICENSE](LICENSE)). `src/interfaces.ts` is copied from the MIT-licensed
[sorted-btree](https://github.com/qwertie/btree-typescript) package by the same author.
