import { CSSProperties, useContext } from 'react';

import { TableConfigContext } from './config';
import { cx, nully } from './util';

/**
 *  Theming
 *  -------
 *
 *  The stylesheet `datatable.css` contains all structural styling under stable, prefixed
 *  class names (`.dtbl-*`). Every color/spacing decision in it reads a CSS custom property
 *  (`--dtbl-*`) whose fallback value is the built-in light theme. A `TableTheme` is a typed
 *  bundle of those custom properties; applying one sets the variables on the component's
 *  outer element (never on `:root`), so tables with different themes can coexist on one page.
 *
 *  Ways to apply a theme:
 *  - App-wide/subtree default: `<TableConfig theme={darkTheme}>...</TableConfig>`
 *  - Whole page, including portals and `*Core` components: `applyTheme(darkTheme)`
 *  - Per table: `<DataTable theme={myTheme} .../>` (overrides the `TableConfig` theme)
 *  - Stylesheet-based: pass a string; it is added as a class to the outer element, and your
 *    stylesheet defines the `--dtbl-*` variables under that class, e.g.
 *
 *        .compact-blue { --dtbl-cell-padding: 2px 4px; --dtbl-selected-bg: #cde; }
 *
 *  When using `DataTableCore`/`TreeListCore`/`ListCore` (which render no outer element),
 *  apply the theme to your own container: `<table {...themeProps(myTheme)}>`.
 */
export interface TableTheme {
    /** Extra class name(s) for the outer element, e.g. to add rules beyond the variables. */
    className?: string;
    /** Background of data rows and list items (--dtbl-row-bg). */
    rowBackground?: string;
    /** Background of the sticky header cells (--dtbl-header-bg; default: inherit, i.e. the
     *  row background, which the header row must repaint to cover scrolled data rows). */
    headerBackground?: string;
    /** Bottom border of all cells, as a full CSS border value (--dtbl-row-border). */
    rowBorder?: string;
    /** Padding of table cells, unless the `noPadding` item prop is set (--dtbl-cell-padding). */
    cellPadding?: string;
    /** Padding of list/tree items outside tables (--dtbl-item-padding). */
    itemPadding?: string;
    /** Background of selected rows/items (--dtbl-selected-bg). */
    selectedBackground?: string;
    /** Background of hovered selected rows (--dtbl-hover-selected-bg). */
    hoverSelectedBackground?: string;
    /** Background of hovered unselected rows (--dtbl-hover-unselected-bg). */
    hoverUnselectedBackground?: string;
    /** Background of rows whose (grand)parent row is selected, when the
     *  `highlightChildrenOfSelectedParents` item prop is enabled (--dtbl-parent-selected-bg). */
    parentSelectedBackground?: string;
    /** CSS `cursor` shown over the column-resize drag handle (--dtbl-resize-cursor).
     *  Can be a `url(...) x y, fallback` value. */
    resizeCursor?: string;
}

/** The built-in light theme. These values equal the `var()` fallbacks in datatable.css, so
 *  applying `lightTheme` is equivalent to applying no theme at all. */
export const lightTheme: TableTheme = {
    rowBackground: '#ffffff',
    headerBackground: 'inherit',
    rowBorder: '1px solid #dcdcdc',
    cellPadding: '6px 6px',
    itemPadding: '6px 10px',
    selectedBackground: '#cee2f5',
    hoverSelectedBackground: '#bdd7f0',
    hoverUnselectedBackground: 'rgba(0, 0, 0, 0.06)',
    parentSelectedBackground: 'rgba(0, 0, 0, 0.06)',
    resizeCursor: 'col-resize',
};

/** The built-in dark theme. */
export const darkTheme: TableTheme = {
    rowBackground: '#1c1c1c',
    headerBackground: 'inherit',
    rowBorder: '1px solid #3a3a3a',
    cellPadding: '6px 6px',
    itemPadding: '6px 10px',
    selectedBackground: '#2a4a68',
    hoverSelectedBackground: '#345a7e',
    hoverUnselectedBackground: 'rgba(255, 255, 255, 0.08)',
    parentSelectedBackground: 'rgba(255, 255, 255, 0.08)',
    resizeCursor: 'col-resize',
};

const themeVarNames: Record<Exclude<keyof TableTheme, 'className'>, string> = {
    rowBackground: '--dtbl-row-bg',
    headerBackground: '--dtbl-header-bg',
    rowBorder: '--dtbl-row-border',
    cellPadding: '--dtbl-cell-padding',
    itemPadding: '--dtbl-item-padding',
    selectedBackground: '--dtbl-selected-bg',
    hoverSelectedBackground: '--dtbl-hover-selected-bg',
    hoverUnselectedBackground: '--dtbl-hover-unselected-bg',
    parentSelectedBackground: '--dtbl-parent-selected-bg',
    resizeCursor: '--dtbl-resize-cursor',
};

/** Converts a theme to CSS custom properties, for the `style` of a container element. */
export function themeToCssVars(theme: TableTheme | string | nully): CSSProperties | undefined {
    if (theme == null || typeof theme === 'string') {
        return undefined;
    }
    let style: Record<string, string> = {};
    for (let key of Object.keys(themeVarNames) as Array<keyof typeof themeVarNames>) {
        if (theme[key] != null) {
            style[themeVarNames[key]] = theme[key]!;
        }
    }
    return style as CSSProperties;
}

/** Applies a theme to a DOM element ― by default `<html>`, theming every table on the page
 *  (including tables inside portals and ones using the `*Core` components, which render no
 *  outer element of their own to carry the variables).
 * 
 *  This basically does `Object.assign(document.documentElement.style, themeToCssVars(theme))`
 *  except that `Object.assign` doesn't work on that `style`, so `setProperty` is used instead. */
export function applyTheme(theme: TableTheme | string | nully, element?: HTMLElement) {
    const vars = themeToCssVars(theme);
    if (vars) {
        const style = (element ?? document.documentElement).style;
        for (let [name, value] of Object.entries(vars)) {
            style.setProperty(name, String(value));
        }
    }
}

/** Converts a theme to `{ className, style }` for spreading onto a container element. */
export function themeProps(theme: TableTheme | string | nully) {
    return {
        className: typeof theme === 'string' ? theme : theme?.className,
        style: themeToCssVars(theme),
    };
}

/** Resolves the effective theme (the `theme` prop of a component if given, otherwise the
 *  `TableConfig` theme) into a class name and style to merge into a container element. */
export function useThemeProps(themeProp: TableTheme | string | nully): { className?: string, style?: CSSProperties } {
    const config = useContext(TableConfigContext);
    const theme = themeProp ?? config.theme;
    const { className, style } = themeProps(theme);
    return { className: cx(className) || undefined, style };
}
