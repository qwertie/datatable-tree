import { DataTable, DataTableColumn } from 'datatable-tree';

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

const columns: DataTableColumn<Planet>[] = [
    { name: 'name', heading: 'Planet', width: 120 },
    {
        name: 'diameter', heading: 'Diameter', width: 110,
        renderCell: (node, props) => `${(props.value as number).toLocaleString()} km`,
    },
    { name: 'moons', heading: 'Moons', width: 80 },
    { name: 'discovered', heading: 'Discovered', width: 110 },
];

export default function Planets() {
    return <DataTable list={planets} columns={columns} selMode="multi" style={{ maxHeight: 300 }}/>;
}
