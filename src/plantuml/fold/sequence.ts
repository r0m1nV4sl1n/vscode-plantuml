// Lignes de séquence PlantUML : messages, déclarations de participants et état de `autonumber`.
// Module pur (aucune dépendance à vscode ni au système de fichiers).

const NAME = '"[^"]+"|[^\\s"\\[\\]:]+?';
const EXTREMITY = '[\\[\\]]';
// Les têtes `o` / `x` ne comptent que séparées du nom (`A o-> B`, `A ->x B`) : `Alex->Bob` et `A->xB` sont des noms (vérifié avec le jar).
const LEFT_HEAD = '(?:(?<=[\\s\\[\\]])[ox](?:<<?|\\\\{1,2}|/{1,2})?|<<?|\\\\{1,2}|/{1,2})';
const RIGHT_HEAD = '(?:(?:>>?|\\\\{1,2}|/{1,2})(?:[ox](?=\\s|$|:|\\]))?|[ox](?=\\s|$|:|\\]))';
const SHAFT = '-+(?:\\[[^\\]]*\\]-*)?';
// Une flèche porte au moins une tête (sinon `A - B` serait un message).
const ARROW = `(?:${LEFT_HEAD}${SHAFT}${RIGHT_HEAD}?|${SHAFT}${RIGHT_HEAD})`;
const TAIL = '(?:\\s*(?:\\+\\+|--|\\*\\*|!!))?(?:\\s+#\\w+)?\\s*(?::.*)?$';
const MESSAGE = new RegExp(`^(${EXTREMITY}|${NAME})\\s*${ARROW}\\s*(${EXTREMITY}|${NAME})${TAIL}`);
const MESSAGE_START = new RegExp(`^(?:${EXTREMITY}|${NAME})\\s*${ARROW}`);

function unquote(name: string): string {
    return name.startsWith('"') ? name.slice(1, -1) : name;
}

/** Participants d'un message (sans les extrémités `[` / `]`), guillemets retirés ; undefined si ce n'est pas un message. Les appelants doivent ignorer les corps de note / legend / title / ref. */
export function messageParticipants(line: string): string[] | undefined {
    const m = MESSAGE.exec(line.trim());
    if (!m || !MESSAGE_START.test(line.trim())) { return undefined; }
    const names = [m[1], m[2]].filter(n => !/^[\[\]]$/.test(n)).map(unquote);
    return names.length ? names : undefined;
}

const DECLARATION = /^(?:participant|actor|boundary|control|entity|database|collections|queue)\s+("[^"]+"|\S+)(?:\s+as\s+("[^"]+"|\S+))?/;

/** Code d'un participant déclaré : l'alias de `"Nom" as X`, sinon le nom (`actor Bob as "Robert"` reste `Bob`). */
export function declaredParticipant(line: string): string | undefined {
    const m = DECLARATION.exec(line.trim());
    if (!m) { return undefined; }
    if (m[1].startsWith('"') && m[2] && !m[2].startsWith('"')) { return m[2]; }
    return unquote(m[1]);
}

const NOTE = /^(?:[hr]?note\s+(?:over|left\s+of|right\s+of)|ref\s+over)\s+([^:]*)/i;

/** Participants nommés par un en-tête de note / ref (`note over A, B`, `note left of A #red : x`), guillemets retirés ; undefined sinon. */
export function noteParticipants(line: string): string[] | undefined {
    const m = NOTE.exec(line.replace(/\[\[.*?\]\]/g, '').trim());
    if (!m) { return undefined; }
    const names = m[1].split(',').map(n => unquote(n.replace(/#.*$/, '').trim())).filter(n => n);
    return names.length ? names : undefined;
}

export interface NumberingState {
    active: boolean;
    next: string;
    step: number;
    format?: string;
    /** Vrai après `autonumber stop` (distingue « arrêtée » de « jamais démarrée »). */
    stopped?: boolean;
}

export const INITIAL_NUMBERING: NumberingState = { active: false, next: '1', step: 1 };

function advance(next: string, step: number): string {
    const parts = next.split('.');
    parts[parts.length - 1] = String(Number(parts[parts.length - 1]) + step);
    return parts.join('.');
}

// `autonumber inc A` : incrémente le niveau A (B, C...) du prochain numéro et remet les niveaux inférieurs à 1.
function bumpLevel(next: string, letter: string): string {
    const parts = next.split('.');
    const level = letter.toUpperCase().charCodeAt(0) - 65;
    if (level >= parts.length) { return next; }
    parts[level] = String(Number(parts[level]) + 1);
    for (let i = level + 1; i < parts.length; i++) { parts[i] = '1'; }
    return parts.join('.');
}

function withStopped(state: NumberingState, stopped: boolean): NumberingState {
    const { stopped: _drop, ...rest } = state;
    return stopped ? { ...rest, stopped: true } : rest;
}

function applyDirective(state: NumberingState, args: string): NumberingState {
    const rest = args.trim();
    if (/^stop$/i.test(rest)) { return withStopped({ ...state, active: false }, true); }
    const inc = /^inc\s+([A-Za-z])$/i.exec(rest);
    if (inc) { return { ...state, next: bumpLevel(state.next, inc[1]) }; }
    // `resume [pas] ["format"]` : le prochain numéro est conservé, `resume N` change le pas (vérifié avec le jar).
    const resume = /^resume(?:\s+(\d+))?(?:\s+"([^"]*)")?$/i.exec(rest);
    if (resume) {
        const next = withStopped({ ...state, active: true }, false);
        if (resume[1] !== undefined) { next.step = Number(resume[1]); }
        if (resume[2] !== undefined) { next.format = resume[2]; }
        return next;
    }
    // `[départ] [pas] ["format"]` : tout ce qui n'est pas précisé revient à sa valeur par défaut.
    const start = /^(?:(\d+(?:\.\d+)*)(?:\s+(\d+))?)?(?:\s*"([^"]*)")?$/.exec(rest);
    if (!start) { return state; }
    const next: NumberingState = { active: true, next: start[1] ?? '1', step: start[2] ? Number(start[2]) : 1 };
    if (start[3] !== undefined) { next.format = start[3]; }
    return next;
}

/** Applique une ligne (directive `autonumber` ou message numéroté) à l'état. Les appelants doivent ignorer les corps de note / legend / title / ref. */
export function applyNumbering(state: NumberingState, line: string): NumberingState {
    const text = line.trim();
    const directive = /^autonumber(?:\s+(.*))?$/i.exec(text);
    if (directive) { return applyDirective(state, directive[1] ?? ''); }
    if (state.active && (messageParticipants(text) !== undefined || /^return(?:\s|$)/i.test(text))) {
        return { ...state, next: advance(state.next, state.step) };
    }
    return state;
}

/** Directive qui remet la numérotation à `state` (après un contenu masqué) ; '' si rien à émettre. */
export function numberingDirective(state: NumberingState): string {
    if (!state.active && !state.stopped) { return ''; }
    const isDefault = state.next === '1' && state.step === 1 && !state.format;
    if (state.stopped && isDefault) { return 'autonumber stop'; }
    let directive = `autonumber ${state.next}`;
    if (state.step !== 1) { directive += ` ${state.step}`; }
    if (state.format) { directive += ` "${state.format}"`; }
    return state.stopped ? `${directive}\nautonumber stop` : directive;
}
