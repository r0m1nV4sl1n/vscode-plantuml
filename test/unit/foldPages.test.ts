import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { parseFrames } from '../../src/plantuml/fold/frames';
import { foldText } from '../../src/plantuml/fold/foldText';
import { finalPageCount, injectAreas, pageAreas } from '../../src/plantuml/fold/foldPages';

const svg = fs.readFileSync(path.resolve(__dirname, '../../../test/testFixture/fold/autonumber.svg')).toString();
// Source of autonumber.svg (see svgHeaders.test.ts).
const src = '@startuml\nautonumber 10 5 "<b>[000]"\nA -> B : un\nloop L\nA -> B : deux\nend\nautonumber 25 5 "<b>[000]"\nA -> B : trois\n@enduml';
const labels = { collapse: 'Réduire', expand: 'Déplier' };
const all = () => true;

suite('foldPages', () => {
    test('page count of the final text ignores comments and notes', () => {
        assert.strictEqual(finalPageCount('A -> B\n'), 1);
        assert.strictEqual(finalPageCount('A -> B\nnewpage\nA -> B\n  NEWPAGE titre\nA -> B'), 3);
        assert.strictEqual(finalPageCount("' newpage\nnote over A\nnewpage\nend note\nA -> B"), 1);
    });
    test('areas of a matching sequence page', () => {
        const frames = parseFrames(src);
        const areas = pageAreas([svg], frames, 1, new Set([0]), labels, all);
        assert.strictEqual(areas.length, 1);
        assert.match(areas[0], /^<area shape="rect" coords="[\d,]+" href="#" data-fold="0" title="Déplier">$/);
    });
    test('page count mismatch: no area on any page', () => {
        assert.deepStrictEqual(pageAreas([svg], parseFrames(src), 2, new Set(), labels, all), ['']);
        assert.deepStrictEqual(pageAreas([svg, svg], parseFrames(src), 1, new Set(), labels, all), ['', '']);
    });
    test('expected frames are those of the page', () => {
        // The loop is on page 1 of the text: page 0 expects no frame and the SVG has one header.
        const frames = parseFrames('A -> B\nnewpage\n' + src);
        assert.deepStrictEqual(pageAreas([svg, svg], frames, 2, new Set(), labels, all)[0], '');
        assert.match(pageAreas([svg, svg], frames, 2, new Set(), labels, all)[1], /data-fold="0" title="Réduire"/);
    });
    test('not a sequence diagram: no area', () => {
        const activity = svg.replace('data-diagram-type="SEQUENCE"', 'data-diagram-type="ACTIVITY"');
        assert.notStrictEqual(activity, svg);
        assert.deepStrictEqual(pageAreas([activity], parseFrames(src), 1, new Set(), labels, all), ['']);
    });
    test('header mismatch: no area', () => {
        assert.deepStrictEqual(pageAreas([svg], parseFrames('opt autre\nend'), 1, new Set(), labels, all), ['']);
    });
    test('non foldable frame: no area', () => {
        assert.deepStrictEqual(pageAreas([svg], parseFrames(src), 1, new Set(), labels, () => false), ['']);
    });
    test('inject areas first in an empty or a PlantUML map (a link area may cover the whole diagram)', () => {
        assert.strictEqual(injectAreas('<map></map>', '<area a>'), '<map><area a></map>');
        assert.strictEqual(injectAreas('<map id="m" name="m">\n<area target="_blank"href="x"/>\n</map>\n', '<area a>'),
            '<map id="m" name="m"><area a>\n<area target="_blank"href="x"/>\n</map>\n');
        assert.strictEqual(injectAreas('<map></map>', ''), '<map></map>');
        assert.strictEqual(injectAreas('', '<area a>'), '');
    });
    test('folded text keeps the page count of the final text (newpage in a note is not a page)', () => {
        const final = 'note over A\nnewpage\nend note\nloop L\nA -> B\nend\nnewpage\nA -> B';
        const folded = foldText(final, parseFrames(final), new Set([0])).text;
        assert.notStrictEqual(folded, final);
        assert.strictEqual(finalPageCount(folded), finalPageCount(final));
        assert.strictEqual(finalPageCount(folded), 2);
    });
});
