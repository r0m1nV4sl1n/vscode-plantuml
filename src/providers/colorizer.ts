import * as vscode from 'vscode';
import { languageid } from '../plantuml/common';
import {
    colorRanges, sanitizeRules, isColor, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR, DEFAULT_PROCEDURE_COLOR,
} from '../plantuml/navigation/coloring';
import { createFileSource } from '../plantuml/navigation/vscodeSource';

const DELAY_MS = 200;

// Colors procedure/function names and variables in PlantUML editors with exact colors.
export class Colorizer extends vscode.Disposable {
    private _disposables: vscode.Disposable[] = [];
    private _types = new Map<string, vscode.TextEditorDecorationType>();
    private _timers = new Map<string, ReturnType<typeof setTimeout>>();

    constructor() {
        super(() => this.dispose());
        this._disposables.push(
            vscode.window.onDidChangeVisibleTextEditors(() => this.colorVisible()),
            // A language mode change reopens the document: recolor (or clear) its editors.
            vscode.workspace.onDidOpenTextDocument(d => vscode.window.visibleTextEditors
                .filter(e => e.document === d)
                .forEach(e => this.color(e))),
            vscode.workspace.onDidChangeTextDocument(e => this.schedule(e.document)),
            vscode.workspace.onDidChangeConfiguration(e => {
                if (!e.affectsConfiguration('plantuml.coloration')) return;
                this.disposeTypes();
                this.colorVisible();
            }),
        );
        this.colorVisible();
    }

    dispose() {
        this._timers.forEach(t => clearTimeout(t));
        this._timers.clear();
        this.disposeTypes();
        this._disposables.forEach(d => d.dispose());
        this._disposables = [];
    }

    private disposeTypes() {
        this._types.forEach(t => t.dispose());
        this._types.clear();
    }

    private schedule(document: vscode.TextDocument) {
        if (document.languageId !== languageid) return;
        const key = document.uri.toString();
        const pending = this._timers.get(key);
        if (pending) clearTimeout(pending);
        this._timers.set(key, setTimeout(() => {
            this._timers.delete(key);
            vscode.window.visibleTextEditors
                .filter(e => e.document === document)
                .forEach(e => this.color(e));
        }, DELAY_MS));
    }

    private colorVisible() {
        vscode.window.visibleTextEditors.forEach(e => this.color(e));
    }

    private typeFor(color: string): vscode.TextEditorDecorationType {
        let type = this._types.get(color);
        if (!type) {
            // ClosedClosed: text typed at the edge of a name does not inherit its color.
            type = vscode.window.createTextEditorDecorationType({
                color, rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
            });
            this._types.set(color, type);
        }
        return type;
    }

    private color(editor: vscode.TextEditor) {
        const document = editor.document;
        if (document.languageId !== languageid) {
            // Clear colors left from when this editor was PlantUML (language mode changed).
            this._types.forEach(type => editor.setDecorations(type, []));
            return;
        }
        const conf = vscode.workspace.getConfiguration('plantuml', document.uri);
        const byColor = new Map<string, vscode.Range[]>();
        if (conf.get<boolean>('coloration.enabled', true)) {
            const rawRules = conf.get<unknown>('coloration.nameRules', DEFAULT_NAME_RULES);
            const variableColor = conf.get<unknown>('coloration.variableColor', DEFAULT_VARIABLE_COLOR);
            const rawDefault = conf.get<unknown>('coloration.defaultColor', DEFAULT_PROCEDURE_COLOR);
            const defaultColor = rawDefault === '' ? undefined : isColor(rawDefault) ? rawDefault : DEFAULT_PROCEDURE_COLOR;
            try {
                const ranges = colorRanges(document.uri.fsPath, document.getText(), createFileSource(),
                    sanitizeRules(rawRules), isColor(variableColor) ? variableColor : DEFAULT_VARIABLE_COLOR, defaultColor);
                for (const r of ranges) {
                    if (!byColor.has(r.color)) byColor.set(r.color, []);
                    byColor.get(r.color)!.push(new vscode.Range(r.line, r.start, r.line, r.end));
                }
            } catch (e) {
                console.error('PlantUML coloration failed', e);
            }
        }
        byColor.forEach((_, color) => this.typeFor(color));
        this._types.forEach((type, color) => editor.setDecorations(type, byColor.get(color) || []));
    }
}
