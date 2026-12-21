import * as assert from 'assert';
import * as cp from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { foldText } from '../../src/plantuml/fold/foldText';
import { parseFrames } from '../../src/plantuml/fold/frames';
import { matchHeaders, SvgText, svgTexts } from '../../src/plantuml/fold/svgHeaders';
import { finalPageCount, pageAreas } from '../../src/plantuml/fold/foldPages';

const jar = process.env.PLANTUML_JAR;
const dir = path.resolve(__dirname, '../../../test/testFixture/fold');

function run(args: string[], stdin: string, cwd: string): string {
    const r = cp.spawnSync('java', ['-jar', jar!, ...args], { input: stdin, cwd, encoding: 'utf8' });
    if (r.error || r.status !== 0) { throw new Error(`plantuml failed: ${r.error ?? r.stderr}`); }
    return r.stdout;
}

function available(): boolean {
    if (!jar || !fs.existsSync(jar)) { return false; }
    return cp.spawnSync('java', ['-version']).status === 0;
}

suite('fold with the PlantUML jar', () => {
    const main = () => fs.readFileSync(path.join(dir, 'main.puml')).toString();

    test('preproc then fold: each procedure call is its own frame', function () {
        if (!available()) { return this.skip(); }
        const final = run(['-preproc', '-pipe'], main(), dir);
        assert.deepStrictEqual(parseFrames(final).map(f => [f.kind, f.label]),
            [['loop', '3 fois'], ['alt', 'ok'], ['else', 'ko'], ['loop', '3 fois']]);
    });

    test('folded render keeps visible message numbers and participant order', function () {
        if (!available()) { return this.skip(); }
        this.timeout(30000);
        const final = run(['-preproc', '-pipe'], main(), dir);
        const plain = svgTexts(run(['-tsvg', '-pipe'], final, dir));
        const folded = foldText(final, parseFrames(final), new Set([0, 3]));
        const svg = run(['-tsvg', '-pipe'], folded.text, dir);
        const nums = (ts: SvgText[]) => ts.filter(t => /^\[\d{3}\]$/.test(t.text)).map(t => t.text);
        assert.deepStrictEqual(nums(svgTexts(svg)), nums(plain).filter(n => !['[015]', '[030]'].includes(n)));
        const heads = (ts: SvgText[]) => ts.filter(t => !t.bold && /^[ABC]$/.test(t.text)).map(t => t.text);
        assert.deepStrictEqual(heads(svgTexts(svg)), heads(plain));
        assert.deepStrictEqual(matchHeaders(svgTexts(svg), folded.visible)!.map(a => a.frameId), [0, 1, 2, 3]);
    });

    test('preview flow: zones on each page, folded or not, from the final text', function () {
        if (!available()) { return this.skip(); }
        this.timeout(60000);
        const src = main().replace('A -> B : fin', 'A -> B : fin\nnewpage\nopt page2\nA -> B : x\nend');
        const final = run(['-preproc', '-pipe', '-charset', 'utf-8'], src, dir);
        const pages = (text: string) => [0, 1].map(i => run(['-pipeimageindex', `${i}`, '-charset', 'utf-8', '-tsvg', '-pipe'], text, dir));
        const frames = parseFrames(final);
        const labels = { collapse: 'c', expand: 'e' };
        const ids = (areas: string[]) => areas.map(a => [...a.matchAll(/data-fold="(\d+)"/g)].map(m => Number(m[1])));
        assert.strictEqual(finalPageCount(final), 2);
        // Nothing folded: the original text is rendered.
        assert.deepStrictEqual(ids(pageAreas(pages(src), frames, 2, new Set(), labels, () => true)), [[0, 1, 2, 3], [4]]);
        // Loop 3 folded, and opt of page 2.
        const folded = foldText(final, frames, new Set([3, 4]));
        assert.deepStrictEqual(ids(pageAreas(pages(folded.text), folded.visible, 2, new Set([3, 4]), labels, () => true)), [[0, 1, 2, 3], [4]]);
    });

    test('box: participants whose first message is hidden stay in their box, same order', function () {
        if (!available()) { return this.skip(); }
        this.timeout(30000);
        const src = '@startuml\nbox "Grp"\nactor B\ndatabase C\nend box\nparticipant A\nA -> X : hello\nloop 3 fois\nA -> B : x\nB -> C : y\nend\nA -> X : z\n@enduml';
        const heads = (svg: string) => svgTexts(svg).filter(t => /^(Grp|[ABCX])$/.test(t.text)).map(t => t.text);
        const plain = heads(run(['-tsvg', '-pipe'], src, dir));
        const folded = heads(run(['-tsvg', '-pipe'], foldText(src, parseFrames(src), new Set([0])).text, dir));
        assert.ok(plain.includes('Grp'));
        assert.deepStrictEqual(folded, plain);
    });

    test('participant named only by a hidden note keeps its place', function () {
        if (!available()) { return this.skip(); }
        this.timeout(30000);
        const src = '@startuml\nparticipant A\nloop L\nA -> B : b\nnote over Z : only here\nnote left of Y\nmulti\nend note\nend\nA -> C : c\n@enduml';
        const heads = (svg: string) => svgTexts(svg).filter(t => /^[ABCYZ]$/.test(t.text)).map(t => t.text);
        const plain = heads(run(['-tsvg', '-pipe'], src, dir));
        const folded = heads(run(['-tsvg', '-pipe'], foldText(src, parseFrames(src), new Set([0])).text, dir));
        assert.deepStrictEqual(folded, plain);
    });
    test('style block and creole labels: every header gets its zone', function () {
        if (!available()) { return this.skip(); }
        this.timeout(30000);
        const src = fs.readFileSync(path.join(dir, 'style.puml')).toString();
        const final = run(['-preproc', '-pipe'], src, dir);
        const frames = parseFrames(final);
        assert.deepStrictEqual(frames.map(f => f.kind), ['alt', 'else', 'loop', 'group']);
        const svg = run(['-tsvg', '-pipe'], src, dir);
        const areas = matchHeaders(svgTexts(svg), frames)!;
        assert.deepStrictEqual(areas.map(a => a.frameId), [0, 1, 2, 3]);
        // The else zone goes past its icon and covers `param1 KO`, not only the `[`.
        assert.ok(areas[1].width > 60, `else zone width ${areas[1].width}`);
    });
});
