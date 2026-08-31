import React, { createContext, useEffect, useMemo, useRef } from 'react';

import { Holder } from 'holders';

import {
    coalesce, useForceUpdate, useHeldStateIfNotGivenBy, useIsReadOnlyContext,
    useStatefulObjectIfNotGivenBy
} from './hooks.js';
import { ISet } from './interfaces.js';
import {
    ListVirtualItem, ListVirtualizer, ListVirtualSlot, VirtualizationSettings
} from './ListVirtualizer.js';
import { getReactivityAdapter, reactive, useWatched } from './reactivity.js';
import { classAndStyle, Styles } from './styles.js';
import { TableTheme, useThemeProps } from './theme.js';
import { cx, isCtrlOrCmd, nully } from './util.js';

import type { TreeItemProps, TreeItem } from './TreeList.js';

// List => TreeList => DataTable

/** Main properties of a `<ListBox>` or `<ListCore>`. The only required prop is `list`.
 * 
 *  T: Type of each item in the list
 *  K: Type of the "sel key" for each item (see `selection` and `getSelKey`)
 *  ItemProps: type of additional props passed to each item, e.g. for styling
 */
export interface ListCoreProps<T, K=T, ItemProps=DefaultListItemProps> {
    /** List of items to display. */
    list: T[];
    /** This is the set of selected items. If not provided, items can still be
     *  selected but the selection state is internal to the list.
     *  If the caller wishes to re-render on changes to the set of selected 
     *  items, it can use a MobX `observable(set)` rather than a plain `Set<K>`.
     *  `ListCore` uses `runInAction` just in case it's an `ObservableSet`.
     *  If type `K` isn't the same as `T`, you must provide a `getSelKey` prop. */
    selection?: ISet<K>;
    /** Whether to support selecting multiple things (default: no). 'noCtrl'
     *  mode is a multiselect mode in which each click is treated as if the
     *  Ctrl key (⌘ on Mac) is pressed; if it is actually pressed then a single
     *  item is selected and the rest of the selection is cleared.
     * 
     *  'noSelect' mode prevents the selection from being changed by the user,
     *  so if the app itself does not select anything, nothing can be selected. */
    selMode?: 'single'|'multi'|'invertCtrl'|'noSelect';
    /** Called to render a T value. If this is not provided, `defaultRenderItem` is
     *  called to render each item. */
    renderItem?: (item: T, props: ListItemProps<T, K, ItemProps>) => React.ReactNode;
    /** Component type used to render the entire row (including an outer `div` or `tr`).
     *  This is expected to forward a ref so that arrow keys can scroll the item into
     *  view. */
    RenderItem?: React.ComponentType<ListItemProps<T, K, ItemProps>>;
    /** This is called immediately when an item is clicked, and if it returns 
        'abort' the click on the item will be ignored rather than changing the 
        selection. */
    onClickItem?: (this: ModifiedListItemProps<T, K, ItemProps>, item: T) => void|'abort' | Promise<void|'abort'>; 
    /** Lists in React require a `key` prop. This function is called to get that key.
     *  If this is omitted, the index is used as the key. NOTE: in React 18 it is 
     *  documented that "Non-unique keys may cause children to be duplicated and/or 
     *  omitted" and duplicate list items have been observed in this context when there 
     *  are duplicate keys. If you cannot guarantee unique keys, it is better not to
     *  provide `getKey` at all (but this can cause its own problems, e.g. items losing
     *  focus when the list order changes). */
    getKey?: (item: T) => number|string;
    /** If the items are stored in wrappers that can change between renders, 
     *  provide this function to get a subobject or id of the item that does
     *  not change between renders. These "sel keys" are used in `selection`
     *  (and in `expandedParents` in the related `TreeList` component). */
    getSelKey?: (item: T) => K;
    /** This is called for each item, if you provide it. Items for which this function
     *  returns false are hidden. */
    filter?: (item: T, index: number) => boolean;
    /** The most recently clicked item */
    lastClicked?: Holder<K|undefined>;
    /** props that should apply to each item (usually Styles: `className` and `style`).
     *  If `RenderItem` is provided, these props are forwarded to it. In a `<DataTable>`,
     *  any styles in this object are applied to the row as a whole, not to each cell. */
    itemProps?: ItemProps | ((item: T, i: number) => ItemProps | undefined);
    /** If true, the whole list is read-only. If `undefined`, `useIsReadOnlyContext` 
     *  is used to decide whether the whole list is read-only. */
    readOnly?: boolean;
    /** These settings enable virtualization, which speeds up list rendering by not rendering
     *  off-screen items. */
    virtualize?: VirtualizationSettings<T>;
    /** Called when virtualization is enabled to render a placeholder element for a 
     *  virtualized gap. Set the gap element's `ref` prop to the `ref` parameter; the list uses
     *  the `ref` to observe the gap so it can become real when it nears the viewport. */
    virtualGapRenderer?: (height: number, ref?: React.Ref<Element>) => React.ReactNode;
    /** Content to display when the list is empty. If this is a string, it's "grayed out"
     *  using `opacity: 0.5`. */
    placeholder?: React.ReactNode;
}

// This is the type of `this` in `onClick`. Omit certain prop(s) so that `DataTable`/`TreeList`
// type-check when they calls `onClick`.
export type ModifiedListItemProps<T, K, ItemProps> = Omit<ListItemProps<T, K, ItemProps>, 'renderItem'>;

/** Props passed to the `ListCoreProps.RenderItem` component, if you provide one. */
export interface ListItemProps<T, K=T, ItemProps=DefaultListItemProps> {
    /** An item to be rendered */
    item: T;
    /** Whether this item is selected. The special value `null` indicates that the selection
     *  box above a list or dropdown list is being rendered. */
    isSelected: boolean|null;
    /** A function to call when the list item is clicked. It selects the item. */
    onClick(this: ModifiedListItemProps<T, K, ItemProps>, item: T, event: React.MouseEvent<HTMLDivElement>): void;
    /** The React key for this item (from `ListCoreProps.getKey()`). 
     *  (React doesn't allow it to be called `key`.) */
    reactKey: number|string;
    /** The "sel key" for this item (from `ListCoreProps.getSelKey()`) */
    selKey: K;
    /** This is true if the entire list should be rendered as read-only */
    readOnly: boolean;
    /** Item renderer provided to `ListCoreProps`, if any */
    renderItem: (item: T, props: ListItemProps<T, K, ItemProps>) => React.ReactNode;
    /** Item properties from `ListCoreProps.itemProps` */
    itemProps?: ItemProps;
    /** Used by TreeList and DataTable */
    tempState: { selectedParents?: Pick<ISet<T>, 'add' | 'delete' | 'has'>; };
}

export type DefaultListItemProps = Styles & {
    ref?: React.Ref<HTMLDivElement>;
    /** Requests that a default level of padding not be added by the default item renderer */
    noPadding?: boolean|nully;
};

/** A basic list widget that supports selecting items, with optional multiselect support.
    It creates a sequence of rendered list items in <>{...}</>, i.e. with no parent 
    element. However, each item is wrapped in a <div> in order to (1) attach a click
    handler and (2) highlight the item if it is selected. */
export const ListCore = reactive(function ListCore<T, K=T, ItemProps extends Styles = DefaultListItemProps>(
    p: ListCoreProps<T, K, ItemProps>
) {
    const forceUpdate = useForceUpdate();
    const selection = useWatched(useStatefulObjectIfNotGivenBy(p.selection, () => new Set<K>()));
    const lastClicked = useHeldStateIfNotGivenBy<K>(p.lastClicked);
    const readOnly = coalesce(p.readOnly, useIsReadOnlyContext());
    const RenderItem = p.RenderItem ?? DefaultListItem as React.ComponentType<ListItemProps<T, K, any>>;
    const renderItem = p.renderItem ?? defaultRenderItem;
    const getSelKey = p.getSelKey ?? (x => x as unknown as K);

    type VirtualKey = K | string | number;
    const { virtualizer, virtualGapRenderer, isFixedHeight } = useVirtualization();

    // To avoid re-rendering every item on every render, the `onClick` and `tempState` props must
    // not change between renders. To accomplish that, we need a ref that holds every local 
    // variable used by `onClick` so that `onClick` can use that instead of local variables, so
    // that we can always pass the "original" version of `onClick` from the first render. Although
    // this `tempState` refis used as the `tempState` prop on `RenderItem`, `RenderItem` is 
    // expected not to access these local variables (it only uses `selectedParents`).
    const tempState = useRef({
        selectedParents: undefined, onClick, listCoreProps: p, readOnly, getSelKey, selection, lastClicked, forceUpdate
    });
    Object.assign(tempState.current, {
        listCoreProps: p, readOnly, getSelKey, selection, lastClicked, forceUpdate
    });
    

    let placeholder;
    if (p.list.length === 0) {
        placeholder = typeof p.placeholder === 'string'
            ? <span style={{ opacity: 0.5 }}>{p.placeholder}</span>
            : p.placeholder;
    }

    return (
        <ListCoreContext.Provider value={p}>
            {virtualizer
                ? renderVirtualizedList()
                : p.list.map((item, i) => {
                    if (p.filter && !p.filter(item, i)) {
                        return undefined;
                    } else {
                        return renderRow(item, i, getReactKey(item, i));
                    }
                })}
            {placeholder}
        </ListCoreContext.Provider>);

    function renderRow(
        item: T,
        index: number,
        reactKey: number|string,
        virtualRef?: React.Ref<Element>
    ) {
        const selKey = getSelKey(item);
        let itemProps = typeof p.itemProps === 'function' ? p.itemProps(item, index) : p.itemProps;
        if (virtualRef) {
            const mergedRef = mergeRefs(
                (itemProps as DefaultListItemProps | undefined)?.ref,
                virtualRef
            );
            itemProps = {
                ...(itemProps ?? {}),
                ref: mergedRef,
            } as unknown as ItemProps;
        }
        return (<RenderItem
            item={item}
            isSelected={selection.has(selKey)}
            onClick={tempState.current.onClick}
            key={reactKey} reactKey={reactKey}
            selKey={selKey}
            readOnly={readOnly}
            renderItem={renderItem}
            itemProps={itemProps}
            tempState={tempState.current}/>);
    }

    function getReactKey(item: T, index: number): number|string {
        if (p.getKey) {
            return p.getKey(item);
        }
        const selKey = getSelKey(item);
        if (typeof selKey === 'string' || typeof selKey === 'number') {
            return selKey;
        }
        return index;
    }

    async function onClick(this: ModifiedListItemProps<T, K, ItemProps>, item: T, e: React.MouseEvent<HTMLDivElement, MouseEvent>) {
        // THIS FUNCTION MUST NOT USE ANY LOCAL VARIABLES (except tempState.current) because
        // the same instance of it is used during every render (so all locals may be outdated).
        const s = tempState.current, p = s.listCoreProps;

        if (s.readOnly)
            return;

        if (p.onClickItem && (await p.onClickItem.call(this, item)) === 'abort') 
            return;

        let i = p.list.indexOf(item);
        let selKey = s.getSelKey(item);

        getReactivityAdapter().runInAction(() => {
            let lastClickedIndex: number;
            let allowMultiSelect = p.selMode === 'multi' || p.selMode === 'invertCtrl';
            if (allowMultiSelect && e.shiftKey && (lastClickedIndex = getLastClickedIndex()) >= 0 && i >= 0) {
                // Select all (and only) from lastIndex to i inclusive
                let i0 = i, iLast = lastClickedIndex;
                if (i0 > iLast)
                    (i0 = iLast, iLast = i); // swap them
                s.selection.clear();
                for (; i0 <= iLast; i0++) {
                    if (!p.filter || p.filter(p.list[i0], i0)) {
                        s.selection.add(getSelKey(p.list[i0]));
                    }
                }
            } else if (allowMultiSelect && isCtrlOrCmd(e) === (p.selMode !== 'invertCtrl')) {
                if (s.selection.has(selKey))
                    s.selection.delete(selKey);
                else
                    s.selection.add(selKey);
            } else if (p.selMode !== 'noSelect') {
                s.selection.clear();
                s.selection.add(selKey);
            }
            s.lastClicked.set(selKey);
            s.forceUpdate();
        });

        function getLastClickedIndex() {
            let lastItem = s.lastClicked.get();
            if (lastItem === undefined) {
                return -1;
            }
            return p.list.findIndex(x => s.getSelKey(x) === lastItem);
        }
    }

    function useVirtualization() {
        const virtualize = p.virtualize;
        const canVirtualize = !!virtualize?.height && ListVirtualizer.isSupportedByBrowser();
        const virtualizer = useMemo(() => {
            if (!canVirtualize)
                return undefined;

            return new ListVirtualizer<T, VirtualKey>({
                containerRef: virtualize?.containerRef,
                margin: virtualize?.margin,
                height: virtualize?.height,
                onVisibilityChange: forceUpdate,
            });
        }, [canVirtualize, virtualize?.containerRef, virtualize?.containerRef?.current, virtualize?.margin, forceUpdate]);
        
        useEffect(() => {
            return () => virtualizer?.disconnect();
        }, [virtualizer]);

        if (virtualizer && virtualize) {
            const height = virtualize.height;
            virtualizer.itemHeight = typeof height === 'number' ? Math.max(height, 1) : height;
        }

        return {
            virtualizer,
            isFixedHeight: typeof virtualize?.height === 'number',
            virtualGapRenderer: p.virtualGapRenderer ?? 
                ((height: number, ref?: React.Ref<Element>) =>
                    <div ref={ref as React.Ref<HTMLDivElement>} style={{ height }}/>)
        };
    }

    function renderVirtualizedList() {
        const v = virtualizer!;
        const itemsToRender: ListVirtualItem<T, VirtualKey>[] = [];
        for (let i = 0; i < p.list.length; i++) {
            const item = p.list[i];
            if (p.filter && !p.filter(item, i)) {
                continue;
            }
            const reactKey = getReactKey(item, i);
            itemsToRender.push({ item, key: reactKey, index: i, reactKey });
        }
        const slots: ListVirtualSlot<T, VirtualKey>[] = v.buildPlan(itemsToRender);
        return slots.map(slot => {
            if (!slot.real) {
                const gapRef = slot.keys.length > 0 ? v.createObserverRef(slot.keys) : undefined;
                return (
                    <React.Fragment key={slot.key}>
                        {virtualGapRenderer(slot.height, gapRef)}
                    </React.Fragment>
                );
            }

            const rowRef = isFixedHeight ? undefined : v.createObserverRef(slot.key);
            return renderRow(slot.item, slot.index, slot.reactKey, rowRef);
        });
    }
});

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
    const activeRefs = refs.filter(Boolean) as React.Ref<T>[];
    if (activeRefs.length === 0) {
        return undefined;
    }
    if (activeRefs.length === 1) {
        return activeRefs[0];
    }
    return (value: T | null) => {
        for (const ref of activeRefs) {
            if (typeof ref === 'function') {
                ref(value);
            } else {
                (ref as React.MutableRefObject<T | null>).current = value;
            }
        }
    };
}

export const ListCoreContext = createContext<ListCoreProps<any, any, any>>({ list: [] });

export const DefaultListItem = reactive(function DefaultListItem<T, ItemProps extends DefaultListItemProps>(
    p: ListItemProps<T,unknown,ItemProps>
) {
    const styles = useListCoreStyles();
    let className = p.isSelected ? styles.selected : styles.unselected;
    if (!p.itemProps?.noPadding)
        className = cx(className, styles.padding);
    const styling = classAndStyle(p.itemProps, className);
    const { ref: itemRef, ...itemProps } = (p.itemProps ?? {}) as DefaultListItemProps;

    const rendered = (p.renderItem ?? defaultRenderItem)(p.item, p);
    let wrapped = (
        <div ref={itemRef} {...itemProps} onClick={e => p.onClick(p.item, e)} {...styling}>
            {rendered}
        </div>);
    
    if (p.readOnly) {
        // Put a filter on top that grays out the contents of the row
        wrapped = <div style={{ position: 'relative' }}>
            {wrapped}
            <div className={styles.readOnlyWrapper}/>
        </div>;
    }
   
    return wrapped;
});

export function defaultRenderItem(item: any, props?: { isSelected: boolean|null }): React.ReactNode {
    if (typeof item?.name === 'string')
        return <span>{item.name}</span>;
    else if (typeof item?.toString === 'function')
        return <span>{item.toString()}</span>;
    else
        return <span>{item}</span>;
}

export interface ListBoxProps<T, K=T, ItemProps=Styles>
    extends ListCoreProps<T,K,ItemProps>, Styles {
    /** Theme for this list; overrides the ambient `TableConfig` theme. */
    theme?: TableTheme | string | nully;
};

/** A list of items with keyboard and mouse interface for selecting items.
    TODO: add the keyboard interface! (note: we already have a keyboard
          interface in `DropDownSearchBox` after dropdown occurs) */
export function ListBox<T, K=T, ItemProps extends Styles = DefaultListItemProps>(p: ListBoxProps<T, K, ItemProps>) {
    const styles = useListCoreStyles();
    const theme = useThemeProps(p.theme);
    return (
        <div tabIndex={0} {...classAndStyle(p, cx(styles.outerDiv, theme.className), theme.style)}>
            <ListCore<T, K, ItemProps> {...p}/>
        </div>);
}

/** The class names used to render list items (defined in datatable.css). These are stable,
 *  but exposed as an object so that code written against the earlier makeStyles-based API
 *  keeps working. Colors come from CSS variables; see `TableTheme`. */
export const listCoreClasses: Record<'outerDiv'|'selected'|'unselected'|'parentSelected'|'padding'|'readOnlyWrapper', string> = {
    outerDiv: 'dtbl-list-outer',
    selected: 'dtbl-selected',
    unselected: 'dtbl-unselected',
    // Used by TreeList.tsx and DataTable.tsx
    parentSelected: 'dtbl-parent-selected',
    padding: 'dtbl-item-padding',
    readOnlyWrapper: 'dtbl-readonly-overlay',
};

export function useListCoreStyles() {
    return listCoreClasses;
}
