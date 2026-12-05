// Computes which names to color in a PlantUML file: procedure/function names by
// naming rules, variables in one color. Pure module: must not import 'vscode' or 'fs'.
import { parse, codeLines, Definition } from './parser';
import { expand, FileSource } from './includeGraph';

export interface NameRule { startsWith?: string; contains?: string; color: string; }

export const DEFAULT_NAME_RULES: NameRule[] = [
    { startsWith: 'ihm', color: '#4FAF6D' },
    { startsWith: 'log', color: '#E8794A' },
    { startsWith: 'exigence', color: '#3E9EC9' },
    { startsWith: 'adu', color: '#E0B23C' },
    { contains: 'Nok', color: '#E85A4F' },
    { contains: 'Ok', color: '#4FAF6D' },
];
export const DEFAULT_VARIABLE_COLOR = '#B267E6';

const COLOR_REG = /^#[0-9A-Fa-f]{6}$/;
const WORD_REG = /\$?[A-Za-z_][A-Za-z0-9_]*/g;

export function isColor(value: unknown): value is string {
    return typeof value === 'string' && COLOR_REG.test(value);
}

export function sanitizeRules(raw: unknown): NameRule[] {
    if (!Array.isArray(raw)) return [];
    const rules: NameRule[] = [];
    for (const r of raw) {
        if (!r || typeof r !== 'object' || !isColor(r.color)) continue;
        const rule: NameRule = { color: r.color };
        if (typeof r.startsWith === 'string' && r.startsWith) rule.startsWith = r.startsWith;
        if (typeof r.contains === 'string' && r.contains) rule.contains = r.contains;
        if (rule.startsWith === undefined && rule.contains === undefined) continue;
        rules.push(rule);
    }
    return rules;
}

export function colorForName(name: string, rules: NameRule[]): string | undefined {
    const bare = name.startsWith('$') ? name.slice(1) : name;
    for (const rule of rules) {
        if (rule.startsWith !== undefined && !bare.startsWith(rule.startsWith)) continue;
        if (rule.contains !== undefined && !bare.includes(rule.contains)) continue;
        return rule.color;
    }
    return undefined;
}

export interface ColoredRange { line: number; start: number; end: number; color: string; }

export function colorRanges(file: string, text: string, source: FileSource, rules: NameRule[], variableColor: string): ColoredRange[] {
    const lines = text.split(/\r\n|\r|\n/);
    const code = codeLines(text);
    const parsed = parse(text);
    const blockOf = (line: number) => parsed.diagrams.findIndex(b => line >= b.startLine && line <= b.endLine);
    const isBlock = (d: Definition) => d.kind === 'procedure' || d.kind === 'function';

    // Group lines by scope: one per @start block, one for lines outside any block.
    const scopes = new Map<number, number[]>();
    lines.forEach((_, i) => {
        const key = blockOf(i);
        if (!scopes.has(key)) scopes.set(key, []);
        scopes.get(key)!.push(i);
    });

    const result: ColoredRange[] = [];
    for (const scopeLines of scopes.values()) {
        const ordered = expand(file, text, scopeLines[0], source).ordered;
        const callables = new Set(ordered.filter(l => isBlock(l.def)).map(l => l.def.name));
        const globals = new Set(ordered.filter(l => l.def.kind === 'global').map(l => l.def.name));
        for (const i of scopeLines) {
            if (!code[i]) continue;
            const enclosing = parsed.definitions.find(d =>
                isBlock(d) && d.endLine !== undefined && i >= d.line && i <= d.endLine);
            const locals = new Set((enclosing?.children || []).map(c => c.name));
            WORD_REG.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = WORD_REG.exec(lines[i]))) {
                const name = m[0];
                let color: string | undefined;
                const isCall = name.startsWith('$') || /^\s*\(/.test(lines[i].slice(m.index + name.length));
                if (callables.has(name)) { if (isCall) color = colorForName(name, rules); }
                else if (name.startsWith('$') && (locals.has(name) || globals.has(name))) color = variableColor;
                if (color) result.push({ line: i, start: m.index, end: m.index + name.length, color });
            }
        }
    }
    return result.sort((a, b) => a.line - b.line || a.start - b.start);
}
