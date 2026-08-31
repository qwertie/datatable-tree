import { RefObject } from 'react';

export interface VirtualizationSettings<T> {
    /** Per-row virtualization height in pixels, or a function that returns a  height for a
     *  given row item. The virtualizer renders groups of off-screen rows as empty placeholders
     *  based on this height until they come into view. If this is a function that returns 
     *  `false` for an item, the item is left unvirtualized (always rendered). A height of 0
     *  is not supported and acts like false. **/
    height: number | ((item: T) => number | false);
    /** Vertical buffer margin that makes rows "real" before they enter the viewport,
     *  to reduce pop-in and allow a wider range of Ctrl+F searching. */
    margin?: number;
    /** This is only necessary when using virtualization with `DataTableCore` (not 
     *  `DataTable`). It's the ref of the scrolling container in which the `DataTableCore`
     *  is placed, which is used as the root element for row virtualization. */
    containerRef?: RefObject<HTMLElement> | RefObject<HTMLDivElement>;
}

export type ListVirtualItem<T, K> = {
    item: T;
    key: K;
    index: number;
    reactKey: string | number;
};

export type ListVirtualSlot<T, K> =
    | { real: true; item: T; key: K; index: number; reactKey: string | number }
    | { real: false; height: number; key: string; keys: K[] };

export type ListVirtualizerOptions<T> = VirtualizationSettings<T> & { onVisibilityChange: () => void; };

export class ListVirtualizer<T, K> {
    itemHeight: VirtualizationSettings<T>['height'];
    visible = new Set<K>();

    private readonly containerRef?: RefObject<HTMLElement> | RefObject<HTMLDivElement>;
    private readonly margin: number;
    private readonly onVisibilityChange: () => void;
    private readonly nodeToKeys = new Map<Element, K[]>();
    private readonly observer?: IntersectionObserver;

    static isSupportedByBrowser() {
        return typeof window !== 'undefined' && !!window.IntersectionObserver;
    }

    constructor(options: ListVirtualizerOptions<T>) {
        this.itemHeight = options.height;
        this.containerRef = options.containerRef;
        this.margin = options.margin ?? 400;
        this.onVisibilityChange = options.onVisibilityChange;
        if (ListVirtualizer.isSupportedByBrowser()) {
            this.observer = new IntersectionObserver(this.onIntersect, {
                root: options.containerRef?.current ?? undefined,
                rootMargin: this.margin + 'px 0px',
            });
        }
    }

    disconnect() {
        this.observer?.disconnect();
        this.nodeToKeys.clear();
    }

    createObserverRef(keys: K | K[]) {
        if (!this.observer) {
            return undefined;
        }

        const keyList = Array.isArray(keys) ? keys : [keys];
        let lastElement: Element | null = null;
        return (element: Element | null) => {
            if (!this.observer) {
                return;
            }
            if (lastElement) {
                this.unobserve(lastElement);
            }
            if (element) {
                this.observe(keyList, element);
            }
            lastElement = element;
        };
    }

    buildPlan(items: ListVirtualItem<T, K>[]): ListVirtualSlot<T, K>[] {
        const slots: ListVirtualSlot<T, K>[] = [];
        if (this.visible.size > items.length) {
            const currentKeys = new Set(items.map(item => item.key));
            for (const key of this.visible) {
                if (!currentKeys.has(key)) {
                    this.visible.delete(key);
                }
            }
        }
        const fixedHeight = this.getDefaultRowHeight();
        if (fixedHeight) {
            this.markVisibleRange(items, fixedHeight);
        }

        let gapKeys: K[] = [];
        let gapHeight = 0;
        for (const item of items) {
            const height = this.getItemHeight(item.item);
            const canVirtualize = height != null && height > 0;
            if (!canVirtualize || this.visible.has(item.key)) {
                if (gapHeight > 0) {
                    slots.push(this.buildGap(gapKeys, gapHeight));
                    gapKeys = [];
                    gapHeight = 0;
                }
                slots.push({
                    real: true,
                    item: item.item,
                    key: item.key,
                    index: item.index,
                    reactKey: item.reactKey,
                });
                continue;
            }

            gapKeys.push(item.key);
            gapHeight += height;
        }

        if (gapHeight > 0) {
            slots.push(this.buildGap(gapKeys, gapHeight));
        }
        return slots;
    }

    private buildGap(keys: K[], height: number): ListVirtualSlot<T, K> {
        const firstKey = keys[0];
        const gapKey = `gap-${String(firstKey)}-${keys.length}`;
        return { real: false, height, key: gapKey, keys };
    }

    private getItemHeight(item: T): number | undefined {
        const height = typeof this.itemHeight === 'function'
            ? this.itemHeight(item)
            : this.itemHeight;
        if (height === false) {
            return undefined;
        }
        if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) {
            return undefined;
        }
        return height;
    }

    private observe(keys: K[], element: Element) {
        if (!this.observer) {
            return;
        }
        this.nodeToKeys.set(element, keys);
        this.observer.observe(element);
    }

    private unobserve(element: Element) {
        if (!this.observer) {
            return;
        }
        this.nodeToKeys.delete(element);
        this.observer.unobserve(element);
    }

    private onIntersect = (entries: IntersectionObserverEntry[]) => {
        let changed = false;
        for (const entry of entries) {
            if (!entry.isIntersecting) {
                continue;
            }
            const keys = this.nodeToKeys.get(entry.target);
            if (!keys) {
                continue;
            }
            const maxToAdd = keys.length === 1 ? 1 : this.getChunkSize(entry);
            let added = 0;
            for (const key of keys) {
                if (!this.visible.has(key)) {
                    this.visible.add(key);
                    changed = true;
                    added++;
                    if (added >= maxToAdd) {
                        break;
                    }
                }
            }
            if (keys.length > 1 && added > 0) {
                if (added >= keys.length) {
                    this.unobserve(entry.target);
                } else {
                    keys.splice(0, added);
                }
            }
        }
        if (changed) {
            this.onVisibilityChange();
        }
    };

    private getChunkSize(entry: IntersectionObserverEntry) {
        const rowHeight = this.getDefaultRowHeight() ?? 50;
        const rootHeight = entry.rootBounds?.height
            ?? this.containerRef?.current?.clientHeight
            ?? 600;
        const targetHeight = rootHeight + this.margin * 2;
        return Math.max(1, Math.ceil(targetHeight / rowHeight));
    }

    private getDefaultRowHeight(): number | undefined {
        if (typeof this.itemHeight === 'number' && Number.isFinite(this.itemHeight) && this.itemHeight > 0) {
            return this.itemHeight;
        }
        return undefined;
    }

    private markVisibleRange(items: ListVirtualItem<T, K>[], rowHeight: number) {
        const container = this.containerRef?.current;
        if (!container) {
            return;
        }
        const margin = this.margin;
        const scrollTop = container.scrollTop ?? 0;
        const viewportHeight = container.clientHeight ?? 0;
        const start = Math.max(0, Math.floor((scrollTop - margin) / rowHeight));
        const end = Math.min(
            items.length,
            Math.ceil((scrollTop + viewportHeight + margin) / rowHeight)
        );
        for (let i = start; i < end; i++) {
            this.visible.add(items[i].key);
        }
    }
}
