// Builds the Outline tree of a PlantUML file. Pure module: must not import 'vscode'.
import { Definition, DefinitionKind, ParsedFile } from './parser';

export interface OutlineNode {
    kind: DefinitionKind | 'diagram';
    name: string;          // '' for diagrams: the caller names them (diagram title)
    line: number;
    character: number;
    endLine: number;
    diagramIndex?: number; // diagrams only: index among the file's @start blocks
    children: OutlineNode[];
}

function fromDefinition(def: Definition): OutlineNode {
    return {
        kind: def.kind,
        name: def.name,
        line: def.line,
        character: def.character,
        endLine: def.endLine ?? def.line,
        children: (def.children || []).map(fromDefinition),
    };
}

export function outline(parsed: ParsedFile): OutlineNode[] {
    const roots: OutlineNode[] = [];
    const diagrams: OutlineNode[] = parsed.diagrams.map((b, i) => ({
        kind: 'diagram', name: '', line: b.startLine, character: 0, endLine: b.endLine, diagramIndex: i, children: [],
    }));
    const items = [
        ...diagrams,
        ...parsed.definitions.map(fromDefinition),
    ].sort((a, b) => a.line - b.line);
    for (const node of items) {
        if (node.kind === 'diagram') { roots.push(node); continue; }
        const parent = diagrams.find(d => node.line > d.line && node.line < d.endLine);
        (parent ? parent.children : roots).push(node);
    }
    return roots;
}
