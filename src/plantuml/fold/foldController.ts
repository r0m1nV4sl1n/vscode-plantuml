// Réduction des cadres de séquence dans l'aperçu : état des réductions, diagramme à rendre et zones cliquables.

import { Diagram } from '../diagram/diagram';
import { localize } from '../common';
import { Frame, parseFrames } from './frames';
import { foldText } from './foldText';
import { FoldState } from './foldState';
import { finalPageCount, pageAreas } from './foldPages';

export class FoldController {
    state = new FoldState();
    /** Cadres du dernier `-preproc` réussi. */
    frames: Frame[] | undefined;
    /** Réductions avant la dernière bascule (undefined si le rendu vient d'une frappe). */
    lastToggle: number[] | undefined;
    /** Nombre de pages du dernier texte final. */
    private pageCount = 0;

    /** Oublie tout : changement de diagramme, fermeture de l'aperçu. */
    reset(): void {
        this.state.clear();
        this.frames = undefined;
        this.lastToggle = undefined;
        this.pageCount = 0;
    }

    /** Un cadre peut être réduit : connu, sans `newpage`, avec un contenu. */
    foldable(id: number): boolean {
        const f = this.frames?.find(x => x.id === id);
        return !!f && !f.hasNewpage && f.bodyEnd >= f.bodyStart;
    }

    /** Nouveau texte final : relève ses cadres et y rattache les réductions existantes. */
    setFinal(final: string): void {
        const frames = parseFrames(final);
        if (this.frames) this.state.remap(this.frames, frames);
        else if (this.state.size) this.state.clear();
        this.frames = frames;
        this.pageCount = finalPageCount(final);
    }

    /**
     * Diagramme à rendre : `diagram` lui-même si aucune réduction ; sinon un Diagram du texte réduit.
     * `final` doit avoir été passé à setFinal ; `visible` est undefined sans texte final.
     */
    diagramToRender(diagram: Diagram, final: string | undefined): { diagram: Diagram; visible: Frame[] | undefined } {
        if (final === undefined || !this.frames) return { diagram, visible: undefined };
        const folded = foldText(final, this.frames, this.state.ids);
        if (folded.text === final) return { diagram, visible: folded.visible };
        const result = new Diagram(folded.text, diagram.document, diagram.start, diagram.end);
        // Same rule as setFinal: a `newpage` in a note or a comment is not a page.
        result.pageCount = finalPageCount(folded.text);
        return { diagram: result, visible: folded.visible };
    }

    /** Zones à ajouter à la map de chaque page (une chaîne par page, '' si rien). */
    pageAreas(svgPages: string[], visible: Frame[]): string[] {
        return pageAreas(svgPages, visible, this.pageCount, this.state.ids,
            { collapse: localize(58, null), expand: localize(59, null) }, id => this.foldable(id));
    }
}
