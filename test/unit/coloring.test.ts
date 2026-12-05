import * as assert from 'assert';
import { codeLines } from '../../src/plantuml/navigation/parser';
import { FileSource } from '../../src/plantuml/navigation/includeGraph';
import {
    colorForName, colorRanges, sanitizeRules, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR,
} from '../../src/plantuml/navigation/coloring';

const libFiles: { [f: string]: string } = {
    '/r/lib.puml': '!procedure $logTrace()\n!endprocedure',
};
const mem: FileSource = {
    resolve: (target: string) => libFiles['/r/' + target] !== undefined ? '/r/' + target : undefined,
    read: (file: string) => libFiles[file],
};
const ranges = (text: string) => colorRanges('/r/main.puml', text, mem, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR);

const G = '#4FAF6D', V = '#B267E6';

suite('coloring', () => {
    test('colorForName: prefix wins, then Nok before Ok, case-sensitive', () => {
        const c = (n: string) => colorForName(n, DEFAULT_NAME_RULES);
        assert.strictEqual(c('$ihmValiderNok'), '#4FAF6D');
        assert.strictEqual(c('$logX'), '#E8794A');
        assert.strictEqual(c('exigenceA'), '#3E9EC9');
        assert.strictEqual(c('$aduB'), '#E0B23C');
        assert.strictEqual(c('$checkNok'), '#E85A4F');
        assert.strictEqual(c('$checkOk'), '#4FAF6D');
        assert.strictEqual(c('$fooNokOk'), '#E85A4F');
        assert.strictEqual(c('$checkOK'), undefined);
        assert.strictEqual(c('$IhmX'), undefined);
    });

    test('sanitizeRules drops invalid entries', () => {
        assert.deepStrictEqual(sanitizeRules([{ startsWith: 'a', color: '#112233' }, { startsWith: 'b', color: 'vert' },
            { color: '#112233' }, 'x', { contains: '', color: '#112233' }]), [{ startsWith: 'a', color: '#112233' }]);
        assert.deepStrictEqual(sanitizeRules('nope'), []);
    });

    test('only the name is colored, at declaration and call', () => {
        assert.deepStrictEqual(ranges('!procedure $ihmA()\n!endprocedure\n$ihmA()'),
            [{ line: 0, start: 11, end: 16, color: G }, { line: 2, start: 0, end: 5, color: G }]);
    });

    test('functions follow the same rules', () => {
        assert.deepStrictEqual(ranges('!function $aduF()\n!return 1\n!endfunction'),
            [{ line: 0, start: 10, end: 15, color: '#E0B23C' }]);
    });

    test('procedure from an included file is colored at the call', () => {
        assert.deepStrictEqual(ranges('!include lib.puml\n$logTrace()'),
            [{ line: 1, start: 0, end: 9, color: '#E8794A' }]);
    });

    test('unknown names followed by ( are not colored', () => {
        assert.deepStrictEqual(ranges('@startuml\nihmTexte(1)\n$ihmZ()\n@enduml'), []);
    });

    test('variables: globals, params and locals in violet, also in strings', () => {
        assert.deepStrictEqual(
            ranges('!$g = 1\n!procedure $p($a)\n!local $l\nnote "$g $a $l"\n!endprocedure').map(r => [r.line, r.start, r.color]),
            [[0, 1, V], [1, 14, V], [2, 7, V], [3, 6, V], [3, 9, V], [3, 12, V]]);
    });

    test('local used after its procedure is not colored', () => {
        assert.deepStrictEqual(ranges('!procedure $p()\n!local $l\n!endprocedure\n$l').filter(r => r.line === 3), []);
    });

    test('procedure of another @startuml block is not colored', () => {
        const r = ranges('@startuml\n!procedure $ihmA()\n!endprocedure\n@enduml\n@startuml\n$ihmA()\n@enduml');
        assert.deepStrictEqual(r.map(x => x.line), [1]);
    });

    test('commented lines are ignored', () => {
        assert.deepStrictEqual(ranges("!procedure $ihmA()\n!endprocedure\n' $ihmA()\n/'\n$ihmA()\n'/").map(r => r.line), [0]);
    });

    test('CRLF gives same columns as LF', () => {
        assert.deepStrictEqual(ranges('!procedure $ihmA()\r\n!endprocedure\r\n$ihmA()'),
            ranges('!procedure $ihmA()\n!endprocedure\n$ihmA()'));
    });

    test('codeLines', () => {
        assert.deepStrictEqual(codeLines("a\n' b\n/'\nc\n'/\nd"), [true, false, false, false, false, true]);
    });

    test('procedure name without $ is colored only when followed by (', () => {
        assert.deepStrictEqual(ranges('!procedure ihmA()\n!endprocedure\nAlice -> Bob : ihmA is shown\nihmA ()').map(r => r.line), [0, 3]);
    });
});
