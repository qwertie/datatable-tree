import { AriaRole } from 'react';

/** `style` and `class` properties. The type has a short name, deliberately, so
    that it is convenient to use often. Note: `class` is a synonym for `className`;
    you can't use both properties at once (or rather, className takes precedence). */
export interface Styles {
    style?: React.CSSProperties;
    class?: string;
    className?: string;
    useDefaultClass?: boolean;
    role?: AriaRole;
};

/** Combines a Styles object with an optional default class and default CSSProperties
 *  to produce a pair { style, className }. A user-defined class name in `s` replaces
 *  the default class. Each individual style in `s` can replace individual styles in
 *  `defaultStyle`, but non-conflicting styles are merged.
 * 
 *  This function can also be used to simply convert { style, className, ... } to 
 *  { style, className }, removing additional properties. Components that accept 
 *  Styles can use this method to easily set their class/style, e.g.
 * 
 *      export function MyComponent(p: Styles & { children: React.ReactNode; }) {
 *          const styles = useStyles();
 *          return (<div {...classAndStyle(p, styles.mycomp)}>{p.children}</div>);
 *      }
 *  
 *  Using the Styles type, it is straightforward to allow components to change styles in
 *  grandchildren elements, e.g. the `onTable` and `onTableBody` props in this example:
 * 
 *      export function WrappedTable(p: Styles & { 
 *          children: React.ReactNode;
 *          onTable?: Styles;
 *          onTableBody?: Styles;
 *      }) {
 *          const styles = useStyles();
 *          return (
 *              <div {...classAndStyle(p, styles.container)}>
 *                  <Table {...classAndStyle(p.onTable, styles.table)}>
 *                      <TableBody {...classAndStyle(p.onTableBody)}>
 *                          {p.children}
 *                      </TableBody>
 *                  </Table>
 *              </div>
 *          );
 *      }
 * 
 *  In this example, TableBody is a MUI component that accepts className and style 
 *  (but not `class`). Given a child component that accepts `Styles`, you can
 *  write <Child {...p.onChild}/> rather than <Child {...classAndStyle(p.onChild)}/>. */
export function classAndStyle(s?: Styles|null, defaultClass?: string, defaultStyle?: React.CSSProperties) {
    let result: { style?: React.CSSProperties, className?: string, role?: AriaRole } | undefined;
    if (s) {
        let className;
        if (s.useDefaultClass && defaultClass) {
            className = `${defaultClass} ${s.className ?? s.class}`;
        } else {
            className = s.className ?? s.class ?? defaultClass;
        }
        
        result = { 
            style: combineStyle(s.style, defaultStyle),
            className,
        };
        if (s.role) {
            result.role = s.role;
        }
        return result;
    } else if (defaultClass ?? defaultStyle) {
        return {
            style: defaultStyle,
            className: defaultClass,
        };
    }
}

/** Same as `classAndStyle` except that other properties from `s` are also copied to the output. */
export function classAndStyleEtc(s: Styles, defaultClass?: string, defaultStyle?: React.CSSProperties) {
    let className;
    if (s.useDefaultClass && defaultClass) {
        className = `${defaultClass} ${s.className ?? s.class}`;
    } else {
        className = s.className ?? s.class ?? defaultClass;
    }
    
    return { 
        ...s, // include any other properties
        style: combineStyle(s.style, defaultStyle),
        className,
    };
}

/** Combines two `CSSProperties|undefined` values, with properties in the first
 *  overriding properties in the second. */
export function combineStyle(style?: React.CSSProperties, defaultStyle?: React.CSSProperties) {
    if (style) {
        return defaultStyle && style 
            ? { ...defaultStyle, ...style }
            : style ?? defaultStyle;
    }
    return defaultStyle;
}