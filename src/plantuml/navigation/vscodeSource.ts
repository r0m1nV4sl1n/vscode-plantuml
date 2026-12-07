// FileSource backed by VS Code: open editors first (unsaved changes), then disk.
// Include targets are searched like the local renderer does (see searchPaths.ts).
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { FileSource, isIgnoredTarget } from './includeGraph';
import { findFile } from '../diagram/include';
import { config } from '../config';
import { searchPaths, SearchSettings } from './searchPaths';

function isFile(file: string): boolean {
    try { return fs.statSync(file).isFile(); } catch { return false; }
}

// `mainFile` is the diagram being edited: its folder and workspace settings apply to
// includes at every depth, as for the local renderer.
export function createFileSource(mainFile: string): FileSource {
    const mainUri = vscode.Uri.file(mainFile);
    const settings: SearchSettings = {
        mainFile,
        includePaths: config.includepaths(mainUri) || [],
        workspaceDir: vscode.workspace.getWorkspaceFolder(mainUri)?.uri.fsPath,
        diagramsRoot: config.diagramsRoot(mainUri)?.fsPath,
    };
    return {
        resolve(target: string, fromFile: string): string | undefined {
            if (isIgnoredTarget(target)) return undefined;
            if (path.isAbsolute(target)) return isFile(target) ? target : undefined;
            const found = findFile(target, searchPaths(fromFile, settings));
            return found && isFile(found) ? found : undefined;
        },
        read(file: string): string | undefined {
            const open = vscode.workspace.textDocuments.find(d => d.uri.scheme === 'file' && d.uri.fsPath === file);
            if (open) return open.getText();
            return isFile(file) ? fs.readFileSync(file).toString() : undefined;
        },
    };
}
