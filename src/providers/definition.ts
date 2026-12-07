import * as vscode from 'vscode';
import { languageid } from '../plantuml/common';
import { parse, wordAt, includeAt } from '../plantuml/navigation/parser';
import { expand } from '../plantuml/navigation/includeGraph';
import { findDefinitions } from '../plantuml/navigation/resolve';
import { createFileSource } from '../plantuml/navigation/vscodeSource';

export class DefinitionNavigator extends vscode.Disposable implements vscode.DefinitionProvider {
    private _disposables: vscode.Disposable[] = [];

    constructor() {
        super(() => this.dispose());
        const sel: vscode.DocumentSelector = [
            { scheme: 'file', language: languageid },
            { scheme: 'untitled', language: languageid },
        ];
        this._disposables.push(vscode.languages.registerDefinitionProvider(sel, this));
    }

    dispose() {
        this._disposables && this._disposables.length && this._disposables.map(d => d.dispose());
    }

    provideDefinition(document: vscode.TextDocument, position: vscode.Position, token: vscode.CancellationToken): vscode.Location[] | vscode.LocationLink[] {
        const lineText = document.lineAt(position.line).text;
        const include = includeAt(lineText, position.character);
        if (include) return this.includeLink(document, position.line, include);
        const word = wordAt(lineText, position.character);
        if (!word) return [];
        const file = document.uri.fsPath;
        const text = document.getText();
        const parsed = parse(text);
        const expansion = expand(file, text, position.line, createFileSource(file));
        return findDefinitions(word.name, file, position.line, parsed, expansion).map(l => {
            const uri = l.file === file ? document.uri : vscode.Uri.file(l.file);
            return new vscode.Location(uri, new vscode.Position(l.def.line, l.def.character));
        });
    }

    // Ctrl+click on an include path: open the included file (at `!startsub SUB` for includesub).
    private includeLink(document: vscode.TextDocument, line: number,
        include: { target: string; sub?: string; start: number; end: number }): vscode.LocationLink[] {
        const source = createFileSource(document.uri.fsPath);
        const file = source.resolve(include.target, document.uri.fsPath);
        if (!file) return [];
        let targetLine = 0;
        if (include.sub) {
            const content = source.read(file);
            const block = content !== undefined ? parse(content).subs[include.sub] : undefined;
            if (block) targetLine = Math.max(0, block.startLine - 1);
        }
        const target = new vscode.Range(targetLine, 0, targetLine, 0);
        return [{
            originSelectionRange: new vscode.Range(line, include.start, line, include.end),
            targetUri: vscode.Uri.file(file),
            targetRange: target,
            targetSelectionRange: target,
        }];
    }
}
