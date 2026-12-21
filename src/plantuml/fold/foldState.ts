import { Frame } from './frames';

export function frameKey(f: Frame): string {
    return [...f.path, `${f.kind}:${f.label}`].join('\u0000');
}

/** lcs[i][j] = LCS length of a[i..] and b[j..] (suffix) or of a[..i] and b[..j] (prefix). */
function lcsTable(a: string[], b: string[], suffix: boolean): number[][] {
    const n = a.length, m = b.length;
    const t: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    if (suffix) {
        for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
            t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
        }
    } else {
        for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
            t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
        }
    }
    return t;
}

/** Old index -> new index, only for old frames that every maximal alignment pairs with the same new frame. */
function certainPairs(a: string[], b: string[]): Map<number, number> {
    const pre = lcsTable(a, b, false), suf = lcsTable(a, b, true);
    const total = suf[0][0];
    const pairs = new Map<number, number>();
    for (let i = 0; i < a.length; i++) {
        const js: number[] = [];
        for (let j = 0; j < b.length; j++) {
            if (a[i] === b[j] && pre[i][j] + 1 + suf[i + 1][j + 1] === total) js.push(j);
        }
        if (js.length !== 1) continue;
        let skippable = false;
        for (let j = 0; j <= b.length && !skippable; j++) skippable = pre[i][j] + suf[i + 1][j] === total;
        if (!skippable) pairs.set(i, js[0]);
    }
    return pairs;
}

export class FoldState {
    private folded = new Set<number>();

    get ids(): ReadonlySet<number> { return this.folded; }
    get size(): number { return this.folded.size; }

    toggle(id: number): void {
        if (!this.folded.delete(id)) this.folded.add(id);
    }

    clear(): void { this.folded.clear(); }

    /** Re-aligns ids on a new frame list; keeps only folds whose frame is matched unambiguously. Returns true if a fold was dropped. */
    remap(oldFrames: Frame[], newFrames: Frame[]): boolean {
        const a = oldFrames.map(frameKey), b = newFrames.map(frameKey);
        if (a.length === b.length && a.every((k, i) => k === b[i])) return false;
        const pairs = certainPairs(a, b);
        const next = new Set<number>();
        let dropped = false;
        for (const id of this.folded) {
            const i = oldFrames.findIndex(f => f.id === id);
            const j = i < 0 ? undefined : pairs.get(i);
            if (j !== undefined) next.add(newFrames[j].id);
            else dropped = true;
        }
        this.folded = next;
        return dropped;
    }

    snapshot(): number[] { return [...this.folded]; }
    restore(ids: number[]): void { this.folded = new Set(ids); }
}
