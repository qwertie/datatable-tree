// Live demo for the docs hero page (docs/index.html is built from examples/ by `npm run build:demo`)
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import {
    darkTheme, DataTable, DataTableCellConfig, DataTableColumn, getParentPathsOf, lightTheme,
    TableTheme
} from '../src';

/////////////////////////////////////////////////////////////////////////////////////////
// Demo 1: plain sortable table (single row type) with multi-select

type Planet = { name: string, diameter: number, moons: number, discovered: string };
const planets: Planet[] = [
    { name: 'Mercury', diameter: 4879, moons: 0, discovered: 'antiquity' },
    { name: 'Venus', diameter: 12104, moons: 0, discovered: 'antiquity' },
    { name: 'Earth', diameter: 12742, moons: 1, discovered: '—' },
    { name: 'Mars', diameter: 6779, moons: 2, discovered: 'antiquity' },
    { name: 'Jupiter', diameter: 139820, moons: 95, discovered: 'antiquity' },
    { name: 'Saturn', diameter: 116460, moons: 274, discovered: 'antiquity' },
    { name: 'Uranus', diameter: 50724, moons: 28, discovered: '1781' },
    { name: 'Neptune', diameter: 49244, moons: 16, discovered: '1846' },
];
const planetColumns: DataTableColumn<Planet>[] = [
    { name: 'name', heading: 'Planet', width: 120 },
    {
        name: 'diameter', heading: 'Diameter', width: 110,
        renderCell: (node, props) => `${(props.value as number).toLocaleString()} km`,
    },
    { name: 'moons', heading: 'Moons', width: 80 },
    { name: 'discovered', heading: 'Discovered', width: 110 },
];

/////////////////////////////////////////////////////////////////////////////////////////
// Demo 2: multi-row-type tree grid (files + folders), from the DataTable.tsx doc comment

class FileInfo {
    constructor(public name: string, public folderPath: string, public size: number, public modified: Date) {}
}
const files = [
    new FileInfo('README.md', '', 1345, new Date(2024, 0, 2)),
    new FileInfo('index.html', 'Documents', 1345, new Date(2024, 0, 2)),
    new FileInfo('Life 3.0.pdf', 'Documents/Books/Nonfiction', 5235091, new Date(2022, 2, 3)),
    new FileInfo('Rules for Radicals.pdf', 'Documents/Books/Nonfiction', 583020, new Date(2022, 0, 1)),
    new FileInfo('IMG_20240106_101958_861.jpg', 'Documents/Photos', 5830220, new Date(2024, 0, 6)),
    new FileInfo('IMG_20240107_141614_680.jpg', 'Documents/Photos', 5731990, new Date(2024, 0, 7)),
    new FileInfo('test.pdf', 'Books/Nonfiction', 5235091, new Date(2022, 2, 3)),
];

function FileTree(p: { theme: TableTheme }) {
    const { columns, folderConfig } = useMemo(getColumnsAndRowConfigs, []);

    return (
        <DataTable<FileInfo|string>
            theme={p.theme}
            style={{ maxHeight: 300 }}
            columns={columns}
            list={files}
            getParents={item => getParentPathsOf((item as FileInfo).folderPath, '/', true)}
            getRowConfig={item => {
                if (typeof item.item === 'string') {
                    return folderConfig;
                }
            }}/>);

    function getColumnsAndRowConfigs() {
        let columns: DataTableColumn<string|FileInfo>[] = [
            { name: 'name', heading: 'Name', width: 300, isTreeCol: true },
            {
                name: 'size', heading: 'Size', width: 100,
                renderCell(node, props) {
                    let size = props.value as number;
                    if (size > 1024 * 1024) {
                        return `${(size / (1 << 20)).toFixed(1)} MiB`;
                    } else {
                        return size > 1024 ? `${(size / 1024).toFixed(1)} KiB` : `${size} bytes`;
                    }
                }
            },
            {
                name: 'modified', heading: 'Modified', width: 220,
                renderCell(node, props) {
                    return (props.value as unknown as Date).toLocaleDateString();
                }
            },
        ];

        // Configures "folder" (parent) rows, whose type is string rather than FileInfo
        let folder = new Map<string, DataTableCellConfig<string|FileInfo, string>>([
            ['name', {
                getValue: x => {
                    let iSlash = x.lastIndexOf('/');
                    return iSlash > -1 ? x.substring(iSlash + 1) : x;
                },
                getColSpan: _ => 3,
            }],
        ]);

        return { columns, folderConfig: { columns: folder } };
    }
}

/////////////////////////////////////////////////////////////////////////////////////////
// Theme switching: two built-in themes plus a custom "compact amber" one, to show that
// differently-themed tables can coexist (each theme is scoped to its table).

const compactAmber: TableTheme = {
    ...lightTheme,
    rowBackground: '#fff8ec',
    rowBorder: '1px solid #e8d9bd',
    cellPadding: '2px 6px',
    selectedBackground: '#ffd9a0',
    hoverSelectedBackground: '#f5c87e',
    hoverUnselectedBackground: 'rgba(200, 140, 0, 0.10)',
};
const themes = { light: lightTheme, dark: darkTheme, 'compact amber': compactAmber };

function Demo() {
    const [themeName, setThemeName] = useState<keyof typeof themes>('light');
    const theme = themes[themeName];

    return (
        <div>
            <p style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                Theme:
                {(Object.keys(themes) as Array<keyof typeof themes>).map(name =>
                    <button key={name} className={'theme-button' + (name === themeName ? ' active' : '')}
                        onClick={() => setThemeName(name)}>
                        {name}
                    </button>)}
            </p>
            <h3>Sortable table with multi-select</h3>
            <p className="hint">Click headings to sort (click again to reverse); drag heading edges
                to resize; Ctrl+click or Shift+click to multi-select.</p>
            <DataTable list={planets} columns={planetColumns} selMode="multi" theme={theme}
                style={{ maxHeight: 300 }}/>
            <h3>Tree grid with two row types (folders are plain strings, files are objects)</h3>
            <FileTree theme={theme}/>
        </div>
    );
}

createRoot(document.getElementById('demo-root')!).render(<Demo/>);
