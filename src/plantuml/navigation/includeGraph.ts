// Expands the include chain of a PlantUML file in preprocessor order.
// Pure module: all file access goes through FileSource.
import { parse, Definition, IncludeRef, ParsedFile } from './parser';

export interface FileSource {
    resolve(target: string, fromFile: string): string | undefined; // absolute path, or undefined if not found/ignored
    read(file: string): string | undefined;
}

export interface Located { file: string; def: Definition; }

export interface Expansion {
    ordered: Located[];   // file-level definitions visible, in preprocessor order
    cursorIndex: number;  // number of entries of `ordered` that precede the cursor line
}

type Item = { line: number; def?: Definition; include?: IncludeRef };

function itemsOf(parsed: ParsedFile, inScope: (line: number) => boolean): Item[] {
    const items: Item[] = [
        ...parsed.definitions.filter(d => inScope(d.line)).map(def => ({ line: def.line, def })),
        ...parsed.includes.filter(i => inScope(i.line)).map(include => ({ line: include.line, include })),
    ];
    return items.sort((a, b) => a.line - b.line);
}

export function expand(file: string, text: string, cursorLine: number, source: FileSource): Expansion {
    const ordered: Located[] = [];
    const visited = new Set<string>([file]);

    const visitInclude = (ref: IncludeRef, fromFile: string) => {
        const target = source.resolve(ref.target, fromFile);
        if (!target) return;
        const key = ref.kind === 'includesub' ? `${target}!${ref.sub}` : target;
        if (visited.has(key)) return;
        visited.add(key);
        const content = source.read(target);
        if (content === undefined) return;
        const parsed = parse(content);
        let inScope: (line: number) => boolean = () => true;
        if (ref.kind === 'includesub') {
            const sub = ref.sub ? parsed.subs[ref.sub] : undefined;
            if (!sub) return;
            inScope = line => line >= sub.startLine && line <= sub.endLine;
        }
        walk(target, itemsOf(parsed, inScope));
    };

    const walk = (current: string, items: Item[]) => {
        for (const item of items) {
            if (item.def) ordered.push({ file: current, def: item.def });
            else if (item.include) visitInclude(item.include, current);
        }
    };

    const parsed = parse(text);
    const block = parsed.diagrams.find(b => cursorLine >= b.startLine && cursorLine <= b.endLine);
    const inScope = (line: number) => {
        if (block && line >= block.startLine && line <= block.endLine) return true;
        return !parsed.diagrams.some(b => line >= b.startLine && line <= b.endLine);
    };

    let cursorIndex = -1;
    for (const item of itemsOf(parsed, inScope)) {
        if (cursorIndex < 0 && item.line >= cursorLine) cursorIndex = ordered.length;
        walk(file, [item]);
    }
    if (cursorIndex < 0) cursorIndex = ordered.length;
    return { ordered, cursorIndex };
}

// Standard library (`<C4/C4>`) and URL includes cannot be navigated to.
export function isIgnoredTarget(target: string): boolean {
    return target.startsWith('<') || /^https?:\/\//i.test(target);
}
