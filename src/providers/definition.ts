import * as vscode from 'vscode';
import { languageid } from '../plantuml/common';
import { parse, wordAt } from '../plantuml/navigation/parser';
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

    provideDefinition(document: vscode.TextDocument, position: vscode.Position, token: vscode.CancellationToken): vscode.Location[] {
        const word = wordAt(document.lineAt(position.line).text, position.character);
        if (!word) return [];
        const file = document.uri.fsPath;
        const text = document.getText();
        const parsed = parse(text);
        const expansion = expand(file, text, position.line, createFileSource());
        return findDefinitions(word.name, file, position.line, parsed, expansion).map(l => {
            const uri = l.file === file ? document.uri : vscode.Uri.file(l.file);
            return new vscode.Location(uri, new vscode.Position(l.def.line, l.def.character));
        });
    }
}
