// Folders where an include target is searched, in the same order as the local renderer
// (PlantUML jar): the including file's folder, then `plantuml.include.path` built by the
// extension = main diagram folder, include paths, diagramsRoot.
// Pure module: must not import 'vscode' or 'fs'.
import * as path from 'path';

export interface SearchSettings {
    mainFile: string;        // the diagram being edited, root of the include chain
    includePaths: string[];  // `plantuml.includepaths`; relative entries are relative to the workspace folder
    workspaceDir?: string;   // workspace folder of the main file
    diagramsRoot?: string;   // absolute `plantuml.diagramsRoot`
}

export function searchPaths(fromFile: string, s: SearchSettings): string[] {
    const dirs = [path.dirname(fromFile), path.dirname(s.mainFile)];
    for (const p of s.includePaths) {
        if (!p) continue;
        if (path.isAbsolute(p)) dirs.push(p);
        else if (s.workspaceDir) dirs.push(path.join(s.workspaceDir, p));
    }
    if (s.diagramsRoot) dirs.push(s.diagramsRoot);
    return Array.from(new Set(dirs.map(d => path.normalize(d))));
}
