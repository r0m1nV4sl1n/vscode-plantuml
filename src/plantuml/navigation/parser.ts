// Line-based parser for PlantUML preprocessor definitions (procedures, functions,
// variables) and includes. Pure module: must not import 'vscode' or 'fs'.

export type DefinitionKind = 'procedure' | 'function' | 'global' | 'local' | 'parameter';

export interface Definition {
    name: string;            // includes the leading `$` when written
    kind: DefinitionKind;
    line: number;            // 0-based line of the declaration
    character: number;       // 0-based column of the first character of the name
    endLine?: number;        // procedure/function: line of the !end… (= line for a one-liner)
    children?: Definition[]; // procedure/function: parameters then locals, in source order
}

export type IncludeKind = 'include' | 'include_once' | 'include_many' | 'includesub';
export interface IncludeRef { kind: IncludeKind; target: string; sub?: string; line: number; }
export interface Block { startLine: number; endLine: number; }

export interface ParsedFile {
    definitions: Definition[];
    includes: IncludeRef[];
    diagrams: Block[];
    subs: { [name: string]: Block };
}

const NAME = '\\$?[A-Za-z_][A-Za-z0-9_]*';
const VAR = '\\$[A-Za-z_][A-Za-z0-9_]*';

const BLOCK_START_REG = new RegExp(`^(\\s*!(?:unquoted\\s+)?(procedure|function)\\s+)(${NAME})\\s*\\(`, 'i');
const BLOCK_END_REG = /^\s*!end\s*(?:procedure|function)\b/i;
const GLOBAL_REG = new RegExp(`^(\\s*!global\\s+)(${VAR})`, 'i');
const LOCAL_REG = new RegExp(`^(\\s*!local\\s+)(${VAR})`, 'i');
const ASSIGN_REG = new RegExp(`^(\\s*!)(${VAR})\\s*\\??=`);
const PARAM_REG = new RegExp(`^\\s*(${VAR})`);
const INCLUDE_REG = /^\s*!(include_many|include_once|includesub|include)\s+(.+?)\s*$/i;
const INCLUDE_AT_REG = /^(\s*!(include_many|include_once|includesub|include)\s+)(.+?)\s*$/i;
const DIAGRAM_START_REG = /^\s*@start\w+/i;
const DIAGRAM_END_REG = /^\s*@end\w+/i;
const STARTSUB_REG = /^\s*!startsub\s+(\w+)/i;
const ENDSUB_REG = /^\s*!endsub\b/i;
const RETURN_REG = /!return\b/i;
const WORD_REG = new RegExp(NAME, 'g');

export function parse(text: string): ParsedFile {
    const lines = text.split(/\r\n|\r|\n/);
    const result: ParsedFile = { definitions: [], includes: [], diagrams: [], subs: {} };
    const globals = new Set<string>();
    let block: Definition | undefined;
    let blockNames = new Set<string>();
    let diagramStart = -1;
    let sub: { name: string; startLine: number } | undefined;

    const addGlobal = (name: string, line: number, character: number) => {
        if (globals.has(name)) return;
        globals.add(name);
        result.definitions.push({ name, kind: 'global', line, character });
    };
    const addLocal = (name: string, line: number, character: number) => {
        if (!block || blockNames.has(name)) return;
        blockNames.add(name);
        block.children!.push({ name, kind: 'local', line, character });
    };

    const code = codeLines(text);
    for (let i = 0; i < lines.length; i++) {
        if (!code[i]) continue;
        const text = lines[i];

        let m: RegExpExecArray | null;
        if (DIAGRAM_START_REG.test(text)) { diagramStart = i; continue; }
        if (DIAGRAM_END_REG.test(text)) {
            if (diagramStart >= 0) result.diagrams.push({ startLine: diagramStart, endLine: i });
            diagramStart = -1;
            continue;
        }
        if ((m = STARTSUB_REG.exec(text))) { sub = { name: m[1], startLine: i + 1 }; continue; }
        if (ENDSUB_REG.test(text)) {
            if (sub) result.subs[sub.name] = { startLine: sub.startLine, endLine: i - 1 };
            sub = undefined;
            continue;
        }
        if ((m = INCLUDE_REG.exec(text))) {
            const kind = m[1].toLowerCase() as IncludeKind;
            const { target, sub } = splitIncludeTarget(kind, m[2]);
            const ref: IncludeRef = { kind, target, line: i };
            if (sub) ref.sub = sub;
            result.includes.push(ref);
            continue;
        }
        if ((m = BLOCK_START_REG.exec(text))) {
            const def: Definition = {
                name: m[3],
                kind: m[2].toLowerCase() as DefinitionKind,
                line: i,
                character: m[1].length,
                children: [],
            };
            const { params, close } = splitParams(text, m[0].length - 1);
            for (const param of params) {
                const pm = PARAM_REG.exec(param.text);
                if (!pm) continue;
                def.children!.push({
                    name: pm[1], kind: 'parameter', line: i,
                    character: param.start + pm[0].length - pm[1].length,
                });
            }
            result.definitions.push(def);
            if (RETURN_REG.test(text.slice(close + 1))) {
                def.endLine = i;
            } else {
                block = def;
                blockNames = new Set(def.children!.map(c => c.name));
            }
            continue;
        }
        if (BLOCK_END_REG.test(text)) {
            if (block) block.endLine = i;
            block = undefined;
            continue;
        }
        if ((m = GLOBAL_REG.exec(text))) { addGlobal(m[2], i, m[1].length); continue; }
        if ((m = LOCAL_REG.exec(text))) { addLocal(m[2], i, m[1].length); continue; }
        if ((m = ASSIGN_REG.exec(text))) {
            if (block) addLocal(m[2], i, m[1].length);
            else addGlobal(m[2], i, m[1].length);
        }
    }
    return result;
}

// Splits `file!SUB` (or `file!N` index for other kinds): `sub` only for includesub.
function splitIncludeTarget(kind: IncludeKind, raw: string): { target: string; sub?: string } {
    const bang = raw.lastIndexOf('!');
    const suffix = bang > 0 ? raw.slice(bang + 1) : undefined;
    if (suffix === undefined || !/^\w+$/.test(suffix)) return { target: raw };
    const target = raw.slice(0, bang).trim();
    return kind === 'includesub' ? { target, sub: suffix } : { target };
}

// The include path under `character` on an `!include…` line: kind, target, optional sub and
// the [start, end] columns of the path as written (with `!SUB`). Undefined elsewhere.
export function includeAt(lineText: string, character: number):
    { kind: IncludeKind; target: string; sub?: string; start: number; end: number } | undefined {
    const m = INCLUDE_AT_REG.exec(lineText);
    if (!m) return undefined;
    const start = m[1].length;
    const end = start + m[3].length;
    if (character < start || character > end) return undefined;
    const kind = m[2].toLowerCase() as IncludeKind;
    return { kind, ...splitIncludeTarget(kind, m[3]), start, end };
}

// For each line, true when it is code: false for `'` comment lines and for lines
// inside (or opening/closing) a `/' … '/` block comment starting a line.
export function codeLines(text: string): boolean[] {
    let inComment = false;
    return text.split(/\r\n|\r|\n/).map(line => {
        const trimmed = line.trim();
        if (inComment) {
            if (trimmed.includes("'/")) inComment = false;
            return false;
        }
        if (trimmed.startsWith("/'")) {
            if (!trimmed.slice(2).includes("'/")) inComment = true;
            return false;
        }
        return !trimmed.startsWith("'");
    });
}

// Splits the parameter list whose `(` is at index `open`, honouring nested parentheses
// and quoted strings. `close` is the index of the matching `)` (or the end of the line).
function splitParams(text: string, open: number): { params: { text: string; start: number }[]; close: number } {
    const params: { text: string; start: number }[] = [];
    let depth = 0;
    let quote = '';
    let start = open + 1;
    let i = open + 1;
    for (; i < text.length; i++) {
        const c = text[i];
        if (quote) { if (c === quote) quote = ''; continue; }
        if (c === '"' || c === "'") quote = c;
        else if (c === '(') depth++;
        else if (c === ')') { if (depth === 0) break; depth--; }
        else if (c === ',' && depth === 0) { params.push({ text: text.slice(start, i), start }); start = i + 1; }
    }
    params.push({ text: text.slice(start, i), start });
    return { params, close: i };
}

export function wordAt(lineText: string, character: number): { name: string; start: number; end: number } | undefined {
    WORD_REG.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = WORD_REG.exec(lineText))) {
        const start = m.index;
        const end = start + m[0].length;
        if (start <= character && character <= end) return { name: m[0], start, end };
        if (start > character) break;
    }
    return undefined;
}
