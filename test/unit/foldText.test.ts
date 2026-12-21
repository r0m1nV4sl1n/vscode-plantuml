import * as assert from 'assert';
import { foldText } from '../../src/plantuml/fold/foldText';
import { parseFrames } from '../../src/plantuml/fold/frames';

const T = '@startuml\nautonumber 10 5\nA -> B : un\nloop L\nA -> C : deux\nend\nA -> B : trois\n@enduml';

suite('foldText', () => {
    test('folded loop keeps header, declares hidden-first participant, restarts numbering', () => {
        const r = foldText(T, parseFrames(T), new Set([0]));
        assert.strictEqual(r.text, '@startuml\nautonumber 10 5\nA -> B : un\nloop L\nparticipant C\nhnote over A, C : ...\nautonumber 20 5\nend\nA -> B : trois\n@enduml');
    });
    test('nothing folded returns the text unchanged with all frames visible', () => {
        const f = parseFrames(T);
        assert.deepStrictEqual(foldText(T, f, new Set()), { text: T, visible: f });
    });
    test('children of a folded frame are not visible; folded child inside stays in the set', () => {
        const t = 'loop A\nopt B\nx -> y\nend\nend';
        const r = foldText(t, parseFrames(t), new Set([0, 1]));
        assert.deepStrictEqual(r.visible.map(f => f.id), [0]);
    });
    test('alt folds only its first branch, its else branches stay open', () => {
        const t = 'alt ok\nA -> B : y\nelse ko\nA -> B : z\nelse autre\nA -> B : w\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text,
            'alt ok\nparticipant A\nparticipant B\nhnote over A, B : ...\nelse ko\nA -> B : z\nelse autre\nA -> B : w\nend');
        assert.strictEqual(foldText(t, parseFrames(t), new Set([1])).text,
            'alt ok\nA -> B : y\nelse ko\nhnote over A, B : ...\nelse autre\nA -> B : w\nend');
    });

    test('else folds only its branch', () => {
        const t = 'alt ok\nA -> B : y\nelse ko\nA -> B : z\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([1])).text, 'alt ok\nA -> B : y\nelse ko\nhnote over A, B : ...\nend');
    });
    test('frame with newpage is never folded', () => {
        const t = 'loop A\nx -> y\nnewpage\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text, t);
    });
    test('explicit declaration inside hidden content is kept verbatim', () => {
        const t = 'opt O\ndatabase "Base" as DB\nA -> DB : q\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text, 'opt O\ndatabase "Base" as DB\nparticipant A\nhnote over DB, A : ...\nend');
    });
    test('participants declared in a box count as seen: no re-declaration outside the box', () => {
        const t = 'box "Grp"\nactor B\ndatabase C\nend box\nparticipant A\nloop L\nA -> B : x\nB -> C : y\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text,
            'box "Grp"\nactor B\ndatabase C\nend box\nparticipant A\nloop L\nhnote over B, A : ...\nend');
    });
    test('participants named only by a hidden note header are declared', () => {
        const t = 'participant A\nloop L\nnote over Z : z\nnote left of Y\nmulti\nend note\nrnote right of "W w" #red : w\nnote over A, V : av\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text,
            'participant A\nloop L\nparticipant Z\nparticipant Y\nparticipant "W w"\nparticipant V\nhnote over A, V : ...\nend');
    });
    test('a note before the frame creates its participant: not re-declared', () => {
        const t = 'note over Z : z\nloop L\nA -> Z : x\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text, 'note over Z : z\nloop L\nparticipant A\nhnote over Z, A : ...\nend');
    });
    test('hidden content becomes a note over its lifelines only; style blocks are kept', () => {
        const t = 'participant A\nparticipant B\nparticipant C\ngroup g\n<style>\ngroup { LineThickness 2 }\n</style>\nnote over C : c\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text,
            'participant A\nparticipant B\nparticipant C\ngroup g\n<style>\ngroup { LineThickness 2 }\n</style>\nhnote over C : ...\nend');
    });

    test('hidden content without participants keeps the delay line', () => {
        const t = 'loop L\n... attente ...\nend';
        assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text, 'loop L\n... contenu masqué ...\nend');
    });
});
