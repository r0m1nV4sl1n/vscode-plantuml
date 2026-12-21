import { Frame } from './frames';

export interface SvgText { text: string; x: number; y: number; width: number; height: number; bold: boolean; header?: number; }
export interface HeaderArea { frameId: number; x: number; y: number; width: number; height: number; }

const ENTITIES: { [name: string]: string } = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s: string): string {
    return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
        if (hex) return String.fromCodePoint(parseInt(hex, 16));
        if (dec) return String.fromCodePoint(parseInt(dec, 10));
        return ENTITIES[name] ?? all;
    });
}

function attr(tag: string, name: string): string | undefined {
    const m = new RegExp('\\s' + name + '="([^"]*)"').exec(tag);
    return m ? m[1] : undefined;
}

/** Valeur de data-diagram-type de la racine `<svg>`. */
export function diagramType(svg: string): string | undefined {
    const root = /<svg\b[^>]*>/.exec(svg);
    return root ? attr(root[0], 'data-diagram-type') : undefined;
}

/**
 * Textes du SVG dans l'ordre du document ; `y` est le haut du texte (ligne de base - font-size).
 * `header` identifie les textes qui forment un en-tête de cadre structurel (même valeur pour un même en-tête) :
 * - cadre : onglet (`<path>` dont la boîte touche le coin haut-gauche du `<rect>` qui le suit, sans condition de couleur), puis le mot-clé gras, puis le label gras
 *   (en un ou plusieurs textes) sur la même ligne de base, à droite du mot-clé ;
 * - else : trait pointillé horizontal aux bords d'un rectangle de cadre, suivi immédiatement du label gras.
 * Les autres textes gras (messages, notes, numéros autonumber) n'ont pas de `header`.
 */
export function svgTexts(svg: string): SvgText[] {
    const result: SvgText[] = [];
    const frameRects: { x1: number; x2: number }[] = [];
    const reg = /<(path|rect|line|polygon|text)\b([^>]*?)\/?>(?:([^<]*)<\/text>)?/g;
    let m: RegExpExecArray | null;
    let nextId = 0;
    // Position attendue du prochain texte d'en-tête, d'après l'élément précédent.
    let pending: 'tab' | 'rect' | 'else' | undefined;
    let tab: { x1: number; x2: number; y1: number; y2: number } | undefined;
    let elseX = 0;
    let current: { id: number; baseline: number; size: number; end: number; isElse: boolean } | undefined;
    while ((m = reg.exec(svg))) {
        const tag = m[2];
        if (m[1] !== 'text') {
            const label = current;
            current = undefined;
            if (m[1] === 'path') {
                // Onglet candidat : boîte englobante des points M/L du tracé (indépendant des couleurs).
                const pts: number[][] = [];
                const pr = /[ML]\s*(-?[\d.]+)[ ,]\s*(-?[\d.]+)/g;
                let pm: RegExpExecArray | null;
                const d = attr(tag, 'd') ?? '';
                while ((pm = pr.exec(d))) pts.push([parseFloat(pm[1]), parseFloat(pm[2])]);
                // An icon inside a header label (`[<&x> param1 KO]`): the label goes on after it.
                if (label && pts.length && pts.every(q => q[0] >= label.end - label.size && q[0] <= label.end + 2 * label.size &&
                    q[1] >= label.baseline - label.size - 1 && q[1] <= label.baseline + 2)) {
                    current = label;
                    continue;
                }
                // An icon (`<&layers>`) drawn inside the header tab, before the title: keep waiting for the title.
                if (pending === 'tab' && tab && pts.length && pts.every(q =>
                    q[0] >= tab!.x1 - 0.6 && q[0] <= tab!.x2 + 0.6 && q[1] >= tab!.y1 - 0.6 && q[1] <= tab!.y2 + 0.6)) continue;
                tab = pts.length >= 4 ? {
                    x1: Math.min(...pts.map(q => q[0])), x2: Math.max(...pts.map(q => q[0])),
                    y1: Math.min(...pts.map(q => q[1])), y2: Math.max(...pts.map(q => q[1])),
                } : undefined;
                pending = tab ? 'rect' : undefined;
                continue;
            }
            if (m[1] === 'rect' && pending === 'rect' && tab) {
                const x = parseFloat(attr(tag, 'x') ?? ''), y = parseFloat(attr(tag, 'y') ?? '');
                const w = parseFloat(attr(tag, 'width') ?? '');
                // L'onglet touche le coin haut-gauche du rectangle du cadre et est plus étroit que lui.
                if (Math.abs(x - tab.x1) < 0.6 && Math.abs(y - tab.y1) < 0.6 && tab.x2 <= x + w + 0.6) {
                    frameRects.push({ x1: x, x2: x + w });
                    pending = 'tab';
                    continue;
                }
            }
            pending = undefined;
            if (m[1] === 'line' && /stroke-dasharray/.test(tag)) {
                const x1 = parseFloat(attr(tag, 'x1') ?? ''), x2 = parseFloat(attr(tag, 'x2') ?? '');
                const y1 = parseFloat(attr(tag, 'y1') ?? ''), y2 = parseFloat(attr(tag, 'y2') ?? '');
                if (y1 === y2 && frameRects.some(r => Math.abs(r.x1 - x1) < 0.6 && Math.abs(r.x2 - x2) < 0.6)) {
                    pending = 'else';
                    elseX = x1;
                }
            }
            continue;
        }
        const text = decode(m[3] ?? '');
        const size = parseFloat(attr(tag, 'font-size') ?? '') || 14;
        const x = parseFloat(attr(tag, 'x') ?? '');
        const base = parseFloat(attr(tag, 'y') ?? '');
        if (isNaN(x) || isNaN(base)) { pending = undefined; current = undefined; continue; }
        const length = parseFloat(attr(tag, 'textLength') ?? '');
        const weight = attr(tag, 'font-weight');
        const bold = weight === 'bold' || (weight !== undefined && parseInt(weight, 10) >= 600);
        const width = isNaN(length) ? text.length * size * 0.6 : length;
        const entry: SvgText = { text, x, y: base - size, height: size, width, bold };
        if (bold) {
            if (pending === 'tab' && tab && x >= tab.x1 - 0.6 && x <= tab.x2 && base >= tab.y1 && base <= tab.y2 + 0.6) {
                current = { id: nextId++, baseline: base, size, end: x + width, isElse: false };
                entry.header = current.id;
            } else if (pending === 'else' && Math.abs(x - elseX) < 15) {
                current = { id: nextId++, baseline: base, size, end: x + width, isElse: true };
                entry.header = current.id;
            } else if (current && Math.abs(base - current.baseline) < 3 && x >= current.end - current.size) {
                // Suite du label (en un ou plusieurs textes) sur la même ligne de base, à droite ; la largeur estimée sans textLength est large.
                entry.header = current.id;
                current.end = x + width;
            } else current = undefined;
        } else current = undefined;
        pending = undefined;
        result.push(entry);
    }
    return result;
}

const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();

// Texte d'en-tête attendu (sans espaces ni casse) ; '' si le cadre n'a aucun texte (`else` sans label).
function expectedText(f: Frame): string {
    const label = f.label.trim();
    switch (f.kind) {
        case 'else': return label ? `[${label}]` : '';
        case 'group': return label.startsWith('[') ? `group${label}` : label || 'group';
        default: return label ? `${f.kind}[${label}]` : f.kind;
    }
}

// Creole, icons, colours or links in a label are drawn as several texts or shapes: only the keyword can be compared.
const MARKUP_REG = /<|\[\[|\*\*|\/\/|""|__|--|~~|\\n/;

function headerMatches(found: string, f: Frame): boolean {
    if (!MARKUP_REG.test(f.label)) return found === squash(expectedText(f));
    const prefix = f.kind === 'else' ? '[' : f.kind === 'group' ? '' : f.kind;
    return found.startsWith(prefix);
}

/**
 * Associe, un pour un et dans l'ordre, chaque cadre attendu aux en-têtes structurels du SVG
 * (textes ayant un `header`, voir svgTexts) ; aucun candidat n'est sauté. Les cadres sans texte
 * (`else` sans label) n'ont pas de zone. Renvoie undefined au moindre écart (texte différent,
 * nombre d'en-têtes différent) : jamais d'association approximative.
 */
export function matchHeaders(texts: SvgText[], expected: Frame[]): HeaderArea[] | undefined {
    const candidates: SvgText[][] = [];
    for (const t of texts) {
        if (t.header === undefined) continue;
        const last = candidates[candidates.length - 1];
        if (last && last[0].header === t.header) last.push(t);
        else candidates.push([t]);
    }
    const frames = expected.filter(f => expectedText(f));
    if (frames.length !== candidates.length) return undefined;
    const areas: HeaderArea[] = [];
    for (let k = 0; k < frames.length; k++) {
        const found = candidates[k];
        if (!headerMatches(squash(found.map(t => t.text).join('')), frames[k])) return undefined;
        const x1 = Math.min(...found.map(t => t.x));
        const y1 = Math.min(...found.map(t => t.y));
        const x2 = Math.max(...found.map(t => t.x + t.width));
        const y2 = Math.max(...found.map(t => t.y + t.height));
        areas.push({ frameId: frames[k].id, x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
    }
    return areas;
}

/** Éléments `<area>` cliquables des en-têtes ; les cadres non réductibles n'ont pas de zone. */
export function areasHtml(areas: HeaderArea[], folded: ReadonlySet<number>, labels: { collapse: string; expand: string }, foldable: (id: number) => boolean): string {
    return areas.filter(a => foldable(a.frameId)).map(a => {
        const coords = [a.x, a.y, a.x + a.width, a.y + a.height].map(Math.round).join(',');
        const title = folded.has(a.frameId) ? labels.expand : labels.collapse;
        return `<area shape="rect" coords="${coords}" href="#" data-fold="${a.frameId}" title="${title}">`;
    }).join('\n');
}
