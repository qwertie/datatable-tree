import React, { createContext, useMemo, useRef } from 'react';

import { useTableConfig } from './config.js';
import { useStatefulObjectIfNotGivenBy } from './hooks.js';
import { ISet } from './interfaces.js';
import {
    defaultRenderItem as defaultRenderItem_, ListCore, ListCoreProps, ListItemProps,
    ModifiedListItemProps, useListCoreStyles
} from './ListBox.js';
import { asAction, getReactivityAdapter, reactive, useWatched } from './reactivity.js';
import { classAndStyle, Styles } from './styles.js';
import { TableTheme, useThemeProps } from './theme.js';
import { cx, mapMap, nully, toggleSetMembership } from './util.js';

/** Each item in a TreeList or DataTable is wrapped in one of these objects.
 *  They are transient: new TreeItems are created during each render. 
 *  The second type parameter is used by DataTable. */
export interface TreeItem<T,TRow=T> {
    readonly item: TRow;
    readonly children?: readonly TreeItem<T>[];
    readonly parent?: TreeItem<T>;
    readonly depth: number;
}
export interface TreeItemM<T> extends TreeItem<T> {
    children?: TreeItemM<T>[];
    // These need to be updated if the item is in cache
    item: T;
    parent?: TreeItem<T>;
    depth: number;
    version?: number;
}

export type DefaultTreeItemProps = Styles & {
    highlightChildrenOfSelectedParents?: boolean;
    noPadding?: boolean|nully;
    ref?: React.Ref<HTMLDivElement>;
};

/** Describes the items to display including parent-child relationships. You can either provide 
 *  a `tree` directly, or a list with `getChildren` / `getParents` functions to describe these 
 *  relationships. */
export type TreeListMainProps<T> = 
{
    /** Provides a tree in the "native" format of `TreeListCore`/`TreeList`/`DataTable`.
     *  
     *  Note: `TreeListCore` assumes that all `parent` and `children` props are consistent with 
     *  each other, e.g. that `tree[i].children[j].parent === tree[i]`. It will malfunction
     *  otherwise.
     * 
     *  Note: This is `TreeItemM` rather than `TreeItem` because `TreeListCore` (via 
     * `flattenToList`) will sort sublists mutably when there is no filter applied. */ 
    tree: TreeItemM<T>[];
    list?: undefined;
    getChildren?: undefined;
    getParents?: undefined;
    isParent?: undefined;
} |
{ 
    tree?: undefined;
    list: T[];
    /** Gets the children of an item. It is useless to provide both a
     *  `getParents` and `getChildren` prop, as only one will be called. */
    getChildren(item: T): T[] | undefined; 
    getParents?: undefined;
    isParent?: undefined;
} |
{ 
    tree?: undefined;
    /** List of items to display. If `getParents` is provided, then items with parents
     *  are not displayed at the root level (they are nested inside their parents);
     *  otherwise, all items in this list are displayed at the root level and there
     *  may be additional items (not in this list) nested inside them if `getChildren`
     *  returns items. */
    list: T[]; 
    getChildren?: undefined;
    /** Gets the parents of an item (that is, the path to reach the item). The parents must 
     *  be listed in order from root to child. This function is only called for items in the 
     *  `list`, not for items returned by `getParents` itself.
     * 
     *  Example: `getParents={filename => getParentPathsOf(filename, '/', false)}`
     **/
    getParents?(item: T): T[] | undefined;
    /** `getParents` by itself gives you no way to indicate that an item is a parent
     *  without children (e.g. an empty folder). If this function returns true, an item's 
     *  expansion icon is displayed even when it has no children. This property is unused
     *  if you don't provide `getParents`. TODO: if `isParent` and `getChildren` are both
     *  provided, we shouldn't call `getChildren()` for unexpanded nodes. In fact, right
     *  now all unexpanded nodes are retrieved recursively which is wasteful. */
    isParent?(item: T): boolean;
};

/** The rest of `TreeListCoreProps`. */
export interface TreeListAuxProps<T, K=T, ItemProps=DefaultTreeItemProps> extends 
    Omit<ListCoreProps<T, K, ItemProps>, 'renderItem' | 'RenderItem' | 'onClickItem' | 'filter' | 'itemProps' | 'list'>, Styles 
{
    /** The set of nodes that are currently expanded. If provided, this should be a
     *  MobX `observable.set` rather than a plain Set<K>. */
    expandedParents?: ISet<K>;
    /** Called to render a T value. */
    renderItem?(item: TreeItem<T>, props: ListItemProps<TreeItem<T>, K, ItemProps>): React.ReactNode;
    /** Component type used to render the entire row (including an outer `div` or `tr`). */
    RenderItem?: React.ComponentType<TreeItemProps<T, K, ItemProps>>;
    /** Called to render the indentation and tree expander button. It will return an
     *  element with `display: inline-block` and with a width that varies according to the 
     *  appropriate amount of indentation. Note: this should usually be placed inside
     *  a flex row (`display: flex`) so that word-wrapping of the label after the indent
     *  looks right. */
    renderTreeIndent?(this: TreeItemProps<T, K, ItemProps>): React.ReactNode;
    /** This is called immediately when an item is clicked, and if it returns 
        'abort' the click on the item will be ignored (rather than selecting the item) */
    onClickItem?(this: ModifiedTreeItemProps<T, K, ItemProps>, item: TreeItem<T>): void|'abort' | Promise<void|'abort'>; 
    /** This is called for each item, if you provide it. Items for which this function
     *  returns false are hidden. */
    filter?(item: TreeItem<T>, index: number): boolean;
    /** This prop is ignored if `sort` is provided. Otherwise, if provided, this is used
     *  after filtering to sort only the visible items.
     * 
     *  Note: rows are sorted level-by-level. For example, given this tree of items:
     * 
     *  Clothes
     *    Shirt
     *    Pants
     *    Shorts
     *  Toys
     *    Dolls
     *    Cars
     *  
     *  The three sublists [Clothes, Toys], [Shirt, Pants, Shorts], and [Dolls, Cars] are
     *  sorted separately, as one would expect.
     **/
    sortComparer?(a: TreeItem<T>, b: TreeItem<T>): number;
    /** If provided, this is called after filtering to sort visible items at each level of 
     *  the tree. 
     * 
     *  Note: when `sort` or `sortComparer` is used in `DataTable` or `DataTableCore`, they
     *  stop being used to sort if the user sorts by clicking a column header, or if the
     *  `DataTableCoreProps.columnsToSortBy` prop is provided. However, these props still
     *  control the default sort order. When a table has a default sort order, the user can
     *  click the same column header three times to cancel user-defined sorting and return
     *  to the default sort order.
     **/
    sort?(list: TreeItemM<T>[]): void;
    /** props that should apply to each item (usually Styles: `className` and `style`).
     *  If `RenderItem` is provided, these props are forwarded to it. In a `<DataTable>`,
     *  any styles in this object are applied to the row as a whole, not to each cell. */
    itemProps?: ItemProps | ((item: TreeItem<T>) => ItemProps | undefined);
    /** Number of pixels to indent per level of nesting (default: the theme's `treeIndent`,
     *  i.e. the --dtbl-indent CSS variable, which itself defaults to 20) */
    indentPerLevel?: number;
}

/** Main properties of a `<TreeList>` or `<TreeListCore>`. The only required prop is `list`
 *  (or `tree`), but it's recommended to also provide `getKey` to identify items to React. */
export type TreeListCoreProps<T, K=T, ItemProps=DefaultTreeItemProps> =
    TreeListMainProps<T> & TreeListAuxProps<T, K, ItemProps>;

/** Omit/modify certain prop(s) so that `<DataTable>` type checks when it uses `renderTreeIndent`
 *  and so that `TreeListCore` type checks when it passes `onClickItem` to `ListCore`. */
export type ModifiedTreeItemProps<T, K, ItemProps>
    = Omit<ListItemProps<TreeItem<T>, K, ItemProps>, 'renderItem'>
    & Partial<TreeItemProps<T, K, ItemProps>>;

/** Props passed to renderers (`TreeListProps<...>.renderItem` and `RenderItem`). */
export interface TreeItemProps<T, K=T, ItemProps=Styles> 
    extends ListItemProps<TreeItem<T>, K, ItemProps>
{
    /** The set of nodes that are currently expanded. If provided, this should be a
     *  MobX `observable.set` rather than a plain Set<K>. */
    expandedParents: ISet<K>;
    /** Whether `expandedParents` includes `selKey` */
    isExpanded: boolean;
    /** Renders the indentation and tree expander button. */
    renderTreeIndent(this: ModifiedTreeItemProps<T, K, ItemProps>): React.ReactNode;
    /** Expands or collapses this item. */
    toggleExpanded(this: ModifiedTreeItemProps<T, K, ItemProps>): void;
    /** Props that were passed to the parent `TreeListCore` or `DataTableCore` */
    parentProps: TreeListCoreProps<T, K, ItemProps>;
}

/** A combined list and tree component that allows items to be nested inside each other,
 *  and allows parent nodes to be expanded or collapsed. Inherits selection and 
 *  multiselect functionality from ListCore. It is the same as `TreeList` except that
 *  the list contents are not wrapped in any parent element.
 * 
 *  Example: In this tree, the child of each number is the square of the number.
 *  Note that `1` cannot be in the list, because all children are recursively enumerated
 *  when the list is displayed, so if 1 is in the list, the `TreeListCore` will crash.
 *  Also note that selecting `4` at the root level will also implicitly select the child 
 *  of `2` because it is also `4`; the component is not designed for duplicate items and 
 *  so there may be glitches.
 * 
 *      <TreeListCore
 *          list={[ 2, 3, 4, 5, 6, 7, 8, 9, 10 ]}
 *          getChildren={x => x < 10 ? [x * x] : []}
 *          renderItem={node => `The number ${node.item}`}
 *      />
 **/
export const TreeListCore = reactive(function TreeListCore<T, K=T, ItemProps extends Styles=DefaultTreeItemProps>(
    p: TreeListCoreProps<T, K, ItemProps>
) {
    const expandedParents = useWatched(
        useStatefulObjectIfNotGivenBy(p.expandedParents, () => getReactivityAdapter().observableSet<K>()));
    const RenderItem = p.RenderItem ?? DefaultRenderItem as NonNullable<(typeof p)['RenderItem']>;
    const renderTreeIndent_ = p.renderTreeIndent ?? renderTreeIndent;
    const getSelKey = p.getSelKey 
        ? ((item: TreeItem<T>) => p.getSelKey!(item.item))
        : ((item: TreeItem<T>) => item.item as unknown as K);

    // TODO: React components are not supposed to contain nested components because they 
    // are recreated on every render, which confuses React into unmounting and remounting
    // them, which causes the state of not just the nested component, but all other 
    // components it contains, to be forgotten and reset. By using `useMemo` we can avoid
    // this problem in most cases, but ideally we should solve it in all cases.
    const RenderBaseItem = useMemo(() =>
        // `observer` is needed so the arrow re-renders when `expandedParents`
        // changes. It's a closure variable, not a prop, so React.memo can't detect the change.
        getReactivityAdapter().observer(function RenderBaseItem(
            props: ListItemProps<TreeItem<T>, K, ItemProps>
        ) {
            return (<RenderItem {...props}
                expandedParents={expandedParents}
                renderTreeIndent={renderTreeIndent_}
                isExpanded={expandedParents.has(props.selKey)}
                toggleExpanded={asAction(toggleExpanded)}
                parentProps={p}/>);
        }),
    [expandedParents, renderTreeIndent_, RenderItem]);

    let tree: TreeItemM<T>[];
    if (p.getParents) {
        tree = getDataAsTree1(p.list, p.getParents, p.getSelKey, p.isParent);
    } else if (p.list) {
        const getChildren = p.getChildren ?? ((item: T) => undefined);
        tree = getDataAsTree2(p.list, getChildren);
    } else {
        tree = p.tree ?? [];
    }

    // We want to avoid re-rendering rows that haven't changed. To convince React to do that, 
    // we need to use the same wrapper `TreeItem` for each item that hasn't changed. 
    // To accomplish that, use a cache.
    useCachedItems(tree, getSelKey);

    let list = flattenToList<T,K>(tree, expandedParents, p);
    const listVirtualize = p.virtualize && {
        ...p.virtualize,
        height: typeof p.virtualize.height === 'function'
            ? (item: TreeItem<T>) => (p.virtualize!.height as (item: T) => number|false)(item.item)
            : p.virtualize.height,
    };

    return (
        <ListCore<TreeItem<T>, K, ItemProps>
            list={list}
            selection={p.selection}
            selMode={p.selMode}
            renderItem={p.renderItem ?? defaultRenderItem}
            RenderItem={RenderBaseItem}
            onClickItem={p.onClickItem}
            getKey={p.getKey 
                ? (item => p.getKey!(item.item)) 
                : undefined}
            getSelKey={getSelKey}
            lastClicked={p.lastClicked}
            itemProps={p.itemProps}
            readOnly={p.readOnly}
            virtualize={listVirtualize}
            virtualGapRenderer={p.virtualGapRenderer}
            placeholder={p.placeholder}
        />
    );

    function toggleExpanded(this: TreeItemProps<T, K, ItemProps>) {
        toggleSetMembership(this.expandedParents, this.selKey);
    }
});

/** Replaces items in `tree` with previously cached items from a cache, while storing new items
 *  in the cache and removing stale items. */
function useCachedItems<T, K>(
    tree: TreeItemM<T>[],
    getSelKey: (item: TreeItem<T>) => K,
) {
    const nodeCache = useRef<Map<K, TreeItemM<T>>>(new Map());
    const version = ++useRef(0).current;

    recursivelyUseCachedItems(tree, getSelKey, nodeCache.current, version);

    // prune stale cache entries
    for (const [key, node] of nodeCache.current) {
        if (node.version !== version)
            nodeCache.current.delete(key);
    }
}
    
function recursivelyUseCachedItems<T, K>(
    tree: TreeItemM<T>[],
    getSelKey: (item: TreeItem<T>) => K,
    cache: Map<K, TreeItemM<T>>,
    version: number,
    parent?: TreeItemM<T>, // cached parent object (or original parent if parent is new)
): TreeItemM<T>[] {
    for (let i = 0; i < tree.length; i++) {
        const node = tree[i];
        const key = getSelKey(node);

        let cachedNode = cache.get(key);
        // Avoid sharing the same wrapper for duplicate keys in a single render
        if (cachedNode && cachedNode.version !== version) {
            cachedNode.item = node.item;
            cachedNode.parent = parent;
            cachedNode.depth = node.depth;
            cachedNode.children = node.children && 
                recursivelyUseCachedItems(node.children, getSelKey, cache, version, cachedNode);
            cachedNode.version = version;
            tree[i] = cachedNode;
        } else {
            node.version = version;
            cache.set(key, node);
        }
    }

    return tree;
}

export type TreeListProps<T, K=T, ItemProps=Styles> = TreeListCoreProps<T, K, ItemProps> & Styles & {
    /** Theme for this tree; overrides the ambient `TableConfig` theme. */
    theme?: TableTheme | string | nully;
};

/** A combined list and tree component that allows items to be nested inside each other,
 *  and allows parent nodes to be expanded or collapsed. Inherits selection and
 *  multiselect functionality from ListCore. This is the same as `TreeListCore` except
 *  that the list contents are wrapped in a scrollable div (and thus, only TreeList
 *  supports `style` and `className`.) */
export function TreeList<T, K=T, ItemProps extends Styles=DefaultTreeItemProps>(
    p: TreeListProps<T, K, ItemProps>
) {
    const theme = useThemeProps(p.theme);
    return (
        <div tabIndex={0} {...classAndStyle(p, theme.className, { overflowY: 'scroll', ...theme.style })}>
            <TreeListCore {...p}/>
        </div>);
}

export function renderTreeIndent<T>(this: TreeItemProps<T,any,any>) {
    // The indent comes from the `indentPerLevel` prop, or else the theme (see TableMetrics)
    const ipl = this.parentProps.indentPerLevel;
    const indent = ipl != null ? `${ipl}px` : 'var(--dtbl-indent, 20px)';
    const expanderWidth = `calc(12px + ${indent})`;
    return (
        <div style={{ display: 'inline-block',
                marginLeft: this.item.depth === 0 ? 0 : `calc(${indent} * ${this.item.depth})`,
                minWidth: expanderWidth }}>
            {this.item.children == null ? undefined :
                <TreeExpanderButton width={expanderWidth} isExpanded={this.isExpanded}
                    toggleExpanded={() => this.toggleExpanded()}/>
            }
        </div>);
}

/** The expand/collapse button in tree cells. The button itself comes from
 *  `TableConfig.renderIconButton` and the icons from `TableConfig.icons`. */
function TreeExpanderButton(p: { width: number|string, isExpanded: boolean, toggleExpanded: () => void }) {
    const { icons, renderIconButton } = useTableConfig();
    return renderIconButton({
        onClick: e => { p.toggleExpanded(); e.stopPropagation(); },
        style: { width: p.width },
        'aria-label': p.isExpanded ? 'Collapse' : 'Expand',
        children: p.isExpanded ? icons.expanded : icons.collapsed,
    });
}

function defaultRenderItem(node: TreeItem<any>, props?: { isSelected: boolean|null }) {
    return defaultRenderItem_(node.item);
}

export function DefaultRenderItem<T, K, ItemProps extends DefaultTreeItemProps>(
    p: TreeItemProps<T, K, ItemProps>
) {
    const styles = useListCoreStyles();
    let treeIndent = p.renderTreeIndent();

    let className = styles[getSelectionClass(p)];
    if (!p.itemProps?.noPadding)
        className = cx(className, styles.padding);
    let styling = classAndStyle(p.itemProps, className, { display: 'flex', alignItems: 'center' });
    const { ref: itemRef } = (p.itemProps ?? {}) as DefaultTreeItemProps;

    let rendered = (p.renderItem ?? defaultRenderItem)(p.item, p);

    let wrapped = (
        <div ref={itemRef} onClick={e => p.onClick(p.item, e)} {...styling}>
            {treeIndent}{rendered}
        </div>);
    
    if (p.readOnly) {
        // Put a filter on top that grays out the contents of the row
        wrapped = <div style={{ position: 'relative' }}>
            {wrapped}
            <div className={styles.readOnlyWrapper}/>
        </div>;
    }

    // Add `p.item` to `selectedParents` where applicable. This relies on parents being
    // rendered before their children. (An alternate way we could've done this is to
    // precompute an “hasSelectedAncestor” flag during flatten, stored in each tree item.
    // that could avoid the need for ListCore to know about `selectedParents`.)
    if (p.item.children?.length) {
        if (p.isSelected || p.tempState.selectedParents?.has(p.item.parent!)) {
            // Use WeakSet so that selected items removed from the tree can be GC'd
            (p.tempState.selectedParents ??= new WeakSet<TreeItem<T>>()).add(p.item);
        } else {
            // `selectedParents` is preserved between renders; delete stale items
            p.tempState.selectedParents?.delete(p.item);
        }
    }
    
    return wrapped;
}

export function getSelectionClass<T, K, ItemProps>(
    p: Pick<TreeItemProps<T, K, ItemProps>, 'item' | 'isSelected' | 'tempState' | 'itemProps'>
): 'selected' | 'unselected' | 'parentSelected' {
    if (p.item.children?.length &&
        (p.isSelected || p.tempState.selectedParents?.has(p.item.parent!))
    ) {
        p.tempState.selectedParents ??= new Set<TreeItem<T>>();
        p.tempState.selectedParents.add(p.item);
    }

    if (p.isSelected)
        return 'selected';
    else if (((p.itemProps as any)?.highlightChildrenOfSelectedParents ?? true) 
        && p.tempState.selectedParents?.has(p.item.parent!))
        return 'parentSelected';
    else
        return 'unselected';
}

interface TempTree<T, K> {
    // There can be just an item, just children, or both
    item: T;
    children?: Map<K, TempTree<T, K>>;
}

/** Converts a list of items to a tree using a user-defined `getParents` function. */
export function getDataAsTree1<T,K=T>(
    items: Iterable<T>, 
    getParents: (item: T) => T[] | undefined, 
    getSelKey = (item: T) => item as unknown as K, 
    isParent?: (item: T) => boolean
): TreeItemM<T>[] {
    const map = new Map<K, TempTree<T, K>>();

    // Convert the items array into a tree structure in `map`
    for (let item of items) {
        // Get the parents of the item
        let key = getSelKey(item);
        let parents = getParents(item);
        let submap = map;
        if (parents) {
            let subtree: TempTree<T, K> | undefined;
            for (let i = 0; i < parents.length; i++) {
                subtree = getOrMakeSubmap(submap, parents[i], getSelKey);
                submap = subtree.children!;
            }
        }
        if (!submap.has(key)) {
            submap.set(key, { item });
        }
    }

    return convertTreeToArrayForm(map, isParent);
}

function getOrMakeSubmap<T,K>(map: Map<K, TempTree<T, K>>, item: T, getSelKey?: (item: T) => K) {
    let key = getSelKey ? getSelKey(item) : item as unknown as K;
    
    let subtree = map.get(key);
    if (!subtree) map.set(key, subtree = { item });

    subtree.children ??= new Map<K, TempTree<T, K>>();
    return subtree;
}

function convertTreeToArrayForm<T, K>(map: Map<K, TempTree<T, K>>, isParent?: (item: T) => boolean, parent?: TreeItem<T>, depth = 0): TreeItemM<T>[] {
    return mapMap(map, (key, treeItem) => {
        let item: TreeItemM<T> = { 
            item: treeItem.item,
            parent,
            depth,
        };
        if (treeItem.children?.size) {
            item.children = convertTreeToArrayForm(treeItem.children, isParent, item, depth + 1);
        } else if (isParent && isParent(treeItem.item)) {
            item.children = [];
        }
        return item;
    });
}

/** Converts a list of items to a tree using a user-defined `getChildren` function.
 *  
 *  TODO: optimize the design so that it is not necessary to call getChildren() on 
 *  non-expanded nodes. */
export function getDataAsTree2<T>(
    items: Iterable<T>,
    getChildren: (item: T) => T[] | undefined,
    parent?: TreeItem<T>,
    depth = 0,
): TreeItemM<T>[] {
    const result: TreeItemM<T>[] = [];

    for (let item of items) {
        let treeItem: TreeItemM<T> = {
            item,
            parent,
            depth,
        };
        let children = getChildren(item);
        if (children) {
            treeItem.children = getDataAsTree2(children, getChildren, treeItem, depth + 1);
        }

        result.push(treeItem);
    }

    return result;
}

function flattenToList<T, K=T>(
    tree_: TreeItemM<T>[],
    expandedParents: ISet<K>,
    p: {
        filter?: ((item: TreeItem<T>, index: number) => boolean),
        getSelKey?: ((item: T) => K),
        sortComparer?: (a: TreeItem<T>, b: TreeItem<T>) => number,
        sort?: (list: TreeItemM<T>[]) => void,
    },
    results: TreeItem<T>[] = []
) {
    let { filter, getSelKey, sort } = p;
    // Apply filtering before sorting
    let tree = tree_;
    if (filter) {
        tree = [];
        for (let i = 0; i < tree_.length; i++) {
            if (filter(tree_[i], i))
                tree.push(tree_[i]);
        }
    }

    if (sort) {
        sort(tree);
    } else if (p.sortComparer) {
        tree.sort(p.sortComparer);
    }

    // Copy items and expanded children to results list
    for (let i = 0; i < tree.length; i++) {
        const item = tree[i];
        results.push(item);

        const key = getSelKey ? getSelKey(item.item) : item.item as unknown as K;
        if (item.children && expandedParents.has(key)) {
            flattenToList(item.children, expandedParents, p, results);
        }
    }
    return results;
}

/** This helper function returns a list of parent paths of a path. For example, 
 *  `getParentPathsOf('C:\\Windows\\System')` returns `['C:', 'C:\\Windows']`. 
 *  Note: `getParentPathsOf('')` returns [] even if `includeSelf` is true. **/
export function getParentPathsOf(path: string|nully, separator = '\\', includeSelf = false): string[] {
    let parents = [];
    if (path) {
        for (let i = 1; i < path.length; i++) {
            if (path[i] === separator) {
                parents.push(path.slice(0, i));
            }
        }
        if (includeSelf) {
            parents.push(path);
        }
    }

    return parents;
}
