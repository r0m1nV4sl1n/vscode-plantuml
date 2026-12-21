import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { parseFrames } from '../../src/plantuml/fold/frames';
import { areasHtml, diagramType, matchHeaders, svgTexts } from '../../src/plantuml/fold/svgHeaders';

const svg = fs.readFileSync(path.resolve(__dirname, '../../../test/testFixture/fold/autonumber.svg')).toString();
const bold = (text: string, x: number, header?: number): any => ({ text, x, y: 0, width: 10, height: 10, bold: true, header });
const fixture = (name: string) => fs.readFileSync(path.resolve(__dirname, '../../../test/testFixture/fold/' + name)).toString();

suite('svgHeaders', () => {
    test('diagram type', () => assert.strictEqual(diagramType(svg), 'SEQUENCE'));
    test('autonumber bold numbers are skipped; loop header matched', () => {
        const src = '@startuml\nautonumber 10 5 "<b>[000]"\nA -> B : un\nloop L\nA -> B : deux\nend\nautonumber 25 5 "<b>[000]"\nA -> B : trois\n@enduml';
        const areas = matchHeaders(svgTexts(svg), parseFrames(src))!;
        assert.deepStrictEqual(areas.map(a => a.frameId), [0]);
        assert.ok(areas[0].width > 28);
    });
    test('missing header gives undefined', () => {
        assert.strictEqual(matchHeaders(svgTexts(svg), parseFrames('opt absent\nend')), undefined);
    });
    test('areas html', () => {
        assert.strictEqual(areasHtml([{ frameId: 3, x: 1.4, y: 2, width: 10, height: 5 }], new Set([3]), { collapse: 'Réduire', expand: 'Déplier' }, () => true),
            '<area shape="rect" coords="1,2,11,7" href="#" data-fold="3" title="Déplier">');
    });
    test('svgTexts decodes entities and computes boxes', () => {
        const t = svgTexts('<text x="10" y="30" font-size="11" textLength="20" font-weight="700">[a &amp; b &lt;c&gt;]</text>');
        assert.deepStrictEqual(t, [{ text: '[a & b <c>]', x: 10, y: 19, width: 20, height: 11, bold: true }]);
    });
    test('header split in several texts, case and spaces ignored', () => {
        const frames = parseFrames('LOOP a   b\nend');
        const areas = matchHeaders([bold('loop', 0, 0), bold('[a', 20, 0), bold('b]', 40, 0)], frames)!;
        assert.strictEqual(areas[0].width, 50);
    });
    test('else without label has no area, group without label is "group"', () => {
        const frames = parseFrames('alt x\nelse\nend\ngroup\nend');
        const areas = matchHeaders([bold('alt', 0, 0), bold('[x]', 20, 0), bold('group', 0, 1)], frames)!;
        assert.deepStrictEqual(areas.map(a => a.frameId), [0, 2]);
    });
    test('no mis-assignment when a later frame is missing', () => {
        assert.strictEqual(matchHeaders([bold('loop', 0, 0)], parseFrames('loop\nend\nloop\nend')), undefined);
    });
    test('non foldable frames have no area', () => {
        assert.strictEqual(areasHtml([{ frameId: 1, x: 0, y: 0, width: 1, height: 1 }], new Set(), { collapse: 'a', expand: 'b' }, () => false), '');
    });
    test('bold messages are not headers: area lands on the real frame header', () => {
        const texts = svgTexts(fixture('bold-messages.svg'));
        const header = texts.find(t => t.text === 'loop' && t.header !== undefined)!;
        const message = texts.find(t => t.text === 'loop' && t.header === undefined)!;
        assert.ok(header.y > message.y);
        const areas = matchHeaders(texts, parseFrames('A -> B : <b>loop</b>\nA -> B : <b>[x]</b>\nloop x\nA -> B : q\nend'))!;
        assert.strictEqual(areas.length, 1);
        assert.strictEqual(areas[0].y, header.y);
        assert.ok(areas[0].width > header.width);
    });
    test('bold message "loop" before an unlabeled loop does not match', () => {
        const texts = svgTexts(fixture('bold-messages.svg'));
        // The only structural header is `loop [x]`: an unlabeled `loop` must not bind to the bold message.
        assert.strictEqual(matchHeaders(texts, parseFrames('loop\nend')), undefined);
    });
    test('autonumber text equal to an else label is not an else header', () => {
        const texts = svgTexts(fixture('autonumber-else.svg'));
        const frames = parseFrames('autonumber "<b>[0]"\nalt a\nA -> B : z\nelse 1\nA -> B : z\nelse\nA -> B : z\nend');
        const areas = matchHeaders(texts, frames)!;
        assert.deepStrictEqual(areas.map(a => a.frameId), [0, 1]);
        const num = texts.find(t => t.text === '[1]' && t.header === undefined)!;
        assert.ok(areas[1].y > num.y);
    });
    test('header mismatch gives undefined, extra headers too', () => {
        const texts = svgTexts(fixture('autonumber-else.svg'));
        assert.strictEqual(matchHeaders(texts, parseFrames('alt a\nelse 2\nend')), undefined);
        assert.strictEqual(matchHeaders(texts, parseFrames('alt a\nend')), undefined);
    });
    const colourSource = (head: string) => '@startuml\n' + head + 'autonumber "<b>[0]"\nA -> B : <b>loop</b>\nloop x\nA --> B : q\nend\nalt a\nA->B:z\nelse 1\nA->B:z\nend\nopt\nA->B:z\nend\n@enduml';
    test('themed diagram (cerulean: rounded tabs, other colours and font size)', () => {
        const areas = matchHeaders(svgTexts(fixture('theme-cerulean.svg')), parseFrames(colourSource('!theme cerulean\n')))!;
        assert.deepStrictEqual(areas.map(a => a.frameId), [0, 1, 2, 3]);
    });
    test('skinparam colours on frames', () => {
        const areas = matchHeaders(svgTexts(fixture('skinparam-colors.svg')), parseFrames(colourSource('skinparam sequenceGroupBackgroundColor #FFAAAA\nskinparam sequenceGroupBodyBackgroundColor #EEEEFF\n')))!;
        assert.deepStrictEqual(areas.map(a => a.frameId), [0, 1, 2, 3]);
    });
    test('handwritten diagram is not recognised: undefined, never a mis-assignment', () => {
        assert.strictEqual(matchHeaders(svgTexts(fixture('handwritten.svg')), parseFrames(colourSource('skinparam handwritten true\n'))), undefined);
    });
});
