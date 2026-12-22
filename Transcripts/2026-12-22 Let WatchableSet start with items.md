# Let WatchableSet start with items

## Planning conversation

**Agent** (after building a DataTable example for the manual of Hydra, another repo):
`new WatchableSet(items)` throws when `items` isn't empty. I can fix it in `D:\datatable-tree` if
you like.

**User:** ok fix the datatable bug

## Assumptions (unasked)

- The plan needed no confirmation: create `listeners` lazily, as `WatchableArray` already does.
- There is no ticket number.

## End phase

`new WatchableSet(items)` now works. The Second Pass review found nothing to change. It also checked
the fix with `useDefineForClassFields` on and off.
