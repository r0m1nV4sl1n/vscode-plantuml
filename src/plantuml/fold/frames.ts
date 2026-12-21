import { codeLines } from '../navigation/parser';

export type FrameKind = 'loop' | 'alt' | 'else' | 'opt' | 'par' | 'break' | 'critical' | 'group';

export interface Frame {
    id: number;
    kind: FrameKind;
    label: string;
    headerLine: number;
    bodyStart: number;
    bodyEnd: number;
    endLine: number;
    parent?: number;
    path: string[];
    page: number;
    hasNewpage: boolean;
}

const HEADER_REG = /^\s*(loop|alt|opt|par|break|critical|group)\b(.*)$/i;
const ELSE_REG = /^\s*else\b(.*)$/i;
const END_REG = /^\s*end(\s+(group|loop|alt|opt|par|break|critical))?\s*$/i;
const NEWPAGE_REG = /^\s*newpage\b/i;

// Multi-line blocks whose content must be ignored: [opening, closing].
// `box … end box` is code: its participant declarations must be seen, and none of its lines looks like a frame.
const IGNORED_BLOCKS: [RegExp, RegExp][] = [
    [/^\s*[hr]?note\b[^:]*$/i, /^\s*end\s*[hr]?note\s*$/i],
    [/^\s*ref\s+over\b[^:]*$/i, /^\s*end\s*ref\s*$/i],
    [/^\s*legend\b/i, /^\s*end\s*legend\s*$/i],
    // Style rules (`group { … }`, `note { … }`) are not diagram code.
    [/^\s*<style>(?!.*<\/style>)/i, /<\/style>/i],
];

// A keyword glued to what follows (`alt-svc`, `par->X`) or followed by an arrow token
// (`par -> X`, `group --> y`) starts a message, not a frame.
const ARROW_REG = /->|<-|-\\|-\/|-\[|=>/;
function isMessage(rest: string): boolean {
    return /^\S/.test(rest) || ARROW_REG.test(rest.trim().split(/\s+/)[0]);
}

/** Pour chaque ligne : vrai si c'est du code hors commentaire et hors bloc ignoré (note/ref/legend) ; la ligne d'ouverture d'un bloc compte comme code (elle nomme les participants d'une note), pas son contenu ni sa fermeture. */
export function sequenceCodeLines(text: string): boolean[] {
    const lines = text.split(/\r\n|\r|\n/);
    const code = codeLines(text);
    const result: boolean[] = [];
    let closing: RegExp | undefined;
    let continued = false;
    for (let i = 0; i < lines.length; i++) {
        result.push(false);
        if (!code[i]) continue;
        const line = lines[i];
        // A line ending with an odd number of `\` goes on on the next line (PlantUML joins them): `end` or `alt` there is text.
        const wasContinued = continued;
        continued = /(^|[^\\])(\\\\)*\\$/.test(line);
        if (wasContinued) continue;
        if (closing) {
            if (closing.test(line)) closing = undefined;
            continue;
        }
        const bare = line.replace(/\[\[.*?\]\]/g, '');
        const block = IGNORED_BLOCKS.find(b => b[0].test(bare));
        if (block) { closing = block[1]; }
        result[i] = true;
    }
    return result;
}

const key = (f: Frame) => `${f.kind}:${f.label}`;

// Finds the sequence-diagram frames (loop/alt/else/opt/par/break/critical/group) of a text.
export function parseFrames(text: string): Frame[] {
    const lines = text.split(/\r\n|\r|\n/);
    const code = sequenceCodeLines(text);
    const frames: Frame[] = [];
    const newpages: number[] = [];
    // Open frames; for alt/critical, `branch` is the else currently open.
    const stack: { frame: Frame; branch?: Frame }[] = [];
    let page = 0;

    const newFrame = (kind: FrameKind, label: string, line: number, parent?: Frame): Frame => {
        const frame: Frame = {
            id: frames.length, kind, label, headerLine: line, bodyStart: line + 1, bodyEnd: line,
            endLine: line, parent: parent ? parent.id : undefined,
            path: parent ? [...parent.path, key(parent)] : [], page, hasNewpage: false,
        };
        frames.push(frame);
        return frame;
    };

    for (let i = 0; i < lines.length; i++) {
        if (!code[i]) continue;
        const line = lines[i];
        if (NEWPAGE_REG.test(line)) { newpages.push(i); page++; continue; }

        const top = stack[stack.length - 1];
        let m: RegExpExecArray | null;
        if ((m = HEADER_REG.exec(line)) && !isMessage(m[2])) {
            const frame = newFrame(m[1].toLowerCase() as FrameKind, m[2].trim(), i, top && (top.branch || top.frame));
            stack.push({ frame });
        } else if (top && (top.frame.kind === 'alt' || top.frame.kind === 'critical') && (m = ELSE_REG.exec(line))) {
            // The alt header folds only its first branch: the else branches stay open.
            if (top.branch) top.branch.bodyEnd = i - 1;
            else top.frame.bodyEnd = i - 1;
            top.branch = newFrame('else', m[1].trim(), i, top.frame);
        } else if (top && END_REG.test(line)) {
            stack.pop();
            if (!top.branch) top.frame.bodyEnd = i - 1;
            top.frame.endLine = i;
            if (top.branch) {
                top.branch.bodyEnd = i - 1;
                top.branch.endLine = i;
            }
        }
    }
    for (const f of frames) {
        f.hasNewpage = newpages.some(n => n >= f.bodyStart && n <= f.bodyEnd);
    }
    return frames;
}
