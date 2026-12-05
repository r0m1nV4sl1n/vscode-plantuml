// Computes which names to color in a PlantUML file: procedure/function names by
// naming rules, variables in one color. Pure module: must not import 'vscode' or 'fs'.
import { parse, codeLines, Definition } from './parser';
import { expand, FileSource } from './includeGraph';

export interface NameRule { startsWith?: string; contains?: string; color: string; }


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

const isUpper = (c: string) => c !== c.toLowerCase() && c === c.toUpperCase();
const isLowerOrDigit = (c: string) => /[0-9]/.test(c) || (c !== c.toUpperCase() && c === c.toLowerCase());

// True when `word` appears in `name` (case ignored) as a whole word: at the start/end,
// next to `_`, or on a camelCase boundary (`controleOk`, `controle_OK`, `OK_final`).
function containsWord(name: string, word: string): boolean {
    const lower = name.toLowerCase();
    const w = word.toLowerCase();
    for (let p = lower.indexOf(w); p >= 0; p = lower.indexOf(w, p + 1)) {
        const before = name[p - 1];
        const after = name[p + w.length];
        const startOk = p === 0 || before === '_' || (isUpper(name[p]) && isLowerOrDigit(before));
        // An uppercase letter after an uppercase match only ends the word when it starts a
        // new camelCase word (`OKValue`), not when the caps word goes on (`OKAY`, `NOKIA`).
        const last = name[p + w.length - 1];
        const capsRun = isUpper(after ?? '') && isUpper(last) && !isLowerOrDigit(name[p + w.length + 1] ?? '');
        const endOk = after === undefined || after === '_' || /[0-9]/.test(after) || (isUpper(after) && !capsRun);
        if (startOk && endOk) return true;
    }
    return false;
}

export interface ColorationConfig { rules: NameRule[]; variables?: string; default?: string; }

// Validates the `plantuml.coloration` setting. Undefined = no coloring at all
// (setting absent, not an object, disabled, or nothing valid in it).
export function readColorationConfig(raw: unknown): ColorationConfig | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const r = raw as { [key: string]: unknown };
    if (r.enabled === false) return undefined;
    const config: ColorationConfig = { rules: sanitizeRules(r.rules) };
    if (isColor(r.variables)) config.variables = r.variables;
    if (isColor(r.default)) config.default = r.default;
    if (!config.rules.length && !config.variables && !config.default) return undefined;
    return config;
}

export function colorForName(name: string, rules: NameRule[]): string | undefined {
    const bare = name.startsWith('$') ? name.slice(1) : name;
    for (const rule of rules) {
        if (rule.startsWith !== undefined && !bare.toLowerCase().startsWith(rule.startsWith.toLowerCase())) continue;
        if (rule.contains !== undefined && !containsWord(bare, rule.contains)) continue;
        return rule.color;
    }
    return undefined;
}

export interface ColoredRange { line: number; start: number; end: number; color: string; }

export function colorRanges(file: string, text: string, source: FileSource, rules: NameRule[], variableColor?: string, defaultColor?: string): ColoredRange[] {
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
                if (callables.has(name)) { if (isCall) color = colorForName(name, rules) ?? defaultColor; }
                else if (name.startsWith('$') && (locals.has(name) || globals.has(name))) color = variableColor;
                if (color) result.push({ line: i, start: m.index, end: m.index + name.length, color });
            }
        }
    }
    return result.sort((a, b) => a.line - b.line || a.start - b.start);
}
