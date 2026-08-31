# rx-datatable

React `DataTable` / `TreeList` / `ListBox` widget stack: sortable, user-resizable, virtualizable
tables and tree grids, with

- **No hard UI-framework or state-library dependencies** — icons/buttons are injectable via one
  app-level `<TableConfig>` provider, and reactivity is pluggable: use plain React, or install
  the MobX adapter (`rx-datatable/mobx`) to make every component an `observer`.
- **CSS-variable theming** — all structural styling ships in `datatable.css` under stable
  `.dtbl-*` class names; every color/spacing decision reads a `--dtbl-*` variable, so several
  distinctively-styled table "base styles" can coexist in one app. Color schemes
  (`TableColors`) come in plain, gray and amber families, each with light, dark and `auto`
  presets (auto follows the browser's light/dark preference via CSS `light-dark()`); metrics
  (`TableMetrics`: `defaultMetrics`, `compactMetrics`, and row striping via `stripedRows` —
  spacing, tree indent, stripes) are independent and combine with color schemes by object
  spread. Complete themes such as `darkTheme` and `autoTheme` are included too.
- **Trees as easily as tables** — provide `getChildren` or `getParents` and mark one column
  `isTreeCol`; parents expand/collapse, and different row types can configure cells per-type
  via `getRowConfig`.
- **Row virtualization** for large lists, selection/multiselect, sticky headers, column
  resizing, custom renderers at three levels (`getValue` → `renderCell` → `RenderCell`).

The library is a layered stack — `ListBox`/`ListCore` (selection) → `TreeList`/`TreeListCore`
(nesting) → `DataTable`/`DataTableCore` (columns) — and every layer is exported and usable on
its own. Start with the big doc comment in [`src/DataTable.tsx`](src/DataTable.tsx), which
includes a complete multi-row-type "file browser" example. The manual and live-demo homepage
sources are in [`docs/`](docs/) (see `docs/manual.md`); `docs-built/` is their build output —
never edit it by hand.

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
exclude: /node_modules\/(?!rx-datatable)/
```

Preact works, because this library imports `react` and never `react-dom`. Alias `react` and
`react/jsx-runtime` to `preact/compat` and `preact/compat/jsx-runtime` the way you already
would, and no further shims are needed. The `rx-datatable/mobx` entry point is the exception:
it pulls in `mobx-react`, whose own requirements apply.

## Quick start

```bash
npm install rx-datatable
```

```tsx
import 'rx-datatable/datatable.css';        // once, anywhere in your app
import { DataTable } from 'rx-datatable';

<DataTable
    list={files}
    columns={[
        { name: 'name', heading: 'Name', width: 300 },
        { name: 'size', heading: 'Size', width: 100 },
    ]}/>
```

Optional app-level configuration (icons, theme, MobX):

```tsx
import { applyTheme, setReactivityAdapter, TableConfig, darkTheme } from 'rx-datatable';
import { mobxReactivityAdapter } from 'rx-datatable/mobx'; // requires mobx & mobx-react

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
import { TreeList } from 'rx-datatable/TreeList';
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
npm run build:demo # rebuilds the demo/docs site: docs/ (source) -> docs-built/ (output)
npm run serve     # build:demo, then serve docs-built/ so you see the current sources
```

## Using this repo inside a bigger repo (git-subrepo)

This library is developed both standalone and embedded in a host application's monorepo
(originally [Barreleye](https://barreleyesoftware.com), where it lives at `UI/rx-datatable/`).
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
