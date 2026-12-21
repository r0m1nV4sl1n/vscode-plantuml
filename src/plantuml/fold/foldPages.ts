// Zones cliquables par page de l'aperçu et insertion dans les maps HTML.
// Module pur (aucune dépendance à vscode) : la partie testable de foldController.

import { Frame, sequenceCodeLines } from './frames';
import { areasHtml, diagramType, matchHeaders, svgTexts } from './svgHeaders';

const NEWPAGE_REG = /^\s*newpage\b/i;

/** Nombre de pages du texte final : un `newpage` de code (hors commentaire, note…) ouvre une page. */
export function finalPageCount(text: string): number {
    const lines = text.split(/\r\n|\r|\n/);
    const code = sequenceCodeLines(text);
    return 1 + lines.filter((l, i) => code[i] && NEWPAGE_REG.test(l)).length;
}

export interface AreaLabels { collapse: string; expand: string; }

/**
 * Zones `<area>` de chaque page SVG ('' si aucune). Aucune zone :
 * - si le nombre de pages rendues diffère de celui du texte final (pages impossibles à rattacher) ;
 * - sur une page qui n'est pas un diagramme de séquence ;
 * - sur une page dont les en-têtes ne correspondent pas exactement aux cadres attendus.
 */
export function pageAreas(
    svgPages: string[], visible: Frame[], pageCount: number,
    folded: ReadonlySet<number>, labels: AreaLabels, foldable: (id: number) => boolean,
): string[] {
    if (svgPages.length !== pageCount) return svgPages.map(() => '');
    return svgPages.map((svg, page) => {
        if (diagramType(svg) !== 'SEQUENCE') return '';
        const areas = matchHeaders(svgTexts(svg), visible.filter(f => f.page === page));
        return areas ? areasHtml(areas, folded, labels, foldable) : '';
    });
}

/**
 * Ajoute des zones au début d'une map HTML (`<map></map>` ou map de liens de PlantUML) ; sans `<map …>` fermée par `</map>`, rien n'est ajouté.
 * Au début : le navigateur prend la première zone qui contient le clic, et une zone de lien PlantUML peut couvrir tout le diagramme.
 */
export function injectAreas(map: string, areas: string): string {
    if (!areas) return map;
    const open = /<map\b[^>]*>/.exec(map);
    if (!open || map.indexOf('</map>', open.index) < 0) return map;
    const start = open.index + open[0].length;
    return map.slice(0, start) + areas + map.slice(start);
}
