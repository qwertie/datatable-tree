import React, { createContext, CSSProperties, ReactNode, useContext, useMemo } from 'react';

import type { TableTheme } from './theme.js';

/**
 *  TableConfig
 *  -----------
 *
 *  App-wide (or subtree-wide) defaults for the components in this package, so that
 *  individual call sites don't need to configure icons or themes. Provide it once near the
 *  root of your app:
 *
 *      <TableConfig theme={darkTheme}
 *                   icons={{ expanded: <MyChevronDown/>, collapsed: <MyChevronRight/> }}>
 *          <App/>
 *      </TableConfig>
 *
 *  Providers nest: an inner `TableConfig` overrides only the fields it specifies. Anything
 *  not configured falls back to built-in defaults (unicode glyph icons, light theme).
 */
export interface TableIcons {
    /** Sort indicator on a column header sorted ascending (default: ▲). */
    sortAscending?: ReactNode;
    /** Sort indicator on a column header sorted descending (default: ▼). */
    sortDescending?: ReactNode;
    /** Icon on the expander button of an expanded tree item (default: ▾). */
    expanded?: ReactNode;
    /** Icon on the expander button of a collapsed tree item (default: ▸). */
    collapsed?: ReactNode;
}

/** Props passed to `TableConfigValue.renderIconButton`. */
export interface TableIconButtonProps {
    onClick: React.MouseEventHandler<HTMLElement>;
    style?: CSSProperties;
    'aria-label'?: string;
    children?: ReactNode;
}

export interface TableConfigValue {
    icons?: TableIcons;
    /** Renders the tree-expander button. The default renders a plain `<button
     *  className="dtbl-expander">`; override this to use your design system's icon button
     *  (e.g. MUI's `<IconButton size="large">`). */
    renderIconButton?: (props: TableIconButtonProps) => React.ReactElement;
    /** Default theme for tables/lists in this subtree (see `theme.ts`). A component's own
     *  `theme` prop takes precedence. */
    theme?: TableTheme | string;
}

export const TableConfigContext = createContext<TableConfigValue>({});

/** Provides defaults (icons, theme, ...) to all list/tree/table components in a subtree.
 *  Nesting is supported; unspecified fields are inherited from the outer provider. */
export function TableConfig(p: TableConfigValue & { children: ReactNode }) {
    const outer = useContext(TableConfigContext);
    const merged = useMemo<TableConfigValue>(() => ({
        ...outer,
        ...(p.theme !== undefined && { theme: p.theme }),
        ...(p.renderIconButton !== undefined && { renderIconButton: p.renderIconButton }),
        ...((p.icons || outer.icons) && { icons: { ...outer.icons, ...p.icons } }),
    }), [outer, p.icons, p.renderIconButton, p.theme]);

    return <TableConfigContext.Provider value={merged}>{p.children}</TableConfigContext.Provider>;
}

/** A chevron similar to typical icon-font arrows, but with no icon-font dependency. */
function chevron(points: string) {
    return (
        <svg className="dtbl-glyph-svg" viewBox="0 0 24 24" width="1.25em" height="1.25em"
            aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2"
            strokeLinecap="round" strokeLinejoin="round">
            <polyline points={points}/>
        </svg>);
}

const defaultIcons: Required<TableIcons> = {
    sortAscending: chevron('6.5 14.5 12 9 17.5 14.5'),
    sortDescending: chevron('6.5 9.5 12 15 17.5 9.5'),
    expanded: chevron('6.5 9.5 12 15 17.5 9.5'),
    collapsed: chevron('9.5 6.5 15 12 9.5 17.5'),
};

function defaultRenderIconButton(props: TableIconButtonProps) {
    return <button type="button" className="dtbl-expander" {...props}/>;
}

/** Returns the ambient `TableConfig` with all defaults filled in. */
export function useTableConfig(): { icons: Required<TableIcons> } & Required<Pick<TableConfigValue, 'renderIconButton'>> & Pick<TableConfigValue, 'theme'> {
    const config = useContext(TableConfigContext);
    return {
        icons: { ...defaultIcons, ...config.icons },
        renderIconButton: config.renderIconButton ?? defaultRenderIconButton,
        theme: config.theme,
    };
}
