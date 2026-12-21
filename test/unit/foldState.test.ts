import * as assert from 'assert';
import { parseFrames } from '../../src/plantuml/fold/frames';
import { FoldState } from '../../src/plantuml/fold/foldState';

suite('foldState', () => {
    const frames = (t: string) => parseFrames(t);
    const three = 'loop 3 fois\nend\nloop 3 fois\nend\nloop 3 fois\nend';
    test('toggle and unchanged text keeps ids', () => {
        const s = new FoldState(); s.toggle(1);
        assert.strictEqual(s.remap(frames(three), frames(three)), false);
        assert.deepStrictEqual([...s.ids], [1]);
    });
    test('toggle twice unfolds, clear empties', () => {
        const s = new FoldState(); s.toggle(1); s.toggle(1);
        assert.strictEqual(s.size, 0);
        s.toggle(2); s.clear();
        assert.strictEqual(s.size, 0);
    });
    test('frame added above: fold follows its frame', () => {
        const s = new FoldState(); s.toggle(0);
        const t2 = 'opt nouveau\nend\nloop A\nend';
        assert.strictEqual(s.remap(frames('loop A\nend'), frames(t2)), false);
        assert.deepStrictEqual([...s.ids], [1]);
    });
    test('same-label siblings: ambiguous alignment drops the fold instead of moving it', () => {
        const s = new FoldState(); s.toggle(1);
        const dropped = s.remap(frames(three), frames(three.replace(/\nend$/, '\nend\nloop 3 fois\nend')));
        assert.strictEqual(dropped, true);
        assert.deepStrictEqual([...s.ids], []);
    });
    test('removed frame drops its fold, others follow', () => {
        const s = new FoldState(); s.toggle(0); s.toggle(1);
        const dropped = s.remap(frames('loop A\nend\nopt B\nend'), frames('opt B\nend'));
        assert.strictEqual(dropped, true);
        assert.deepStrictEqual([...s.ids], [0]);
    });
    const seq = (s: string) => frames(s.split('').map(c => `loop ${c}\nend`).join('\n'));
    const remapOne = (o: string, n: string, id: number) => {
        const s = new FoldState(); s.toggle(id); s.remap(seq(o), seq(n)); return [...s.ids];
    };
    test('ambiguous alignments drop the fold', () => {
        assert.deepStrictEqual(remapOne('aaa', 'baa', 1), []);
        assert.deepStrictEqual(remapOne('aaa', 'aab', 1), []);
        assert.deepStrictEqual(remapOne('baaa', 'bbbaa', 2), []);
    });
    test('unambiguous alignment keeps the fold', () => {
        assert.deepStrictEqual(remapOne('abc', 'xabc', 2), [3]);
    });
    test('snapshot / restore', () => {
        const s = new FoldState(); s.toggle(2); const snap = s.snapshot(); s.toggle(4);
        s.restore(snap); assert.deepStrictEqual([...s.ids], [2]);
    });
});
