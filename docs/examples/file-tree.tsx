import { DataTable, DataTableCellConfig, DataTableColumn, getParentPathsOf } from 'datatable-tree';

// A tree grid with two row types: files are FileInfo objects, while the folders that
// contain them are plain strings (derived on-the-fly by getParentPathsOf).
class FileInfo {
    constructor(public name: string, public folderPath: string,
                public size: number, public modified: Date) {}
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

const columns: DataTableColumn<string|FileInfo>[] = [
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
        renderCell: (node, props) => (props.value as unknown as Date).toLocaleDateString(),
    },
];

// Folder rows show the last path component in the 'name' column, spanning all 3 columns
const folderConfig = {
    columns: new Map<string, DataTableCellConfig<string|FileInfo, string>>([
        ['name', {
            getValue: x => {
                let iSlash = x.lastIndexOf('/');
                return iSlash > -1 ? x.substring(iSlash + 1) : x;
            },
            getColSpan: _ => 3,
        }],
    ]),
};

export default function FileTree() {
    return (
        <DataTable<FileInfo|string>
            style={{ maxHeight: 300 }}
            columns={columns}
            list={files}
            getParents={item => getParentPathsOf((item as FileInfo).folderPath, '/', true)}
            getRowConfig={item => {
                if (typeof item.item === 'string') {
                    return folderConfig;
                }
            }}/>);
}
