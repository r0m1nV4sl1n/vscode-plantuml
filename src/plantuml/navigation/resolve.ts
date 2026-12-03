// Chooses which definition a Ctrl+click on `name` should jump to.
// Pure module: must not import 'vscode' or 'fs'.
import { ParsedFile } from './parser';
import { Expansion, Located } from './includeGraph';

export function findDefinitions(name: string, file: string, line: number, parsed: ParsedFile, expansion: Expansion): Located[] {
    // 1. Parameters and locals of the enclosing procedure/function shadow everything else.
    const enclosing = parsed.definitions.find(d =>
        (d.kind === 'procedure' || d.kind === 'function') &&
        d.endLine !== undefined && line >= d.line && line <= d.endLine);
    const local = enclosing?.children?.find(c => c.name === name);
    if (local) return [{ file, def: local }];

    // 2. Ctrl+click on the name of a declaration in this file stays on it.
    const own = parsed.definitions.find(d => d.line === line && d.name === name);
    if (own) return [{ file, def: own }];

    // 3. The last visible definition before the cursor is the one PlantUML uses;
    //    if none precedes the cursor, offer them all.
    const matches = expansion.ordered
        .map((located, index) => ({ located, index }))
        .filter(m => m.located.def.name === name);
    const before = matches.filter(m => m.index < expansion.cursorIndex);
    if (before.length) return [before[before.length - 1].located];
    return matches.map(m => m.located);
}
