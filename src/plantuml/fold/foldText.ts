// Réduction du texte final d'un diagramme de séquence : les cadres choisis sont remplacés par un marqueur,
// en gardant leurs en-têtes, tous les participants (même ordre) et la numérotation d'origine.
// Module pur (aucune dépendance à vscode ni au système de fichiers).

import { Frame, sequenceCodeLines } from './frames';
import {
    applyNumbering, declaredParticipant, INITIAL_NUMBERING, messageParticipants, noteParticipants, numberingDirective, NumberingState,
} from './sequence';

export const HIDDEN_LINE = '... contenu masqué ...';

export interface FoldResult {
    /** Texte réduit. */
    text: string;
    /** Cadres dont l'en-tête reste dessiné (ids d'origine). */
    visible: Frame[];
}

const participantLine = (name: string) => /^[^\s"\[\]:]+$/.test(name) ? `participant ${name}` : `participant "${name}"`;

const quoted = (name: string) => /^[^\s"\[\],:]+$/.test(name) ? name : `"${name}"`;

// A note over the hidden lifelines keeps the folded frame on them; a `...` delay would span the whole diagram.
function hiddenLine(names: string[], column: Map<string, number>): string {
    const cols = names.filter(n => column.has(n)).sort((a, b) => column.get(a)! - column.get(b)!);
    if (!cols.length) return HIDDEN_LINE;
    const first = cols[0], last = cols[cols.length - 1];
    return `hnote over ${quoted(first)}${last !== first ? ', ' + quoted(last) : ''} : ...`;
}

export function foldText(text: string, frames: Frame[], folded: ReadonlySet<number>): FoldResult {
    // Cadres réellement réduits : ni avec newpage, ni sans corps, ni contenus dans un cadre déjà réduit.
    const reduced: Frame[] = [];
    const visible: Frame[] = [];
    for (const f of [...frames].sort((a, b) => a.headerLine - b.headerLine)) {
        const inside = reduced.some(r => f.headerLine >= r.bodyStart && f.headerLine <= r.bodyEnd);
        if (inside) { continue; }
        visible.push(f);
        if (folded.has(f.id) && !f.hasNewpage && f.bodyEnd >= f.bodyStart) { reduced.push(f); }
    }
    if (!reduced.length) { return { text, visible: frames }; }

    const eol = /\r\n/.test(text) ? '\r\n' : /\n/.test(text) ? '\n' : /\r/.test(text) ? '\r' : '\n';
    const lines = text.split(/\r\n|\r|\n/);
    const code = sequenceCodeLines(text);
    const byStart = new Map(reduced.map(f => [f.bodyStart, f]));
    const out: string[] = [];
    const seen = new Set<string>();
    let state: NumberingState = INITIAL_NUMBERING;
    const namesOf = (i: number) => {
        const declared = declaredParticipant(lines[i]);
        return declared !== undefined ? [declared] : messageParticipants(lines[i]) ?? noteParticipants(lines[i]) ?? [];
    };
    // Column order = order of first appearance (shortcut: ignores `order` and box regrouping, upgrade if they are used).
    const column = new Map<string, number>();
    lines.forEach((_, i) => { if (code[i]) namesOf(i).forEach(n => { if (!column.has(n)) column.set(n, column.size); }); });

    // Parcourt une ligne : met à jour la numérotation et les participants vus ; renvoie les déclarations à émettre si `hidden`.
    const scan = (i: number, hidden: boolean): string[] => {
        if (!code[i]) { return []; }
        const emitted: string[] = [];
        const declared = declaredParticipant(lines[i]);
        if (declared !== undefined) {
            seen.add(declared);
            if (hidden) { emitted.push(lines[i]); }
        } else {
            for (const name of messageParticipants(lines[i]) ?? noteParticipants(lines[i]) ?? []) {
                if (seen.has(name)) { continue; }
                seen.add(name);
                if (hidden) { emitted.push(participantLine(name)); }
            }
        }
        state = applyNumbering(state, lines[i]);
        return emitted;
    };

    for (let i = 0; i < lines.length; i++) {
        const frame = byStart.get(i);
        if (!frame) {
            scan(i, false);
            out.push(lines[i]);
            continue;
        }
        const before = state;
        const involved: string[] = [];
        let inStyle = false;
        for (; i <= frame.bodyEnd; i++) {
            // Style rules stay: they also apply after the folded frame.
            if (/<style>/i.test(lines[i])) inStyle = true;
            if (inStyle) out.push(lines[i]);
            if (/<\/style>/i.test(lines[i])) inStyle = false;
            out.push(...scan(i, true));
            if (code[i]) involved.push(...namesOf(i));
        }
        i--;
        out.push(hiddenLine(involved, column));
        if (state.active || JSON.stringify(state) !== JSON.stringify(before)) {
            const directive = numberingDirective(state);
            if (directive) { out.push(...directive.split('\n')); }
        }
    }
    return { text: out.join(eol), visible };
}
