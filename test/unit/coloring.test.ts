import * as assert from 'assert';
import { codeLines } from '../../src/plantuml/navigation/parser';
import { FileSource } from '../../src/plantuml/navigation/includeGraph';
import {
    colorForName, colorRanges, sanitizeRules, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR, DEFAULT_PROCEDURE_COLOR,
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
        assert.strictEqual(c('$checkOK'), '#4FAF6D');
        assert.strictEqual(c('$IhmX'), '#4FAF6D');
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

    test('rules ignore case; contains matches whole words only', () => {
        const c = (n: string) => colorForName(n, DEFAULT_NAME_RULES);
        assert.strictEqual(c('$IHMx'), '#4FAF6D');
        assert.strictEqual(c('$LogTrace'), '#E8794A');
        assert.strictEqual(c('$controle_OK'), '#4FAF6D');
        assert.strictEqual(c('$OK_final'), '#4FAF6D');
        assert.strictEqual(c('$verifNOK'), '#E85A4F');
        assert.strictEqual(c('$verif_nok'), '#E85A4F');
        assert.strictEqual(c('$IHMValiderNOK'), '#4FAF6D');
        assert.strictEqual(c('$token'), undefined);
        assert.strictEqual(c('$okay'), undefined);
        assert.strictEqual(c('$book'), undefined);
        assert.strictEqual(c('$controleNok'), '#E85A4F');
    });

    test('procedures and functions without rule get the default color, variables never', () => {
        const r = colorRanges('/r/main.puml', '!$v = 1\n!procedure $foo()\n!endprocedure\n$foo()\nAlice -> Bob : $v',
            mem, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR, DEFAULT_PROCEDURE_COLOR);
        assert.deepStrictEqual(r.map(x => [x.line, x.color]),
            [[0, V], [1, '#D16D9E'], [3, '#D16D9E'], [4, V]]);
    });

    test('no default color when defaultColor is undefined', () => {
        assert.deepStrictEqual(ranges('!procedure $foo()\n!endprocedure\n$foo()'), []);
    });

    test('bare name in a label stays uncolored with a default color', () => {
        const r = colorRanges('/r/main.puml', '!procedure foo()\n!endprocedure\nAlice -> Bob : foo here',
            mem, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR, DEFAULT_PROCEDURE_COLOR);
        assert.deepStrictEqual(r.map(x => x.line), [0]);
    });

    test('all-caps words containing OK/NOK are not whole-word matches', () => {
        const c = (n: string) => colorForName(n, DEFAULT_NAME_RULES);
        assert.strictEqual(c('$OKAY'), undefined);
        assert.strictEqual(c('$checkOKAY'), undefined);
        assert.strictEqual(c('$getOKAYStatus'), undefined);
        assert.strictEqual(c('$OKTA'), undefined);
        assert.strictEqual(c('$NOKIA'), undefined);
        assert.strictEqual(c('$checkOKValue'), '#4FAF6D');
        assert.strictEqual(c('$OkStatus'), '#4FAF6D');
    });
});
