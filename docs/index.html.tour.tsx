import { DataTable } from 'datatable-tree';

export function Numbers() {
    return (
        <DataTable<{n: number}, number>
            list={[ { n:3 }, { n:4 }, { n:5 }, { n:36 }, { n:16 }, { n:100 } ]}
            selMode="multi"
            columns={[
                {
                    name: 'n', heading: 'Number', isTreeCol: true,
                }, {
                    name: 'Square',      getValue: (item: {n: number}) => item.n * item.n
                }, {
                    name: 'Square root', getValue: (item: {n: number}) => Math.sqrt(item.n)
                }, {
                    name: 'Odd?',        getValue: (item: {n: number}) => (item.n & 1) !== 0
                },
            ]}
            getParents={item => {
                let root = Math.sqrt(item.n);
                return root === Math.round(root) ? [ { n: root } ] : undefined;
            }}
            getSelKey={item => item.n}
        />);
}
