import { createContext, CSSProperties, ReactNode, Ref, RefObject, useContext, useRef, useState } from 'react';

import { Holder } from 'holders';

import { useTableConfig } from './config.js';
import { Draggable } from './Draggable.js';
import { coalesce, useForceUpdate } from './hooks.js';
import { IMapSource } from './interfaces.js';
import { useListCoreStyles } from './ListBox.js';
import { VirtualizationSettings } from './ListVirtualizer.js';
import {
    getReactivityAdapter, reactive, useComputed, useWatched, WatchableArrayLike
} from './reactivity.js';
import { classAndStyle, Styles } from './styles.js';
import { TableTheme, useThemeProps } from './theme.js';
import {
    getSelectionClass, TreeItem, TreeItemM, TreeItemProps, TreeListAuxProps, TreeListCore,
    TreeListMainProps
} from './TreeList.js';
import { cx, newObjectWithPrototype, nully, Optionalize } from './util.js';

/**
 *  `DataTable` overview
 *  --------------------
 * 
 *  `DataTable` and `DataTableCore` are based on `TreeListCore`, so please have a look at
 *  the simpler `TreeList`/`TreeListCore` components first. The difference is that while
 *  `TreeList` is a tree of "items", `DataTable` is a tree of "rows" and therefore adds
 *  a set of columns and column headers. If you want a plain table rather than a tree, 
 *  simply don't provide properties that would make it a tree.
 * 
 *  - The only required props are `columns` and `list` (or `tree`). `list` is an array of any
 *    type `T`, while `columns` is typically an array of `DataTableColumn<T>`.
 *  - `DataTable` is the usual choice. `DataTableCore` is the same, but omits the outer
 *    `<div>` and `<table>` elements (which is useful if you want to change the rendering
 *    method, e.g. to avoid `table` in favor of flexbox).
 *  - The table uses `table-layout: fixed`, so the widths of the columns are determined by
 *    the header row alone. If you provide a numeric/Holder `width` for a column, the user
 *    can resize it by dragging the right edge of the column header.
 *  - To make a tree, provide a `getChildren` or `getParents` prop and set `isTreeCol: true`
 *    on exactly one of the columns.
 *  - If you want to mix different kinds of rows on a single table (often parents and 
 *    children are different things, for example), the `getRowConfig` prop lets you 
 *    configure behavior for each row type individually (see example below).
 * 
 *  Most important types
 *  --------------------
 *  
 *  - `DataTableProps`: props of `DataTable`. Inherits `DataTableCoreProps`, `TreeListMainProps`,
 *    `TreeListAuxProps` and most of `ListCoreProps`.
 *  - `DataTableColumn<T,...>`: settings for a single column. Inherits from
 *    `DataTableCellConfig<T,T,...>`.
 *  
 *  Commonly used inherited props (see `TreeList.tsx` / `ListBox.tsx` for full docs):
 *  - Selection (`ListCoreProps`): `selMode` (`'single'|'multi'|'invertCtrl'|'noSelect'`),
 *    `selection`, `onClickItem`, `lastClicked`
 *  - Identity (`ListCoreProps`): `getKey` (React key), `getSelKey` (stable key for selection &
 *    expanded state)
 *  - Tree (`TreeListMainProps`/`TreeListAuxProps`): `getParents` or `getChildren`,
 *    `expandedParents`, `indentPerLevel`
 *  - Filtering, sorting & display: `filter`, `sortComparer`/`sort` (default order), `itemProps`
 *    (per-row `<tr>` props), `virtualize`, `readOnly`, `placeholder`
 *  
 *  Support for multiple row types
 *  ------------------------------
 * 
 *  A table has a single set of columns, but the way values are chosen for a column can be 
 *  specified separately for each row type. Here is a simple example of a "file browser" to
 *  explain the principle:
 * 
 *      class FileInfo {
 *          constructor(public name: string, public folderPath: string, public size: number, public modified: Date) {}
 *      }
 *      
 *      const files = [
 *          new FileInfo('README.md', '', 1345, new Date(2024,0,2)),
 *          new FileInfo('index.html', 'Documents', 1345, new Date(2024,0,2)),
 *          new FileInfo('Life 3.0.pdf', 'Documents/Books/Nonfiction', 5235091, new Date(2022,2,3)),
 *          new FileInfo('Rules for Radicals.pdf', 'Documents/Books/Nonfiction', 583020, new Date(2022,0,1)),
 *          new FileInfo('IMG_20240106_101958_861.jpg', 'Documents/Photos', 5830220, new Date(2024,0,6)),
 *          new FileInfo('IMG_20240107_141614_680.jpg', 'Documents/Photos', 5731990, new Date(2024,0,7)),
 *          new FileInfo('test.pdf', 'Books/Nonfiction', 5235091, new Date(2022,2,3)),
 *      ];
 *      
 *      export function FileTree() {
 *          // You don't have to memoize the column configuration, but hey, why not?
 *          const { columns, folderConfig } = useMemo(getColumnsAndRowConfigs, []);
 *      
 *          return (
 *              // TypeScript can infer the type argument(s), but in case of a type error, the 
 *              // error message tends to be easier to understand if the type argument is explicit.
 *              <DataTable<FileInfo|string>
 *                  columns={columns}
 *                  list={files}
 *                  // `getParents` is only called for items in `list`, all of which are `FileInfo`.
 *                  getParents={item => getParentPathsOf((item as FileInfo).folderPath, '/', true)}
 *                  getRowConfig={item => {
 *                      if (typeof item.item === 'string') {
 *                          return folderConfig;
 *                      }
 *                  }}
 *                  // Note: if your folders close, or the selection is lost, whenever the outer 
 *                  //       component is re-rendered, it means you need to add a `getSelKey` prop. 
 *                  //       But in this example the folders are just strings, which serve as 
 *                  //       their own keys.
 *              />);
 *      
 *          function getColumnsAndRowConfigs() {
 *              // Basic column configuration
 *              let columns: DataTableColumn<string|FileInfo>[] = [
 *                  {
 *                      name: 'name',
 *                      heading: 'Name',
 *                      width: 300,
 *                      isTreeCol: true,
 *                  },
 *                  {
 *                      name: 'size',
 *                      heading: 'Size',
 *                      width: 100,
 *                      renderCell(node, props) {
 *                          let size = props.value as number;
 *                          if (size > 1024 * 1024) {
 *                              return `${(size / (1 << 20)).toFixed(1)} MiB`;
 *                          } else {
 *                              return size > 1024 ? `${(size / 1024).toFixed(1)} KiB` : `${size} bytes`;
 *                          }
 *                      }
 *                  },
 *                  {
 *                      name: 'modified',
 *                      heading: 'Modified',
 *                      width: 220,
 *                      renderCell(node, props) {
 *                          return (props.value as unknown as Date).toLocaleString();
 *                      }
 *                  },
 *              ];
 *      
 *              // Configures "folder" (parent) rows
 *              let folder = new Map<string, DataTableCellConfig<string|FileInfo, string>>([
 *                  ['name', {
 *                      getValue: path => path.substring(path.lastIndexOf('/') + 1),
 *                      getColSpan: _ => 3,
 *                  }],
 *              ]);
 *                  
 *              return { columns, folderConfig: { columns: folder } };
 *          }
 *      }
 * 
 *  In this example, files are `FileInfo` while folders are simply strings. The main `columns`
 *  list contains default settings, and configuration for a specific row type is specified with
 *  an object of type `ItemAndColumns` (`{ columns: Map<string, DataTableCellConfig<...>>, ... }`).
 *  In this example we only need a single `Map<string, DataTableCellConfig>` for folders, but 
 *  often it's more convenient to define one for every row type.
 * 
 *  Note that the folders are derived on-the-fly from the files using `getParentPathsOf`
 *  (e.g. 'Books/Nonfiction' => ['Books', 'Books/Nonfiction']). You cannot simply use
 *  `folderPath.split('/')` because if a folder such as 'Nonfiction' appears as part of multiple 
 *  paths, as it does in this example, `DataTable` will treat it like the "same" item, which can 
 *  cause problems, e.g. if you click one of the 'Nonfiction' folders, the other one will be 
 *  selected too. `getParentPathsOf` ensures that the two 'Nonfiction' folders are different 
 *  strings, and a `getValue` method is also required so that 'Books/Nonfiction' shows up as
 *  'Nonfiction'.
 **/

/////////////////////////////////////////////////////////////////////////////////////////
//#region Column, heading, row and cell props
/////////////////////////////////////////////////////////////////////////////////////////

export type DefaultRowProps =
    React.ComponentProps<'td'> &
    React.ComponentProps<'tr'> & {
        highlightChildrenOfSelectedParents?: boolean;
        noPadding?: boolean|nully;
    };

/** Settings for rendering cells in a specific column, either for a specific type of row (if
 *  this object is in the map returned by the table's `getRowConfig` prop), or for all rows.
 *  This type is a subset of `DataTableColumn`. The most important properties are `getValue`
 *  and `renderCell`.
 * 
 *  @template T is the union type of all rows in the DataTable or DataTableCore.
 *  @template TRow is the type of row that the the current object is designed for.
 *  @template ColName is the type of `name` and of `ColName` in the `this` passed to some functions
 *  @template ItemProps is the type of the `cellProps` property.
 */
export interface DataTableCellConfig<
    T,
    TRow=T,
    ColName=string,
    ItemProps=DefaultRowProps>
{
    /** Contains props to apply to each cell in this column (except to the standard header cell),
     *  or a function to get a set of props that depends on the current row. */
    cellProps?: ItemProps | ((item: TreeItem<T, TRow>) => ItemProps);

    /** Provide this to customize the way that the value of this column is obtained 
     *  from a row. If this is not provided, `node.item[this.name.toString()]` is used. The 
     *  value obtained from this function is passed to the renderer via `TableCellProps`.
     *  
     *  The return type should be `ReactNode` if you don't provide `renderCell` or `RenderCell`,
     *  and `string|number|boolean` if you don't provide sorting properties such as 
     *  `getSortableValue` or `compare`.
     * 
     *  If the table has a `getRowConfig` prop, it is called before `getValue`, both to 
     *  determine what value of `item` will be passed to `getValue`, and also _which `getValue` 
     *  function_ will be called, in case you provide different `getValue` functions for 
     *  different row types.
     * 
     *  As a case study, let's consider `Date`. Here are the main ways you might handle 
     *  rendering and sorting for them:
     * 
     *  1. Convert the `Date` to a string in `getValue`, then provide a separate 
     *     `getSortableValue` function that just returns the `Date` so that the column can be 
     *     sorted correctly. In this case, you don't need to provide `renderCell`.
     *  2. Return the `Date` from `getValue`, then check in `renderCell` whether `props.value`
     *     is actually a `Date` and, if so, format it as a string or JSX there.
     *  3. Don't provide a `getValue` function at all, only a `renderCell`. In this case, 
     *     `name` must refer to the property that contains the `Date`, and `renderCell` must
     *     convert the `Date` to a string or JSX.
     **/
    getValue?(this: DataTableColumn<T, TRow, ColName, ItemProps>, item: TRow, node: TreeItem<T>): any;

    /** This function is called to render a column value to a ReactNode, not including the
     *  outer `<td>` element. If not provided, `defaultRenderCell` is used.
     * 
     *  You must provide `renderCell` or `RenderCell` if the cell's value (determined by `name` 
     *  or `getValue`) is not always a `ReactNode` (string, number, boolean or JSX).
     *  
     *  You can think of rendering customizations as a three-level hierarchy:
     * 
     *  1. `getValue` prop: in charge of selecting low-level cell content, such as a
     *     string, number, boolean or `<span>`. `DefaultDataTableRow` calls this function
     *     and stores the result in `TableCellProps.value`.
     *  2. `renderCell` prop: in charge of selecting the "main" cell content, such as a 
     *     `<div>` element to control padding.
     *  3. `RenderCell` prop: the top level, in charge of rendering the entire cell 
     *     including `<td>` and the tree indent (if any).
     *  
     *  In the simplest cases (e.g. string or boolean columns) you may not need to
     *  customize any of these, and in simple cases you only need to provide `getValue`.
     *  On the other end of the scale, you can provide `RenderCell` for maximum control.
     *  It is recommended that each level use the output of the previous level, i.e. 
     *  `RenderCell` should get the "main" cell content by calling the function
     *  `column.renderCell ?? defaultRenderCell`, while `renderCell` should include 
     *  `props.value` in its output.
     * 
     *  Note: by default, your reactivity system such as MobX will register data read 
     *  from `getValue` and `getSortableValue`, but not from `renderCell`, because 
     *  `DefaultDataTableRow` calls `getValue` and is wrapped with the reactivity adapter's 
     *  `observer` while `DefaultDataTableCell` calls `renderCell` and is not.
     ***/
    renderCell?(node: TreeItem<T, TRow>, props: DataTableCellProps<T, TRow, ColName, ItemProps>): React.ReactNode;

    /** This component is used to render a data cell. Usually it should be left undefined 
     *  so that the `DefaultDataTableCell` component will be used. If you just want to add 
     *  attributes to the `<td>` element, you can set `cellProps` instead.
     * 
     *  If you provide this prop, you are responsible for rendering the outer `<td>` element, 
     *  and for using other relevant attributes of the column and the cell to produce output, 
     *  such as:
     *  - Including `cellProps` and `colSpan` in your output, if applicable
     *  - Including the value of the cell (`props.value`) into the output
     *  - Rendering the tree indent if `isTreeCol` may be true, e.g. by calling 
     *    `props.renderTreeIndent?.()` and including its output at the left edge of the cell.
     **/
    RenderCell?: React.ComponentType<DataTableCellProps<T, TRow, ColName, ItemProps>>;

    /** This function allows you to cause this column to span multiple columns sometimes.
     *  If this function returns a value greater than one, the default row rendering code
     *  will skip rendering the spanned columns after this column (e.g. if it returns 3,
     *  the row renderer skips rendering two columns afterward) and the default cell 
     *  renderer will set the `colSpan` prop on the `td`. If this function returns a value
     *  less than one, it's treated the same as one. */
    getColSpan?(node: TreeItem<T, TRow>, props: DataTableCellProps<T, TRow, ColName, ItemProps>): number|undefined;
}

/** Properties of a single column of a `<DataTable>`. The most important properties are
 *  `name`, `heading`, `getValue`, `width` and `renderCell`.
 * 
 *  @template T is the union type of all row types in the DataTable or DataTableCore.
 *  @template TRow is normally just `T`, but when the table has a `getRowConfig` prop, the
 *            configuration returned by that prop is combined with the information in the
 *            original `DataTableColumn<T,T>` objects to produce a set of objects of type
 *            `DataTableColumn<T,TRow>`.
 *  @template ColName is the type of the `name` property.
 *  @template ItemProps is the type of the `headingProps` and `cellProps` properties.
*/
export interface DataTableColumn<T, TRow=T, ColName=string, ItemProps=DefaultRowProps> 
    extends DataTableCellConfig<T, TRow, ColName, ItemProps>
{
    /** The `name` property is used in the following ways.
     *  - If no `heading` or `RenderHeading` is provided, it is shown as the column heading
     *  - If no `getValue` is provided, `name.toString()` is treated as a property name
     *    and used to get the value for this column on each data row.
     *  - `name.toString()` is also used as the React `key` on the column heading
     * 
     *  IMPORTANT: `name` (if given) must be unique among columns in a table, because it is 
     *  used as a React key. If it isn't unique, columns with that name may glitch out by, for 
     *  example, being duplicated by React.
     **/
    name: ColName;
    /** The label to show on the table heater. If this is missing, `name` is displayed. */
    heading?: ReactNode;
    /** True if this column is the "tree column" which is indented and has buttons to expand 
     *  and collapse items that have children. If and only if this property is truthy, a prop
     *  called `renderTreeIndent` is provided to the cell renderer. */
    isTreeCol?: boolean;
    /** Default or current column width. Columns require a numeric `width` to allow users to
     *  resize (see also: `noResize`), but this prop is optional since the browser can choose a
     *  width based on the headings row of the table. Providing a `Holder` allows you to get
     *  the current width (in case the user resized it) or set the width dynamically. */
    width?: number | Holder<number>;

    /** When a user sorts a column by clicking it, normally the column is sorted by "value" of 
     *  the column (based on `getValue` or `name`). If you need sorting to be based on something 
     *  else, this property is the most convenient way to do it. See also: `getComparer`.
     * 
     *  Note: this prop doesn't have a row-type-specific version, so if you provide it, 
     *  `getRowConfig` is not called as part of the sorting process.
     **/
    getSortableValue?(this: DataTableColumn<T, T, ColName, ItemProps>, node: TreeItem<T>): any;

    /** A function to compare two values that were selected based on two rows of the table. The
     *  `a` and `b` values passed to the comparer are the values returned by `getSortableValue`,
     *  or by `getValue` if `getSortableValue` is not provided, or by using `name` to look up
     *  the value of the column. If no `compare` function is provided, `DataTableCore` will 
     *  compare values using `>` and `<` operators instead.
     * 
     *  For text columns, you should typically use `compare: compareByLocale`.
     **/
    compare?: (a: any, b: any) => number;

    /** This rarely-used prop provides full control over comparisons between items when sorting
     *  this column. If you provide this, then `getValue`, `getSortableValue` and `getComparer` 
     *  are not called during the sorting process for this column. */
    getNodeComparer?(this: DataTableColumn<T, T, ColName, ItemProps>, descending: boolean): 
        (a: TreeItem<T, T>, b: TreeItem<T, T>) => number;

    /** Contains a `style` and/or `className` to apply to the heading cell.
     *  See also `DataTableCoreProps.headingRowProps`.
     * 
     *  Note: if you provide your own `RenderHeading` then this prop is only used if 
     *  your custom renderer uses it. */
    headingProps?: ItemProps;

    /** This function is called to render a column header to a ReactNode. Your custom 
     *  component must include the outer `<th>` element, and is recommended to use
     *  `headingProps`. **/
    RenderHeading?: React.ComponentType<DataTableHeadingProps<T,ColName,ItemProps>>;

    /** If true, users cannot sort the column by clicking on the column heading and the 
     * sort-direction icon (if any) is hidden. Sorting based on `sortComparer` and 
     * `columnsToSortBy` still works. */
    noSort?: boolean;
    /** If true, the resize cursor is not shown and the user cannot resize the column.
     *  Note: columns also cannot be resized if they don't have a `width` value. */
    noResize?: boolean;
    /** Maximum width when user is resizing (default: unlimited) */
    maxWidth?: number;
    /** A function to modify a proposed column width when user is resizing. If this is
     *  not provided, a default minimum column width of 30 (or `width`, if less than 30) is
     *  enforced. This function is called before enforcing `maxWidth`. */
    clampWidth?(proposedWidth: number, column: DataTableColumn<T, T, ColName, ItemProps>): number;
}

/** Props passed to the renderer for the heading row of a `<DataTable>`. 
 *  Note: if you need access to other props that were passed to `DataTable`,
 *  use `const tableProps = useContext(DataTableContext);`. */
export interface DataTableHeadingRowProps<ColName=string, ItemProps=DefaultRowProps> {
    headingRowProps?: ItemProps;
    /** A function to get which sort icon (ascending or descending) to show */
    getColumnSortIndicator(colName: ColName): SortDirection|undefined;
    /** A function to gets the current width of column width, if set. */
    getColumnWidth(colName: ColName): number|undefined;
    /** A function to save a column width. Called as the resize handle is dragged by the user. */
    setColumnWidth(colName: ColName, width: number): void;
    /** A function to change the table's sort order. */
    onHeadingClick(colName: ColName): void;
}

/** Props passed to the renderer for an entire row of data in a DataTable. */
export interface DataTableRowProps<T, K=T, ItemProps=DefaultRowProps>
    extends Omit<TreeItemProps<T, K, ItemProps>, 'renderItem'> {}

/** Props passed when rendering a single heading in a DataTable. */
export interface DataTableHeadingProps<T, ColName=string, ItemProps=DefaultRowProps>
    extends DataTableHeadingRowProps<ColName, ItemProps>
{
    /** Information about the column being rendered */
    column: DataTableColumn<T, T, ColName, ItemProps>;
}

/** Props passed when rendering one cell of a DataTable. */
export interface DataTableCellProps<T, TRow=T, ColName=string, ItemProps=DefaultRowProps> 
    extends Optionalize<Omit<DataTableRowProps<T, unknown, ItemProps>, 'item'>, 'renderTreeIndent'>
{
    /** Settings of the column being rendered. If the table has a `getRowConfig` prop, the
     *  settings it returns are included in this object. */
    column: DataTableColumn<T, TRow, ColName, ItemProps>;
    /** The current row (overridden by `getRowConfig(...).item`, if applicable). */
    item: TreeItem<T, TRow>;
    /** Value of the cell (obtained from `this.column.getValue(this.item)` or
     *  `this.item[this.column.name]`.) */
    value: React.ReactNode;
    /** Whether the current row is selected. */
    isSelected: boolean|null;
    /** Number of columns spanned by cell, if provided by `DataTableColumn.getColSpan()`. */
    colSpan?: number;
}

/** Sort order of the column, used in `DataTableCoreProps.columnsToSortBy` */
export enum SortDirection {
    Ascending = 1,
    Descending = -1
}

/** Tells `DataTableCoreProps.getRowConfig` what section of the row is being rendered. */
export enum RowType {
    Header = -1, Normal = 0, Footer = 1,
}

//#endregion
/////////////////////////////////////////////////////////////////////////////////////////
//#region DataTableCore and its props
/////////////////////////////////////////////////////////////////////////////////////////

/** Main properties of a `DataTable` or `DataTableCore`. The only required properties are 
 *  `list` (or `tree`) and `columns`, but if you are showing a tree, it is recommended to
 *  also provide `getKey` to identify rows to React. */
export type DataTableCoreProps<T, K=T, ColName=string, ItemProps=DefaultRowProps> =
    Omit<TreeListAuxProps<T, K, ItemProps>, 'RenderItem'|'renderItem'> &
    TreeListMainProps<T> &
{
    /** Describes each of the columns in this data table. */
    columns: DataTableColumn<T, T, ColName, ItemProps>[];
    /** Component type used to render the heading cells (including `<th>` element).
     *  If not provided, headers are rendered with `DefaultDataTableHeading`.
     *  This property can be overridden for specific columns in `DataTableColumn`. */
    RenderHeading?: React.ComponentType<DataTableHeadingProps<T, ColName, ItemProps>>;
    /** Component type used to render the data cells (including `<td>` element).
     *  It is recommended to leave this undefined in order to use `DefaultDataTableCell`.
     *  This property can be overridden for specific columns in `DataTableColumn`.
     *  If you're using any tree columns, be sure to render the tree indent
     *  using `props.renderTreeIndent?.()` and include its output.
     **/
    RenderCell?: React.ComponentType<DataTableCellProps<T, T, ColName, ItemProps>>;
    /** Component type used to render the header row. The result must include the outer
     *  `tr` or `div` but the `<thead>` is added by `DataTableCore` unless `noTHeadBody`.
     *  If not provided, the headings are rendered with `DefaultDataTableHeadingRow`. */
    RenderHeadingRow?: React.ComponentType<DataTableHeadingRowProps<ColName, ItemProps>>;
    /** Component type used to render an entire row. The result must include the outer
     *  `tr` or `div`. If not provided, rows are rendered with `DefaultDataTableRow`. */
    RenderDataRow?: React.ComponentType<DataTableRowProps<T, K, ItemProps>>;
    /** Optional props to send to the renderer for the heading row (if there is one).
     *  BTW: the inherited `itemProps` prop specifies props to use for each data row. */
    headingRowProps?: ItemProps;
    /** Optional props to add to `<thead>` element. Ignored if `noStructureWrap` is true. */
    theadProps?: React.HTMLProps<HTMLTableSectionElement>;
    /** Optional props to add to `<thead>` element. Ignored if `noStructureWrap` is true. */
    tbodyProps?: React.HTMLProps<HTMLTableSectionElement>;
    /** Optional props to add to `<tfoot>` element. Ignored if `noStructureWrap` is true. */
    tfootProps?: React.HTMLProps<HTMLTableSectionElement>;
    /** If this is true, then no header row is included in the output. This allows you
     *  either to make a table without a header, or to provide a header manually, e.g.
     * 
     *      <table>
     *        <tr>
     *          <th colSpan={2}>Custom</th>
     *          <th colSpan={2}>Headings</th>
     *        </tr>
     *        <DataTableCore noHeader noTHeadBody list={L} columns={C}/>
     *      </table>
     * 
     *  NOTE: Column widths are controller by the header row, and don't work when using
     *        `noHeader` mode.
     */
    noHeader?: boolean;
    /** If this is true, the rows are not wrapped in `<thead>`, `<tbody>`, or `<tfoot>` elements. */
    noStructureWrap?: boolean;

    /** Optional list of columns to sort by, where the first item of the list is the primary
     *  sort key. This is treated as mutable by `DataTableCore`, so by providing an observable
     *  array here, you can find out (as well as change) what sort order the user has chosen.
     *  So that changes (including the user clicking headings) cause a re-render of the table,
     *  this should be an array the reactivity adapter can track: a `WatchableArray` (from
     *  this package) with the default adapter, or a MobX `observable.array` with the MobX
     *  adapter.
     *
     *  Example in function-style component:
     *
     *      const [columnsToSortBy] = useState(() => WatchableArray.from(
     *        [['myColumn', SortDirection.Descending]]) as WatchableArray<[string, SortDirection]>);
     *
     *      return <DataTable list={...} columns={...} columnsToSortBy={columnsToSortBy}/>
     **/
    columnsToSortBy?: WatchableArrayLike<[ColName, SortDirection]>;

    /** If provided, this is called on each row to find out how that row should be rendered. 
     *  @param item Row being rendered.
     *  @param rowType Section of the table that is being rendered
     *  @returns The item to render (normally `item.item`) and the configuration of each column
     *    whose behavior you want to customize, or null/undefined to use the default 
     *    configuration specified by `columns`. *The return type is incorrect.*  The return type
     *    should actually be `ItemAndColumns<T,TRow,ColName,ItemProps> | nully` for some specific
     *    type `TRow`, but we could not find any way to express this in TypeScript.
     **/
    getRowConfig?(item: TreeItem<T>, rowType: RowType): ItemAndColumns<T,any,ColName,ItemProps> | nully;

    /** Optional additional header rows that will be rendered underneath the normal header row. */
    headerRows?: T[];
    /** Optional footer rows that will be rendered underneath all other rows. */
    footerRows?: T[];
    /** These settings enable virtualization, which speeds up table rendering by not rendering
     *  off-screen items. */
    virtualize?: VirtualizationSettings<T>;
};

/** Return type of `DataTableCoreProps.getRowConfig` */
export interface ItemAndColumns<T, TRow=T, ColName=string, ItemProps=DefaultRowProps> {
    readonly columns: IMapSource<ColName, DataTableCellConfig<T, TRow, ColName, ItemProps>>;
    /** If provided, `DefaultDataTableRow` renders this item instead of the original row 
     *  value. If the original item has type `TRow`, you can omit this prop to render
     *  the original item. If the original item is not a `TRow`, this prop is required
     *  to avoid runtime type errors. */
    item?: TRow;
}

/** A table of data with columns and rows rendered based on user-specified objects. This 
 *  is the core functionality of a `<DataTable>`, without the actual `<table>` element. 
 *  It can be used the same way as `<DataTable>` except that you wrap it in a `<table>`.
 *  See `<DataTable>` for a usage example. By not including `<table>`, this component 
 *  gives you additional ways to format the table, e.g. you can use `<caption>`, `<tfoot>`
 *  or an extra header row. Also, it is possible to construct a non-table grid (e.g. CSS
 *  grid) using this component and custom renderers. */
export const DataTableCore = reactive(function DataTableCore<T, K=T, ColName extends { toString(): string } = string, ItemProps extends Styles=DefaultRowProps>(
    p: DataTableCoreProps<T, K, ColName, ItemProps>
) {
    const RenderDataRow = (p.RenderDataRow ?? DefaultDataTableRow) as React.ComponentType<TreeItemProps<T, K, ItemProps>>;
    const RenderHeadingRow = (p.RenderHeadingRow ?? DefaultDataTableHeadingRow);
    const forceUpdate = useForceUpdate();
    type ColState = { width?: number | Holder<number>, column: DataTableColumn<T, T, ColName, ItemProps> };
    const [ columnState ] = useState(() => new Map<ColName, ColState>());

    const colsToSortBy = useWatched(coalesce(p.columnsToSortBy,
        useState(() => getReactivityAdapter().observableArray<[ColName, SortDirection]>())[0]));

    // We want to wrap the table in the same context object if props used in child components
    // haven't changed, so that all rows don't have to re-render. But if those props have changed, 
    // create a new context object to cause a re-render.
    const tableContextInit = { rowConfigCache: new Map(), tableProps: p };
    const tableContextRef = useRef<DataTableContext<T, K, ColName, ItemProps>>(tableContextInit);
    tableContextRef.current.rowConfigCache.clear();
    const prevProps = tableContextRef.current.tableProps;
    if (prevProps.columns !== p.columns
        || prevProps.getRowConfig !== p.getRowConfig
        || prevProps.RenderHeading !== p.RenderHeading
        || prevProps.RenderCell !== p.RenderCell
        || prevProps.indentPerLevel !== p.indentPerLevel
    ) {
        tableContextRef.current = tableContextInit;
    }
    tableContextRef.current.tableProps = p;

    const sort = useComputed(
        () => getSorter(colsToSortBy, tableContextRef.current),
        [colsToSortBy, p.sortComparer, p.columns]).get();
    
    // Update column state based on the column information provided
    for (let column of p.columns) {
        let state = columnState.get(column.name);
        if (state == null) {
            columnState.set(column.name, { column, width: column.width });
        } else {
            state.column = column;
            if (typeof column.width === 'object') {
                state.width = column.width;
            }
        }
    }

    let headings = p.noHeader ? undefined :
        <RenderHeadingRow
            headingRowProps={p.headingRowProps} 
            getColumnWidth={name => {
                const state = columnState.get(name);
                if (state) {
                    return typeof state.width === 'object' ? state.width.get() : state.width;
                }
            }}
            setColumnWidth={(name, width) => {
                let state = columnState.get(name);
                if (state) {
                    if (typeof state.width === 'object') {
                        state.width.set(width);
                    } else {
                        state.width = width;
                    }
                }
            }}
            getColumnSortIndicator={(name) => {
                if (colsToSortBy.length && colsToSortBy[0][0] === name)
                    return colsToSortBy[0][1];
            }}
            onHeadingClick={(name) => {
                getReactivityAdapter().runInAction(() => {
                    let columnIndex = findSortTupleIndexByName(name);
                    if (columnIndex === 0) {
                        let column = colsToSortBy[columnIndex];

                        if (column[1] === SortDirection.Ascending)
                            column[1] = SortDirection.Descending;
                        else if (!p.sortComparer && !p.sort)
                            column[1] = SortDirection.Ascending;
                        else
                            colsToSortBy.clear(); // restore default sort order
                    } else {
                        if (columnIndex > 0) {
                            colsToSortBy.splice(columnIndex, 1);
                        }
                        colsToSortBy.unshift([name, SortDirection.Ascending]);
                        colsToSortBy.splice(4); // for efficiency, don't sort by too many columns
                    }
                });
                // With the default (non-MobX) adapter, flipping the sort direction mutates a
                // tuple element in place, which even a WatchableArray can't detect. (With the
                // MobX adapter this render is scheduled anyway, and React merges the two.)
                forceUpdate();
            }}/>;

    if (p.headerRows != null) {
        headings = <>
            {headings}
            <DataTableSection<T, K, ColName, ItemProps>
                {...p} rowType={RowType.Header} list={p.headerRows} tree={undefined}
                RenderItem={RenderDataRow} />
        </>;
            
    }
    
    let rows =
        <TreeListCore<T, K, ItemProps> 
            {...p}
            sort={sort}
            RenderItem={RenderDataRow}
            virtualGapRenderer={p.virtualGapRenderer ?? renderVirtualGap}
        />;

    let footer;
    if (p.footerRows != null) {
        footer = <DataTableSection<T, K, ColName, ItemProps> 
            {...p} rowType={RowType.Footer} list={p.footerRows} tree={undefined}
            RenderItem={RenderDataRow} />;
    }
        
    return (
        <DataTableContext.Provider value={tableContextRef.current}>
            {p.noStructureWrap 
                ? headings
                : <thead {...p.theadProps}>{headings}</thead>}
            {p.noStructureWrap 
                ? rows
                : <tbody {...p.tbodyProps}>{rows}</tbody>}
            {p.noStructureWrap || p.footerRows == null
                ? footer
                : <tfoot {...p.tfootProps}>{footer}</tfoot>}
        </DataTableContext.Provider>
    );

    function findSortTupleIndexByName(colName: ColName) {
        return colsToSortBy.findIndex((([name]) => name === colName));
    }
});

function renderVirtualGap(height: number, ref?: Ref<Element>) {
    return <tr ref={ref as Ref<HTMLTableRowElement>} style={{ height }}/>;
}

function DataTableSection<T, K, ColName=string, ItemProps extends Styles=Styles>(p: { 
    RenderItem: React.ComponentType<TreeItemProps<T, K, ItemProps>>,
    rowType: RowType, 
} & DataTableCoreProps<T, K, ColName, ItemProps>
) {
    return (
        <DataTableSectionContext.Provider value={p.rowType}>
            <TreeListCore<T, K, ItemProps>
                {...p}
                sortComparer={undefined}
                filter={undefined}
                virtualize={undefined}
                virtualGapRenderer={undefined} />
        </DataTableSectionContext.Provider>
    );
}

export interface DataTableContext<T,K=T,ColName=string,ItemProps=DefaultRowProps> {
    rowConfigCache: Map<DataTableCellConfig<T,any,ColName,ItemProps>, DataTableColumn<T,any,ColName,ItemProps>>,
    tableProps: DataTableCoreProps<T,K,ColName,ItemProps>;
}

/** This context can be used in a custom component used inside DataTable (e.g. 
 *  a custom `RenderCell` component) to get the props that were passed to the
 *  data table. */
export const DataTableContext = createContext<DataTableContext<any,any,any,any>>({
    rowConfigCache: new Map(),
    tableProps: { list: [], columns: [] },
});

export const DataTableSectionContext = createContext<RowType>(RowType.Normal);

//#endregion
/////////////////////////////////////////////////////////////////////////////////////////
//#region DataTable and its props
/////////////////////////////////////////////////////////////////////////////////////////

/** Properties of a `DataTable`. The only required properties are `columns` and `list` (or 
 *  `tree`), which are defined in the base interfaces `DataTableCoreProps` and `TreeListMainProps`.
 *  If you are using a tree view, it is recommended to also provide `getKey` (from the base 
 *  interface `ListCoreProps`) to identify rows to React. */
export type DataTableProps<T, K=T, ColName=string, ItemProps=DefaultRowProps> =
    DataTableCoreProps<T,K,ColName,ItemProps> & Styles &
{
    /** Styles on the `<table>` element (the `style` and `className` on `DataTableProps`
     *  itelf are applied to an outer scrollable `<div>` that contains the `<table>`.) */
    tableProps?: Styles & React.ComponentProps<'table'>;
    /** Attributes to add to the outer `<div>` element that contains the `<table>` */
    outerProps?: React.DetailedHTMLProps<React.HTMLAttributes<HTMLDivElement>, HTMLDivElement>;
    /** Theme for this table; overrides the ambient `TableConfig` theme. */
    theme?: TableTheme | string | nully;
};

/** A table of data with columns and rows rendered based on user-specified objects.
 *  Also supports tree grids via the `getChildren` or `getParents` prop.
 * 
 *  By default, DataTable is rendered as a `<table>` element (with style `width: 100%`)
 *  wrapped in a `<div>` whose class includes `overflow: auto` so that a scroll bar 
 *  appears automatically when appropriate. Other than that, the table size is not
 *  constrained and will automatically choose its own size. One simple way to limit 
 *  min/max table size is to add `style={{ minHeight: N, maxHeight: M }}`. If the table 
 *  is within a container that has its own min/max height, it might be better to set 
 *  `display: flex; flex-direction: column` on that container and also set
 *  `style={{ flex: 1 }}` on the DataTable. This way, the table fills available space
 *  while also allowing space for other widgets.
 * 
 *  The table class includes `table-layout: fixed` and each `<th>` has an inline width
 *  controlled by the `DataTableColumn.width` value if you provided one. This is a  
 *  minimum width; if the table is wider than the total widths of all columns, your
 *  browser will distribute excess available space among the columns automatically. If
 *  the table is less wide than the total widths of all columns, a horizontal scroll bar
 *  will appear. Drag handles appear by default so the user can change column widths (but
 *  the user's custom widths are forgotten when the component is unmounted.)
 * 
 *  Here's an example that shows a bunch of columns based on some simple `{ n: number }`
 *  objects, and shows certain items in tree form. In this example, `getParents` 
 *  regenerates a parent object every time it is called, and the result is that the user
 *  can't expand parent rows unless a `getSelKey` prop is provided. This is because when 
 *  the user expands a parent, the table is re-rendered and the originally-expanded 
 *  parent object is no longer in the table! `getSelKey` fixes the problem causing the sets
 *  of selected and expanded items to be sets of numbers rather than objects. However,
 *  TypeScript can't infer that the type returned by `getSelKey` is correct, so type
 *  parameters are needed on `DataTable<{n: number}, number>`.
 * 
 *      <DataTable<{n: number}, number>
 *          list={[ { n:1 }, { n:3 }, { n:5 }, { n:36 }, { n:100 } ]}
 *          selMode="multi"
 *          columns={[
 *              { 
 *                  name: 'n',
 *                  heading: 'Number',
 *                  isTreeCol: true,
 *              },
 *              {
 *                  name: 'Square', // Shown as the heading because `heading` is missing
 *                  getValue(item: {n: number}) { return item.n * item.n; }
 *              },
 *              {
 *                  name: 'Square root',
 *                  getValue(item: {n: number}) { return Math.sqrt(item.n); }
 *              },
 *              {
 *                  name: 'Odd?',
 *                  getValue(item: {n: number}) { return (item.n & 1) !== 0; }
 *              },
 *          ]}
 *          getParents={item => {
 *              let root = Math.sqrt(item.n);
 *              return root === Math.round(root) ? [ { n: root } ] : undefined;
 *          }}
 *          getSelKey={item => item.n}
 *      />
 */
export function DataTable<T, K=T, ColName extends { toString(): string } = string, ItemProps extends Styles=DefaultRowProps>(
    p: DataTableProps<T, K, ColName, ItemProps>
) {
    const styles = useDataTableStyles();
    const theme = useThemeProps(p.theme);

    const containerRef = useRef(null);
    let { virtualize } = p;
    if (virtualize && virtualize.containerRef == null)
        virtualize.containerRef = containerRef;

    return (
        <div ref={containerRef} tabIndex={0} {...p.outerProps}
            {...classAndStyle(p, cx(styles.outerDiv, theme.className), theme.style)}>
            <table {...p.tableProps} {...classAndStyle(p.tableProps, styles.table)}>
                <DataTableCore {...p}/>
            </table>
        </div>);
}

//#endregion
/////////////////////////////////////////////////////////////////////////////////////////
//#region Rendering of header row
/////////////////////////////////////////////////////////////////////////////////////////

export function DefaultDataTableHeadingRow(p: DataTableHeadingRowProps<any, any>) {
    const { tableProps } = useContext(DataTableContext);
    const RenderHeading = tableProps.RenderHeading ?? DefaultDataTableHeading;
    const styles = useDataTableStyles();
    
    let className = styles[(p.headingRowProps as DefaultRowProps)?.noPadding ? 'row' : 'rowPadded'];
    return (
        <tr {...p.headingRowProps} {...classAndStyle(p.headingRowProps, className)}>
            {tableProps.columns.map((col, i) => {
                let RenderHeading2 = col.RenderHeading ?? RenderHeading;
                return <RenderHeading2 key={col.name?.toString()} {...p} column={col}/>;
            })}
        </tr>
    );
}

export let defaultClampWidth = {
    current(w: number, c: DataTableColumn<any, any, any, any>) {
        let baseWidth = typeof c.width === 'number' ? c.width : c.width?.get();
        return Math.max(Math.min(30, baseWidth ?? 30), w);
    }
};

export function DefaultDataTableHeading(p: DataTableHeadingProps<any,any,any>) {
    const styles = useDataTableStyles();
    const { icons } = useTableConfig();
    const refresh = useForceUpdate();
    const width = p.getColumnWidth(p.column.name);
    const extraProps = p.column.headingProps;
    const content = p.column.heading !== undefined ? p.column.heading : p.column.name;
    // If the user drags the column resizer, a click event still occurs. This is used
    // to prevent that event from doing anything.
    const isDragging = useRef(false);

    let widthH, style, draggableStyle;
    if (width != null) {
        style = { width };
        if (!p.column.noResize) {
            widthH = {
                get() { return width; },
                set(w: number) {
                    w = (p.column.clampWidth ?? defaultClampWidth.current)(w, p.column);
                    if (p.column.maxWidth != null && w > p.column.maxWidth) {
                        w = p.column.maxWidth;
                    }
                    if (w >= 0 && !Number.isNaN(w)) {
                        p.setColumnWidth(p.column.name, w);
                        refresh();
                    }
                }
            };
        }
    }

    let sortIcon;
    if (!p.column.noSort) {
        const sortIndicator = p.getColumnSortIndicator(p.column.name);
        style = { ...style, paddingRight: 16, cursor: 'pointer' } as CSSProperties;
        draggableStyle = { right: -10 };

        if (sortIndicator != null) {
            sortIcon = (
                <span className={styles.sortIcon}>
                    {sortIndicator === SortDirection.Ascending ? icons.sortAscending : icons.sortDescending}
                </span>);
        }
    }

    return (
        <th {...extraProps} {...classAndStyle(extraProps, undefined, style)} 
            onClick={p.column.noSort ? undefined : onClick}>
            {widthH
                ? <ResizableColumn 
                    width={widthH}
                    forDraggable={{ style: draggableStyle || { right: -4 }}}
                    onStartDrag={() => isDragging.current = true}
                    onStopDrag={() => setTimeout(() => isDragging.current = false)}>
                    {content}
                </ResizableColumn>
                : content}
            {sortIcon}
        </th>);

    function onClick(e: MouseEvent) {
        if (!isDragging.current) {
            p.onHeadingClick(p.column.name);
        }
    }
}

export function ResizableColumn(p: {
    children: React.ReactNode,
    width: Holder<number>,
    forDraggable?: Styles,
    onStartDrag: () => void,
    onStopDrag: () => void
}) {
    const styles = useDataTableStyles();
    return (
        <div style={{ width: '100%', position: 'relative', minHeight: 8 }}>
            <Draggable
                // The resize cursor comes from the stylesheet (--dtbl-resize-cursor)
                {...classAndStyle(p.forDraggable, styles.draggableColumn)}
                tabIndex={0}
                xValue={p.width}
                onStartDrag={p.onStartDrag}
                onStopDrag={p.onStopDrag}
            />
            {p.children}
        </div>
    );
}

//#endregion
/////////////////////////////////////////////////////////////////////////////////////////
//#region Rendering of data rows
/////////////////////////////////////////////////////////////////////////////////////////

export const DefaultDataTableRow = reactive(function DefaultDataTableRow(p: DataTableRowProps<any,any,any>) {
    const styles = useDataTableStyles();
    const shared = useListCoreStyles();
    const rowType = useContext(DataTableSectionContext);
    const { tableProps, rowConfigCache } = useContext(DataTableContext);
    
    const RenderCell = tableProps.RenderCell ?? DefaultDataTableCell;
    const columns = tableProps.columns;

    let className = styles[p.itemProps?.noPadding ? 'row' : 'rowPadded'];
    className = cx(shared[getSelectionClass(p)], className);

    let node = p.item;
    let item = node.item;
    let rowConfig, cellConfigs;
    
    if (tableProps.getRowConfig != null) {
        rowConfig = tableProps.getRowConfig(node, rowType);
        if (rowConfig != null) {
            if (rowConfig.item !== undefined) {
                item = rowConfig.item;
                node = { ...node, item };
            }
            cellConfigs = rowConfig.columns;
        }
    }

    let cells = [];
    for (let i = 0; i < columns.length; i++) {
        let column = columns[i];
        let specialized = tryGetColumnConfig(column, cellConfigs, rowConfigCache);
        let value = getValue(node, columns[i], rowConfig, rowConfigCache, specialized);

        let col = specialized ?? column;
        let colSpan = col.getColSpan?.(node, col.cellProps);
        if (colSpan && colSpan > 1 && Number.isFinite(colSpan)) {
            i += (colSpan - 1) | 0;
        }

        let RenderCell2 = col.RenderCell ?? RenderCell;
        cells.push(
            <RenderCell2 key={col.name?.toString() ?? i}
                reactKey={p.reactKey}
                selKey={p.selKey}
                item={node}
                value={value}
                isSelected={p.isSelected}
                column={col}
                readOnly={p.readOnly}
                expandedParents={p.expandedParents}
                onClick={p.onClick}
                renderTreeIndent={col.isTreeCol ? p.renderTreeIndent : undefined}
                toggleExpanded={p.toggleExpanded}
                isExpanded={p.isExpanded}
                colSpan={colSpan}
                tempState={p.tempState}
                parentProps={tableProps}
            />);
    }

    const { ref: rowRef, ...rowProps } = (p.itemProps ?? {}) as DefaultRowProps & {
        ref?: Ref<HTMLTableRowElement>;
    };
    const rowClassAndStyle = classAndStyle(p.itemProps, className);
    return (
        <tr ref={rowRef} {...rowProps} {...rowClassAndStyle}>
            {cells}
        </tr>
    );
});

// export function getValue(item: any, originalNode: TreeItem<any>, originalCol: DataTableColumn<any,any,any,any>, trowCol: DataTableColumn<any,any,any,any>) {
//     if (trowCol.getValue !== undefined) {
//         return trowCol.getValue(item, originalNode);
//     } else if (originalCol.getValue !== undefined) {
//         return originalCol.getValue(originalNode.item, originalNode);
//     } else {
//         return (item as any)?.[trowCol.name.toString()];
//     }
// }

export function DefaultDataTableCell(p: DataTableCellProps<any,any,any,any>) {
    const styles = useListCoreStyles();
    let treeIndent = p.renderTreeIndent?.();

    let rendered = (p.column.renderCell ?? defaultRenderCell)(p.item, p);
    if (p.readOnly) {
        rendered =
            <div style={{ position: 'relative' }}>
                {rendered}
                <div className={styles.readOnlyWrapper}/>
            </div>;
    }

    let cellProps = p.column.cellProps;
    cellProps = cellProps instanceof Function ? cellProps(p.item) : cellProps;
    return (
        <td {...cellProps}
            colSpan={p.colSpan}
            onClick={e => {
                p.onClick(p.item, e);
                cellProps?.onClick?.(e);
            }}>
            {!treeIndent ? rendered :
                <div style={{ display: 'flex', alignItems: 'center' }}>
                    {treeIndent}
                    <div style={{ flex: 1 }}>{rendered}</div>
                </div>}
        </td>);
}

export function defaultRenderCell(node: TreeItem<any>, props: DataTableCellProps<any,any,any>): React.ReactNode {
    const value = props.value;
    if (value === true)
        return '✅';
    if (value === false)
        return '❌';
    else
        return value;
}

//#endregion
/////////////////////////////////////////////////////////////////////////////////////////

/** The class names used to render tables (defined in datatable.css). These are stable, but
 *  exposed as an object so that code written against the earlier makeStyles-based API keeps
 *  working. Colors and spacing come from CSS variables; see `TableTheme`. */
export const dataTableClasses: Record<'outerDiv'|'table'|'rowPadded'|'row'|'sortIcon'|'draggableColumn', string> = {
    outerDiv: 'dtbl-outer',
    table: 'dtbl-table',
    rowPadded: 'dtbl-row-padded',
    row: 'dtbl-row',
    sortIcon: 'dtbl-sort-icon',
    draggableColumn: 'dtbl-resize-handle',
};

export function useDataTableStyles() {
    return dataTableClasses;
}


/////////////////////////////////////////////////////////////////////////////////////////
//#region Helper Functions
/////////////////////////////////////////////////////////////////////////////////////////

type SortableNode<T, ColName, ItemProps> = TreeItem<T> & { rowConfig?: nully | ItemAndColumns<T, any, ColName, ItemProps>, [n: number]: any; };

/** Obtains a function to sort a list of items in a `DataTable`. DataTable provides flexible
 *  control over sorting, and the sort process is a bit complicated in order to provide 
 *  flexibility without losing efficiency; review its code for details.
 * 
 *  @param colsToSortBy The columns to sort by, where colsToSortBy[0] is the primary sort column 
 *         and sort direction.
 *  @param tableContext The table's context object (corresponding to a React `DataTableContext`).
 */
function getSorter<T, K=T, ColName extends { toString(): string } = string, ItemProps extends Styles=Styles>(
    colsToSortBy: Array<[ColName, SortDirection]>,
    tableContext: DataTableContext<T, K, ColName, ItemProps>
): undefined | ((list: TreeItemM<T>[]) => void) {
    const { tableProps, rowConfigCache } = tableContext;

    // `colsToSortBy` holds column names, but we need column objects.
    var sortBy = colsToSortBy.map(([colName, direction]) => {
        return { column: tableProps.columns.find((col) => col.name === colName)!, direction };
    }).filter(x => x.column);

    if (sortBy.length <= 0)
        return tableProps.sort;
    
    // For efficiency, rows are not compared directly to each other. Instead, the general
    // sort operation is broken into three steps: preparation, projection, and sort.
    //
    // 1. The preparation step prepares the final comparer function that compares `SortableNode`s.
    //    This can and should be done in advance: the table may be showing a tree with many
    //    sublists that will be sorted separately, and the same comparer can be used for them all.
    // 2. The projection step creates a `SortableNode<T,...>` from each `TreeItem<T>`.
    // 3. The sort step uses the comparer function to sort the `SortableNode`s.
    //
    // This is faster than the simpler approach of doing projection inside the comparer function,
    // especially if `getRowConfig` needs to be called during projection, because projection 
    // needs O(N) steps while sorting needs O(N log N) steps.
    //
    // For example, suppose we are sorting by two string columns, "country" and "city". The 
    // preparation step creates a comparer function that compares objects `a` and `b` by comparing
    // `a[0]` to `b[0]` and then, if those are equal, comparing `a[1]` to `b[1]`. The projection 
    // step maps `list` to a second list of equal length that contains the original nodes as
    // prototypes, plus additional properties [0] and [1], and also `rowConfig` if necessary.
    // Finally, the sort step sorts the second list using the comparer function.
    
    // Preparation: compute the `comparer` and decide whether we'll need to call `getRowConfig`.
    type Comparer = (a: SortableNode<T, ColName, ItemProps>, b: SortableNode<T, ColName, ItemProps>) => number;
    const comparers: Comparer[] = [];
    let getRowConfig: DataTableCoreProps<T, K, ColName, ItemProps>['getRowConfig'] | undefined;
    for (let iCol = 0; iCol < sortBy.length; iCol++) {
        const { column, direction } = sortBy[iCol];
        
        // Prefer to use the `getNodeComparer` function, in the rare case it is provided.
        const nodeComparer = column.getNodeComparer?.(direction === SortDirection.Descending);
        if (nodeComparer) {
            comparers[iCol] = nodeComparer;
        } else {
            if (!column.getSortableValue)
                getRowConfig = tableProps.getRowConfig;

            if (column.compare) {
                let comparer = column.compare;
                if (direction === SortDirection.Ascending) {
                    comparers[iCol] = (a, b) => comparer(a[iCol], b[iCol]);
                } else {
                    comparers[iCol] = (a, b) => comparer(b[iCol], a[iCol]);
                }
            } else {
                if (direction === SortDirection.Ascending) {
                    // `let` actually has very strange behavior, at least within for loops!
                    // Even though it seems like there is only one `iCol` variable, there
                    // is actually a separate `iCol` for each iteration of the `for` loop
                    // (because `let` was used rather than `var`). Therefore, `iCol` has the
                    // "correct" value here.
                    comparers[iCol] = (a, b) => {
                        if (a[iCol] > b[iCol]) return 1;
                        if (a[iCol] < b[iCol]) return -1;
                        return 0;
                    };
                } else {
                    comparers[iCol] = (a, b) => {
                        if (a[iCol] > b[iCol]) return -1;
                        if (a[iCol] < b[iCol]) return 1;
                        return 0;
                    };
                }
            }
        }
    }

    let comparer = combineComparers<SortableNode<T, ColName, ItemProps>>(comparers.shift()!, ...comparers);

    return function sort(list: TreeItemM<T>[]) {
        // Projection: convert `list` to `listEx` by adding properties `rowConfig`, [0], [1], etc.
        const listEx = list.map(node => newObjectWithPrototype(node) as SortableNode<T, ColName, ItemProps>);

        if (getRowConfig) {
            for (let iRow = 0; iRow < list.length; iRow++) {
                listEx[iRow].rowConfig = getRowConfig(list[iRow], RowType.Normal);
            }
        }

        for (let iCol = 0; iCol < sortBy.length; iCol++) {
            const { column } = sortBy[iCol];
            
            // In the simple case, `getSortableValue` is provided. Otherwise, use one of the two
            // `getValue` or `name` props (`rowConfig` may specify an override for these).
            if (column.getSortableValue != null) {
                for (let iRow = 0; iRow < listEx.length; iRow++) {
                    listEx[iRow][iCol] = column.getSortableValue(listEx[iRow]);
                }
            } else {
                for (let iRow = 0; iRow < listEx.length; iRow++) {
                    const node = listEx[iRow];
                    
                    node[iCol] = getValue(node, column, node.rowConfig, rowConfigCache);
                }
            }
        }

        // Sort
        listEx.sort(comparer);
        for (let i = 0; i < list.length; i++) {
            list[i] = Object.getPrototypeOf(listEx[i]);
        }
    };
}

/** Gets the `value` of a cell, which may become the value of `DataTableCellProps<...>.value`,
 *  or may be used for sorting if the column doesn't have a `getSortableValue` function.
 *  
 *  The value is obtained from one of the following sources (highest priority listed first):
 * 
 *  1. The `specialized.getValue(TRow)` function, if a `specialized` configuration object was 
 *     obtained from the user's `getRowConfig(...).columns` collection and it defines `getValue`.
 *  2. `node.item[specialized.name.toString()]`, if `specialized?.name` is not `undefined`.
 *  3. `column.getValue(node.item)`, if `getValue` is not `undefined`.
 *  4. `node.item[column.name.toString()]`, if `column.name` is not `undefined`.
 */
function getValue<T,ColName,ItemProps>(
    node: TreeItem<T>,
    column: DataTableColumn<T, T, any, any>,
    rowConfig: nully | ItemAndColumns<T, any, ColName, ItemProps>,
    rowConfigCache: Map<DataTableCellConfig<T, any, ColName, ItemProps>, DataTableColumn<T, any, ColName, ItemProps>>,
    specialized?: DataTableColumn<T, any, ColName, ItemProps>
) {
    // The *original* `column.getValue` expects type T (the "original" row value), while the 
    // `getValue` buried in `rowConfig` expects type TRow, so distinguish which one applies.
    if (rowConfig != null) {
        specialized ??= tryGetColumnConfig(column, rowConfig.columns, rowConfigCache);
        if (specialized !== undefined) {
            if (specialized.getValue !== undefined) {
                return specialized.getValue(rowConfig.item !== undefined ? rowConfig.item : node.item, node);
            } else if (specialized.name !== undefined) {
                return (node.item as any)?.[specialized.name!.toString()];
            }
        }
    }

    if (column.getValue !== undefined) {
        return column.getValue(node.item, node);
    } else if (column.name !== undefined) {
        return (node.item as any)?.[column.name.toString()];
    }
}

/** Obtains the "combined" column configuration for a combination of column and row type, which 
 *  is derived from both the column configuration (`columns[i]` prop of `DataTableCore` for some 
 *  index `i`) and the row type configuration (obtained from by calling the `getRowConfig` prop
 *  of `DataTableCore`).
 * 
 *  @param column column info from the `columns[i]` prop of `DataTableCore`.
 *  @param cellConfigs the `Map` returned from the `getRowConfig(...).columns` provided by the user.
 *  @param rowConfigCache the cache in `useContext(DataTableContext).rowConfigCache`, which 
 *    stores a merged column configurations indexed by objects returned by `rowConfigCache`.
 *    Thanks to the cache, a merge operation is not necessary for every cell, provided that 
 *    the `getRowConfig` prop does not return unique objects on every call.
 */
function tryGetColumnConfig(
    column: DataTableColumn<any, any, any, any>,
    cellConfigs: IMapSource<any, DataTableCellConfig<any, any, any, any>> | undefined,
    rowConfigCache: Map<DataTableCellConfig<any, any, any, any>, DataTableColumn<any, any, any, any>>
): DataTableColumn<any, any, any, any> | undefined {
    let cellConfig;

    // If there is a custom configuration for this type of row, set `column` to be the
    // merger of the original column config in `columns[i]` and the specialized config
    // in `cellConfigs.get(col.name)`. In case the same row type appears many times, 
    // we use `rowConfigCache` to avoid repeating the merge operation for every cell.
    if (cellConfigs != null && (cellConfig = cellConfigs.get(column.name)) != null) {
        let cachedCol = rowConfigCache.get(cellConfig);
        if (cachedCol !== undefined) {
            return cachedCol;
            
        } else  {
            column = { ...column, ...cellConfig, getValue: cellConfig.getValue };
            rowConfigCache.set(cellConfig, column);
            return column;
        }
    }
}

/** Returns a function that sorts with two or more comparison functions for the same type T.
 *  For example, if T is `{ x: number, y: string }` and you have two comparers `cmpX` and `cmpY`
 *  that projects and compares the two fields, then `combineComparers(cmpX, cmpY)` returns a 
 *  function that compares by field X, and when those are equal (so `cmpX` returns 0), compares 
 *  by field Y. */
export function combineComparers<T>(comparator: (a: T, b: T) => number, ...comparators: Array<(a: T, b: T) => number>) {
    if (!comparators?.length) 
        return comparator;

    return function combinedComparisons(a: T, b: T): number {
        let result = comparator(a, b);
        if (result === 0)
            for (let comparator of comparators) {
                result = comparator(a, b);
                if (result !== 0)
                    break;
            }

        return result;
    };
}

export function compareByLocale<T>(a: nully | { toString(): string }, b: nully | { toString(): string }): number {
    let strA = a?.toString();
    let strB = b?.toString();
    
    if (strA == null) {
        if (strB == null) return 0;
        return -1;
    } else if (strB == null) {
        return 1;
    }

    return strA.localeCompare(strB);
}

/** Compares any pair of numbers, strings, booleans, Dates, or (to the extent supported by the 
 *  `>` and `<` operators) arrays. String comparisons are case-sensitive. */
export function heterogeneousCompare(a: any, b: any) {
    if (typeof a !== typeof b || a == null || b == null) {
        return getTypeOrder(a) - getTypeOrder(b);
    } else {
        return a > b ? 1 : a < b ? -1 : 0;
    }
}

// An arbitrary order between different custom field types to enable cross-type sorting
function getTypeOrder(x: any) {
    if (x == null) {
        return 0;
    } else if (typeof x === 'number') {
        return 1;
    } else if (typeof x === 'string') {
        return 2;
    } else if (typeof x === 'boolean') {
        return 3;
    } else if (x instanceof Date) {
        return 4;
    } else {
        return 5;
    }
}

//#endregion
/////////////////////////////////////////////////////////////////////////////////////////