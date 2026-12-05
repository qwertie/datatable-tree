// Live demo for the docs hero page (`npm run build:demo` builds docs/ into docs-built/)
import { Component, ComponentType, ReactNode, useState } from 'react';
import { createRoot } from 'react-dom/client';

import 'datatable-tree/datatable.css'; // the package entry point does not import it for you

import {
    autoAmberColors, autoColors, autoGrayColors, compactMetrics, darkAmberColors, darkColors,
    darkGrayColors, defaultMetrics, lightAmberColors, lightColors, lightGrayColors, stripedRows,
    TableColors, TableConfig, TableMetrics, TableTheme
} from 'datatable-tree';

import { compileAndRun } from './compile';
import FileTree from './examples/file-tree';
import fileTreeSource from './examples/file-tree.tsx?raw';
import Planets from './examples/sortable-planets';
import planetsSource from './examples/sortable-planets.tsx?raw';
import Virtualized from './examples/virtualized';
import virtualizedSource from './examples/virtualized.tsx?raw';

/////////////////////////////////////////////////////////////////////////////////////////
// Theme switcher: three color families × three modes ("Auto" follows the browser's
// light/dark preference via CSS light-dark()) × two metrics, all combined freely.

const families: Record<string, Record<string, { colors: TableColors, code: string }>> = {
    'Plain': {
        'Light': { colors: lightColors, code: 'lightColors' },
        'Dark': { colors: darkColors, code: 'darkColors' },
        'Auto': { colors: autoColors, code: 'autoColors' },
    },
    'Gray': {
        'Light': { colors: lightGrayColors, code: 'lightGrayColors' },
        'Dark': { colors: darkGrayColors, code: 'darkGrayColors' },
        'Auto': { colors: autoGrayColors, code: 'autoGrayColors' },
    },
    'Amber': {
        'Light': { colors: lightAmberColors, code: 'lightAmberColors' },
        'Dark': { colors: darkAmberColors, code: 'darkAmberColors' },
        'Auto': { colors: autoAmberColors, code: 'autoAmberColors' },
    },
};
const metricSets: Record<string, { metrics: TableMetrics, code: string }> = {
    'Comfortable': { metrics: defaultMetrics, code: 'defaultMetrics' },
    'Compact': { metrics: compactMetrics, code: 'compactMetrics' },
};

function ThemeSwitcher(p: {
    family: string, mode: string, metricsKey: string, striped: boolean,
    onChange: (family: string, mode: string, metricsKey: string, striped: boolean) => void,
}) {
    // Every family×mode has a one-object preset (e.g. lightGrayColors → lightGrayTheme),
    // so with default metrics the displayed code can name it directly.
    const colorsCode = families[p.family][p.mode].code;
    const parts = metricSets[p.metricsKey].metrics === defaultMetrics
        ? [`...${colorsCode.replace('Colors', 'Theme')}`]
        : [`...${colorsCode}`, `...${metricSets[p.metricsKey].code}`];
    if (p.striped) {
        parts.push('...stripedRows');
    }
    const themeExpr = parts.length === 1
        ? `{${parts[0].substring(3)}}`
        : `{{ ${parts.join(', ')} }}`;

    const row = (label: string, names: string[], current: string, pick: (name: string) => void) =>
        <div className="theme-row">
            <span className="theme-label">{label}</span>
            {names.map(name =>
                <button key={name} className={'theme-button' + (name === current ? ' active' : '')}
                    onClick={() => pick(name)}>
                    {name}
                </button>)}
        </div>;

    return (
        <div className="theme-switcher">
            {row('Colors:', Object.keys(families), p.family, f => p.onChange(f, p.mode, p.metricsKey, p.striped))}
            {row('Mode:', Object.keys(families[p.family]), p.mode, m => p.onChange(p.family, m, p.metricsKey, p.striped))}
            {row('Metrics:', Object.keys(metricSets), p.metricsKey, m => p.onChange(p.family, p.mode, m, p.striped))}
            {row('Stripes:', ['Off', 'Striped'], p.striped ? 'Striped' : 'Off',
                s => p.onChange(p.family, p.mode, p.metricsKey, s === 'Striped'))}
            <pre className="theme-code"><code>{`<TableConfig theme=${themeExpr}> ...tables... </TableConfig>`}</code></pre>
        </div>
    );
}

/////////////////////////////////////////////////////////////////////////////////////////
// Editable examples: "Edit" replaces the table with its source code; "Run" compiles the
// code in the browser (sucrase, loaded on demand) and renders the result.

class ErrorBoundary extends Component<{ children: ReactNode, resetKey: unknown }, { error?: Error }> {
    state: { error?: Error } = {};
    static getDerivedStateFromError(error: Error) { return { error }; }
    componentDidUpdate(prev: { resetKey: unknown }) {
        if (prev.resetKey !== this.props.resetKey && this.state.error) {
            this.setState({ error: undefined });
        }
    }
    render() {
        return this.state.error
            ? <p className="demo-error">Runtime error: {this.state.error.message}</p>
            : this.props.children;
    }
}

function Example(p: { title: string, hint: ReactNode, source: string, component: ComponentType }) {
    const [editing, setEditing] = useState(false);
    const [code, setCode] = useState(p.source);
    const [Comp, setComp] = useState(() => p.component);
    const [error, setError] = useState<string>();
    const modified = Comp !== p.component;

    async function run() {
        try {
            const mod = await compileAndRun(code);
            if (typeof mod.default !== 'function') {
                throw new Error('The code must `export default` a React component');
            }
            setComp(() => mod.default as ComponentType);
            setError(undefined);
            setEditing(false);
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }
    function reset() {
        setCode(p.source);
        setComp(() => p.component);
        setError(undefined);
        setEditing(false);
    }

    return (
        <section className="example">
            <div className="example-heading">
                <h3>{p.title}</h3>
                {editing
                    ? <>
                        <button className="theme-button" onClick={run}>▶ Run</button>
                        <button className="theme-button" onClick={() => setEditing(false)}>Cancel</button>
                    </>
                    : <>
                        <button className="theme-button" onClick={() => setEditing(true)}>✎ Edit</button>
                        {modified && <button className="theme-button" onClick={reset}>Reset</button>}
                    </>}
            </div>
            {editing
                ? <>
                    <textarea className="code-editor" spellCheck={false} value={code}
                        rows={Math.min(28, Math.max(8, code.split('\n').length + 1))}
                        onChange={e => setCode(e.target.value)}/>
                    {error && <p className="demo-error">{error}</p>}
                </>
                : <>
                    <p className="hint">{p.hint}</p>
                    <ErrorBoundary resetKey={Comp}>
                        <Comp/>
                    </ErrorBoundary>
                </>}
        </section>
    );
}

/////////////////////////////////////////////////////////////////////////////////////////

// Each page design declares its preferred initial table mode on <body data-default-theme>
function initialMode(): string {
    const preset = document.body.dataset.defaultTheme;
    return preset === 'auto' ? 'Auto' : preset === 'light' ? 'Light' : 'Dark';
}

function Demo() {
    const [family, setFamily] = useState('Plain');
    const [mode, setMode] = useState(initialMode);
    const [metricsKey, setMetricsKey] = useState('Comfortable');
    const [striped, setStriped] = useState(false);
    const theme: TableTheme = {
        ...families[family][mode].colors,
        ...metricSets[metricsKey].metrics,
        ...(striped ? stripedRows : undefined),
    };

    return (
        <TableConfig theme={theme}>
            <ThemeSwitcher family={family} mode={mode} metricsKey={metricsKey} striped={striped}
                onChange={(f, m, mk, s) => { setFamily(f); setMode(m); setMetricsKey(mk); setStriped(s); }}/>
            <Example title="Sorting, resizing & multi-select"
                hint="Click headings to sort (click again to reverse); drag heading edges to
                      resize; Ctrl+click or Shift+click to multi-select."
                source={planetsSource} component={Planets}/>
            <Example title="Tree grid with two row types"
                hint="Folders are plain strings, files are objects — getRowConfig tells them apart."
                source={fileTreeSource} component={FileTree}/>
            <Example title="Virtualization: 10,000 rows"
                hint="Scroll fast — off-screen rows are rendered as placeholders until they come
                      into view."
                source={virtualizedSource} component={Virtualized}/>
        </TableConfig>
    );
}

createRoot(document.getElementById('demo-root')!).render(<Demo/>);
