// FileSource backed by VS Code: open editors first (unsaved changes), then disk.
// Include paths are resolved with the extension's existing search order.
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { FileSource, isIgnoredTarget } from './includeGraph';
import { getSearchPaths, findFile } from '../diagram/include';

function isFile(file: string): boolean {
    try { return fs.statSync(file).isFile(); } catch { return false; }
}

export function createFileSource(): FileSource {
    return {
        resolve(target: string, fromFile: string): string | undefined {
            if (isIgnoredTarget(target)) return undefined;
            if (path.isAbsolute(target)) return isFile(target) ? target : undefined;
            const fromUri = vscode.Uri.file(fromFile);
            const found = findFile(target, getSearchPaths(fromUri));
            return found && isFile(found) ? found : undefined;
        },
        read(file: string): string | undefined {
            const open = vscode.workspace.textDocuments.find(d => d.uri.scheme === 'file' && d.uri.fsPath === file);
            if (open) return open.getText();
            return isFile(file) ? fs.readFileSync(file).toString() : undefined;
        },
    };
}
