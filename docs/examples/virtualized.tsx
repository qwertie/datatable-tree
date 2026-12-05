import { DataTable } from 'datatable-tree';

// 10,000 rows: the `virtualize` prop makes off-screen rows render as empty placeholders
// of the given height until they scroll into view.
const rows = Array.from({ length: 10000 }, (_, i) => ({
    n: i + 1,
    square: (i + 1) ** 2,
    sqrt: Math.sqrt(i + 1).toFixed(4),
}));

export default function Virtualized() {
    return (
        <DataTable
            list={rows}
            columns={[
                { name: 'n', heading: '#', width: 80 },
                { name: 'square', heading: 'Square', width: 130 },
                { name: 'sqrt', heading: 'Square root', width: 130 },
            ]}
            virtualize={{ height: 33 }}
            style={{ maxHeight: 300 }}/>);
}
