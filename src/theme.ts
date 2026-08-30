import { CSSProperties, useContext } from 'react';

import { TableConfigContext } from './config.js';
import { cx, nully } from './util.js';

/**
 *  Theming
 *  -------
 *
 *  The stylesheet `datatable.css` contains all structural styling under stable, prefixed
 *  class names (`.dtbl-*`). Every color/spacing decision in it reads a CSS custom property
 *  (`--dtbl-*`) whose fallback value is the built-in default theme (`lightTheme`).
 *  A theme is a typed bundle of those custom properties, split into two halves that can be
 *  mixed and matched freely with an object spread:
 *
 *  - `TableColors`: color scheme (backgrounds, borders, text and selection colors)
 *  - `TableMetrics`: everything else (cell/item padding, tree indent, resize cursor)
 *  - `TableTheme` is simply `TableColors & TableMetrics`, so any combination such as
 *    `{ ...darkColors, ...compactMetrics }` is a complete theme.
 *
 *  Applying a theme sets the variables on the component's outer element (never on `:root`),
 *  so tables with different themes can coexist on one page.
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
export interface TableColors {
    /** Sets the CSS `color-scheme` property on the container (not a --dtbl-* variable).
     *  `'light dark'` makes `light-dark(...)` color values (as used by the `auto*` presets)
     *  follow the browser's light/dark preference; `'light'`/`'dark'` also render matching
     *  scrollbars inside the scrollable wrapper. Note: `applyTheme` targets `<html>` by
     *  default, where `color-scheme: dark` affects the whole page's form controls and
     *  default canvas — theme a subtree or table instead if that's unwanted. */
    colorScheme?: string;
    /** Background of data rows and list items (--dtbl-row-bg). */
    rowBackground?: string;
    /** Background of the sticky header cells (--dtbl-header-bg; default: inherit, i.e. the
     *  row background, which the header row must repaint to cover scrolled data rows). */
    headerBackground?: string;
    /** Text color of rows and items (--dtbl-text; default: inherit from the page). */
    textColor?: string;
    /** Bottom border of all cells, as a full CSS border value (--dtbl-row-border). */
    rowBorder?: string;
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
     *  Can be a `url(...) x y, fallback` value; defaults to `defaultResizeCursor`. */
    resizeCursor?: string;
}

export interface TableMetrics {
    /** Padding of table cells, unless the `noPadding` item prop is set (--dtbl-cell-padding). */
    cellPadding?: string;
    /** Padding of list/tree items outside tables (--dtbl-item-padding). */
    itemPadding?: string;
    /** Indent per level of tree nesting (--dtbl-indent). A number means pixels. This is
     *  ignored by tables/trees that have an explicit `indentPerLevel` prop. */
    treeIndent?: number | string;
    /** Tint drawn over every other table row — the 1st, 3rd, 5th... (--dtbl-stripe-bg;
     *  default: transparent, i.e. no striping). Although this is a color, it lives in
     *  `TableMetrics` because a translucent
     *  value (see the `stripedRows` preset) reads correctly over any color scheme, making
     *  striping an independent layout choice. Selection and hover tints replace the stripe
     *  on their row. Note: with `virtualize`, off-screen rows collapse into placeholders, so
     *  stripe parity is relative to the rendered rows and can shift while scrolling. */
    stripeBackground?: string;
}

/** A complete visual style for tables/lists: a color scheme plus metrics. The two halves
 *  are independent, so `{ ...darkColors, ...compactMetrics }` is a valid theme. */
export interface TableTheme extends TableColors, TableMetrics {
    /** Extra class name(s) for the outer element, e.g. to add rules beyond the variables. */
    className?: string;
}

/** The double-headed arrow drawn over a column-resize handle: a 40x30 PNG inlined as a data
 *  URI, so that the package ships no separate image asset and needs no bundler support for
 *  one. Exported for callers that want the image on their own resize affordances. */
export const resizeCursorImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAYAAABe3VzdAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAAGJoAABiaAZsyYXAAAAEbSURBVFhH7ZSLDsIgDAA3jf//wUZnb4GlEsbaTmUmuwSpPLobMMahI9M0zfUoSHUllPKU9kdqp+pHErwR6kJ7lr/Mvx0RkXuqFylNd8EtTsG9nIJ7aV40ta8qI3fU3Cljmjks4xiTn8Xdl8cSh1ZQJ7TA2CzqxS3olctEJV2CUblMRNJ8Bmty0paiNrV50rZM1rl1H7FJUCf4FIXIkr8U3Nzib8gBOcmd/q6yKcjb8Cafhpx5pVqYthhqK2kVr83Tcjq37iM2f8VMYkIJ7a2Shi1oAQuua4bENUkrXjlwCUJUMiIHbkHwSkblICQIPNDyUOu4NcKCv+IU3Ev4bESQs5iid+Qjkq6dF3UvDiPIalFKDrHFa/zBFg/DC/as2Q7ADo1PAAAAAElFTkSuQmCC';

/** The `resizeCursor` of every preset: `resizeCursorImage` with its hotspot on the arrow's
 *  pivot, degrading to the browser's own `col-resize` where images are unsupported. Kept in
 *  sync with the `--dtbl-resize-cursor` fallback in datatable.css. */
export const defaultResizeCursor = `url(${resizeCursorImage}) 30 15, col-resize`;

/** The dark scheme: near-black rows with green selection. */
export const darkColors: TableColors = {
    colorScheme: 'dark',
    rowBackground: '#121212',
    headerBackground: 'inherit',
    textColor: 'rgba(255, 255, 255, 0.87)',
    rowBorder: '1px solid #2d2d2d',
    selectedBackground: 'rgba(11, 58, 46, 0.85)',
    hoverSelectedBackground: 'rgba(11, 58, 46, 1)',
    hoverUnselectedBackground: 'rgba(11, 58, 46, 0.2)',
    parentSelectedBackground: 'rgba(11, 58, 46, 0.2)',
    resizeCursor: defaultResizeCursor,
};

/** The light counterpart of `darkColors` (green-tinted selection on white). These values
 *  equal the `var()` fallbacks in datatable.css except that the fallback text color is
 *  `inherit`, so this is (nearly) the appearance of an un-themed table. */
export const lightColors: TableColors = {
    colorScheme: 'light',
    rowBackground: '#ffffff',
    headerBackground: 'inherit',
    textColor: '#1d2321',
    rowBorder: '1px solid #d9e0dd',
    selectedBackground: 'rgba(11, 58, 46, 0.22)',
    hoverSelectedBackground: 'rgba(11, 58, 46, 0.32)',
    hoverUnselectedBackground: 'rgba(11, 58, 46, 0.08)',
    parentSelectedBackground: 'rgba(11, 58, 46, 0.08)',
    resizeCursor: defaultResizeCursor,
};

/** A cooler light scheme: gray header band, gray borders, blue selection. */
export const lightGrayColors: TableColors = {
    colorScheme: 'light',
    rowBackground: '#fbfcfd',
    headerBackground: '#e9edf1',
    textColor: '#1c1c1c',
    rowBorder: '1px solid #c9d1d9',
    selectedBackground: '#cee2f5',
    hoverSelectedBackground: '#bdd7f0',
    hoverUnselectedBackground: 'rgba(30, 60, 90, 0.06)',
    parentSelectedBackground: 'rgba(30, 60, 90, 0.06)',
    resizeCursor: defaultResizeCursor,
};

/** A softer dark scheme: gray rows with blue selection. */
export const darkGrayColors: TableColors = {
    colorScheme: 'dark',
    rowBackground: '#1c1c1c',
    headerBackground: 'inherit',
    textColor: 'rgba(255, 255, 255, 0.87)',
    rowBorder: '1px solid #3a3a3a',
    selectedBackground: '#2a4a68',
    hoverSelectedBackground: '#345a7e',
    hoverUnselectedBackground: 'rgba(255, 255, 255, 0.08)',
    parentSelectedBackground: 'rgba(255, 255, 255, 0.08)',
    resizeCursor: defaultResizeCursor,
};

/** A warm light scheme: cream rows, amber selection. */
export const lightAmberColors: TableColors = {
    colorScheme: 'light',
    rowBackground: '#fff8ec',
    headerBackground: 'inherit',
    textColor: '#4a3210',
    rowBorder: '1px solid #e8d9bd',
    selectedBackground: '#ffd9a0',
    hoverSelectedBackground: '#f5c87e',
    hoverUnselectedBackground: 'rgba(200, 140, 0, 0.10)',
    parentSelectedBackground: 'rgba(200, 140, 0, 0.10)',
    resizeCursor: defaultResizeCursor,
};

/** A warm dark scheme: deep-brown rows, amber selection. */
export const darkAmberColors: TableColors = {
    colorScheme: 'dark',
    rowBackground: '#211709',
    headerBackground: 'inherit',
    textColor: 'rgba(255, 243, 224, 0.9)',
    rowBorder: '1px solid #4a3a1e',
    selectedBackground: 'rgba(196, 128, 28, 0.5)',
    hoverSelectedBackground: 'rgba(196, 128, 28, 0.65)',
    hoverUnselectedBackground: 'rgba(255, 190, 92, 0.12)',
    parentSelectedBackground: 'rgba(255, 190, 92, 0.12)',
    resizeCursor: defaultResizeCursor,
};

/*  The `auto*` schemes below follow the browser's light/dark preference, with no JavaScript
 *  listener: every color is a CSS `light-dark()` pair (supported by all major browsers since
 *  mid-2024), and `colorScheme: 'light dark'` is what tells the browser to pick a side based
 *  on the user's preference. Each pairs the light/dark presets of the same name. */

/** `lightColors` or `darkColors`, following the browser's light/dark preference. */
export const autoColors: TableColors = {
    colorScheme: 'light dark',
    rowBackground: 'light-dark(#ffffff, #121212)',
    headerBackground: 'inherit',
    textColor: 'light-dark(#1d2321, rgba(255, 255, 255, 0.87))',
    rowBorder: '1px solid light-dark(#d9e0dd, #2d2d2d)',
    selectedBackground: 'light-dark(rgba(11, 58, 46, 0.22), rgba(11, 58, 46, 0.85))',
    hoverSelectedBackground: 'light-dark(rgba(11, 58, 46, 0.32), rgba(11, 58, 46, 1))',
    hoverUnselectedBackground: 'light-dark(rgba(11, 58, 46, 0.08), rgba(11, 58, 46, 0.2))',
    parentSelectedBackground: 'light-dark(rgba(11, 58, 46, 0.08), rgba(11, 58, 46, 0.2))',
    resizeCursor: defaultResizeCursor,
};

/** `lightGrayColors` or `darkGrayColors`, following the browser's light/dark preference. */
export const autoGrayColors: TableColors = {
    colorScheme: 'light dark',
    rowBackground: 'light-dark(#fbfcfd, #1c1c1c)',
    headerBackground: 'light-dark(#e9edf1, #1c1c1c)',
    textColor: 'light-dark(#1c1c1c, rgba(255, 255, 255, 0.87))',
    rowBorder: '1px solid light-dark(#c9d1d9, #3a3a3a)',
    selectedBackground: 'light-dark(#cee2f5, #2a4a68)',
    hoverSelectedBackground: 'light-dark(#bdd7f0, #345a7e)',
    hoverUnselectedBackground: 'light-dark(rgba(30, 60, 90, 0.06), rgba(255, 255, 255, 0.08))',
    parentSelectedBackground: 'light-dark(rgba(30, 60, 90, 0.06), rgba(255, 255, 255, 0.08))',
    resizeCursor: defaultResizeCursor,
};

/** `lightAmberColors` or `darkAmberColors`, following the browser's light/dark preference. */
export const autoAmberColors: TableColors = {
    colorScheme: 'light dark',
    rowBackground: 'light-dark(#fff8ec, #211709)',
    headerBackground: 'inherit',
    textColor: 'light-dark(#4a3210, rgba(255, 243, 224, 0.9))',
    rowBorder: '1px solid light-dark(#e8d9bd, #4a3a1e)',
    selectedBackground: 'light-dark(#ffd9a0, rgba(196, 128, 28, 0.5))',
    hoverSelectedBackground: 'light-dark(#f5c87e, rgba(196, 128, 28, 0.65))',
    hoverUnselectedBackground: 'light-dark(rgba(200, 140, 0, 0.10), rgba(255, 190, 92, 0.12))',
    parentSelectedBackground: 'light-dark(rgba(200, 140, 0, 0.10), rgba(255, 190, 92, 0.12))',
    resizeCursor: defaultResizeCursor,
};

/** The default spacing, equal to the `var()` fallbacks in datatable.css. */
export const defaultMetrics: TableMetrics = {
    cellPadding: '6px 6px',
    itemPadding: '6px 10px',
    treeIndent: 20,
};

/** Denser spacing, for information-heavy screens. */
export const compactMetrics: TableMetrics = {
    cellPadding: '2px 6px',
    itemPadding: '2px 8px',
    treeIndent: 14,
};

/** Add-on: gives every other table row (starting with the first) a faint tint. Translucent,
 *  so it works over any color
 *  scheme — combine it with any theme, e.g. `{ ...darkTheme, ...stripedRows }`. */
export const stripedRows: TableMetrics = {
    stripeBackground: 'rgba(128, 128, 128, 0.15)',
};

/** The default theme: `lightColors` with default spacing. */
export const lightTheme: TableTheme = { ...lightColors, ...defaultMetrics };
/** Dark theme (near-black rows, green selection). */
export const darkTheme: TableTheme = { ...darkColors, ...defaultMetrics };
/** Cooler light theme (gray header band, blue selection). */
export const lightGrayTheme: TableTheme = { ...lightGrayColors, ...defaultMetrics };
/** Softer dark theme (gray rows, blue selection). */
export const darkGrayTheme: TableTheme = { ...darkGrayColors, ...defaultMetrics };
/** Warm light theme (cream rows, amber selection). */
export const lightAmberTheme: TableTheme = { ...lightAmberColors, ...defaultMetrics };
/** Warm dark theme (deep-brown rows, amber selection). */
export const darkAmberTheme: TableTheme = { ...darkAmberColors, ...defaultMetrics };
/** `lightTheme` or `darkTheme`, following the browser's light/dark preference. */
export const autoTheme: TableTheme = { ...autoColors, ...defaultMetrics };
/** `lightGrayTheme` or `darkGrayTheme`, following the browser's light/dark preference. */
export const autoGrayTheme: TableTheme = { ...autoGrayColors, ...defaultMetrics };
/** `lightAmberTheme` or `darkAmberTheme`, following the browser's light/dark preference. */
export const autoAmberTheme: TableTheme = { ...autoAmberColors, ...defaultMetrics };

const themeVarNames: Record<Exclude<keyof TableTheme, 'className' | 'colorScheme'>, string> = {
    rowBackground: '--dtbl-row-bg',
    headerBackground: '--dtbl-header-bg',
    textColor: '--dtbl-text',
    rowBorder: '--dtbl-row-border',
    cellPadding: '--dtbl-cell-padding',
    itemPadding: '--dtbl-item-padding',
    treeIndent: '--dtbl-indent',
    stripeBackground: '--dtbl-stripe-bg',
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
    if (theme.colorScheme != null) {
        style.colorScheme = theme.colorScheme;
    }
    for (let key of Object.keys(themeVarNames) as Array<keyof typeof themeVarNames>) {
        let value = theme[key];
        if (value != null) {
            style[themeVarNames[key]] = typeof value === 'number' ? `${value}px` : value;
        }
    }
    return style as CSSProperties;
}

/** Applies a theme to a DOM element ― by default `<html>`, theming every table on the page
 *  (including tables inside portals and ones using the `*Core` components, which render no
 *  outer element of their own to carry the variables). Variables the theme doesn't specify
 *  are removed from the element, so the theme replaces any previously-applied one.
 *
 *  This basically does `Object.assign(document.documentElement.style, themeToCssVars(theme))`
 *  except that `Object.assign` doesn't work on that `style`, so `setProperty` is used instead. */
export function applyTheme(theme: TableTheme | string | nully, element?: HTMLElement) {
    const vars = themeToCssVars(theme) as Record<string, string> | undefined;
    if (vars) {
        const style = (element ?? document.documentElement).style;
        for (let name of [...Object.values(themeVarNames), 'color-scheme']) {
            const value = name === 'color-scheme' ? vars.colorScheme : vars[name];
            if (value != null) {
                style.setProperty(name, String(value));
            } else {
                style.removeProperty(name);
            }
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
