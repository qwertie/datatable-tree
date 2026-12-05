# Rename package from rx-datatable to datatable-tree

## Planning conversation

**User:** I need to pick a new name for this because rx-data-table is taken. Ideas?

**Agent:** Checked candidates with `npm view`, noting that npm refuses names that match an
existing package after punctuation is removed (so `treetable`/`tabletree` are blocked by
`tree-table`/`table-tree`). Suggested `dtbl` (matches the `.dtbl-*` CSS classes), `rx-grid`,
`rx-treegrid`, `nestgrid`, `rowtree` and others.

**User:** the component is called DataTable so are there names left based on that?

**Agent:** `datatable`, `data-table`, `react-datatable`, `react-data-table` and `datatables` are
taken; `reactdatatable` and `datatable-x` are blocked by punctuation collisions. Free:
`datatable-react`, `datatable-tree`/`tree-datatable`, `nested-datatable`, `datatable-stack`,
`plain-datatable`, `datatable-ts` and more. Recommended `datatable-tree`.

**User:** datatable is free? Let's use that!

**Agent:** Confirmed `datatable` is taken (v2.0.2, a jQuery Datatable server-side helper).

**User:** oh I misread. OK rename it to datatable-tree.

## Questions and answers

- **Q:** Will you rename the GitHub repo to datatable-tree? (GitHub Pages URLs don't redirect.)
  **A:** "Just renamed it: https://github.com/qwertie/datatable-tree"

## Assumptions (unasked)

- The README's remark that Barreleye keeps the library at `UI/rx-datatable/` is a historical fact
  about another repo, so it keeps the old name.
- The local `origin` remote was updated to the new GitHub URL.
- The Second Pass subagent review was skipped because the change is a mechanical find/replace.

## End phase

Replaced `rx-datatable` with `datatable-tree` in package.json, package-lock.json, path aliases
(tsconfig, vite, vitest), the testpack config and `.gitignore` entry, docs sources, examples,
doc comments and GitHub/GitHub Pages links; renamed the `rxDatatable` import in docs/compile.ts.
Rewrapped two text blocks that the longer name pushed past 100 columns. `tsc`, `npm test`,
`npm run build:docs` and `npm run testpack` all pass.
