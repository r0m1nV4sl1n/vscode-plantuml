import * as assert from 'assert';
import { parse, wordAt, includeAt } from '../../src/plantuml/navigation/parser';

suite('parser', () => {
    test('procedures, functions, params and locals', () => {
        const p = parse([
            '!procedure $box($name, $color = "red")', // 0
            '  !local $tmp = 1',                       // 1
            '  !$tmp = 2',                             // 2  reassignment: ignored
            '  !$other = 3',                           // 3  implicit local
            '!endprocedure',                           // 4
            '!unquoted function plain($a) !return $a', // 5  one-liner, name without $
            '!function $f()',                          // 6
            '!end function',                           // 7
        ].join('\n'));
        assert.deepStrictEqual(p.definitions.map(d => [d.name, d.kind, d.line, d.endLine]),
            [['$box', 'procedure', 0, 4], ['plain', 'function', 5, 5], ['$f', 'function', 6, 7]]);
        assert.deepStrictEqual(p.definitions[0].children!.map(d => [d.name, d.kind, d.line]),
            [['$name', 'parameter', 0], ['$color', 'parameter', 0], ['$tmp', 'local', 1], ['$other', 'local', 3]]);
        assert.strictEqual(p.definitions[0].character, 11);
    });

    test('globals: first assignment only, !global inside a block is global', () => {
        const p = parse('!$g = 1\n!$g = 2\n!global $h\n!procedure $p()\n!global $k = 1\n!endprocedure');
        assert.deepStrictEqual(p.definitions.map(d => [d.name, d.kind, d.line]),
            [['$g', 'global', 0], ['$h', 'global', 2], ['$p', 'procedure', 3], ['$k', 'global', 4]]);
    });

    test('includes, diagrams and subs', () => {
        const p = parse('@startuml\n!include lib/a.puml\n!include_once b.puml\n!includesub c.puml!PART\n@enduml\n!startsub S\n!$x = 1\n!endsub');
        assert.deepStrictEqual(p.includes, [
            { kind: 'include', target: 'lib/a.puml', line: 1 },
            { kind: 'include_once', target: 'b.puml', line: 2 },
            { kind: 'includesub', target: 'c.puml', sub: 'PART', line: 3 }]);
        assert.deepStrictEqual(p.diagrams, [{ startLine: 0, endLine: 4 }]);
        assert.deepStrictEqual(p.subs, { S: { startLine: 6, endLine: 6 } });
    });

    test('commented definitions and includes are ignored', () => {
        const p = parse("' !procedure $a()\n/'\n!procedure $b()\n!include x.puml\n'/\n!procedure $c()\n!endprocedure");
        assert.deepStrictEqual(p.definitions.map(d => d.name), ['$c']);
        assert.deepStrictEqual(p.includes, []);
    });

    test('CRLF gives same positions as LF', () => {
        const p = parse('!$a = 1\r\n!procedure $p()\r\n!endprocedure\r\n');
        assert.deepStrictEqual(p.definitions.map(d => [d.name, d.line, d.endLine]),
            [['$a', 0, undefined], ['$p', 1, 2]]);
    });

    test('wordAt', () => {
        assert.deepStrictEqual(wordAt('title "$titre"', 7), { name: '$titre', start: 7, end: 13 });
        assert.deepStrictEqual(wordAt('$box("x")', 2), { name: '$box', start: 0, end: 4 });
        assert.deepStrictEqual(wordAt('plain(1)', 0), { name: 'plain', start: 0, end: 5 });
        assert.strictEqual(wordAt('a + b', 2), undefined);
    });

    test('wordAt accepts a caret right after the name', () => {
        assert.deepStrictEqual(wordAt('$titre()', 6), { name: '$titre', start: 0, end: 6 });
    });

    test('parameters with nested parentheses and commas in strings', () => {
        const p = parse('!procedure $p($a = %strlen("x"), $b, $c = "x,$y")\n!endprocedure');
        assert.deepStrictEqual(p.definitions[0].children!.map(d => [d.name, d.character]),
            [['$a', 14], ['$b', 33], ['$c', 37]]);
    });

    test('includeAt: path range and target', () => {
        assert.deepStrictEqual(includeAt('!include xxxx/yyyy.puml', 12), { kind: 'include', target: 'xxxx/yyyy.puml', start: 9, end: 23 });
        assert.deepStrictEqual(includeAt('  !include_once a.puml  ', 17), { kind: 'include_once', target: 'a.puml', start: 16, end: 22 });
        assert.deepStrictEqual(includeAt('!includesub lib.puml!PART', 14), { kind: 'includesub', target: 'lib.puml', sub: 'PART', start: 12, end: 25 });
        assert.deepStrictEqual(includeAt('!include_many m.puml', 20), { kind: 'include_many', target: 'm.puml', start: 14, end: 20 });
    });

    test('includeAt: keyword, comment and other lines give nothing', () => {
        assert.strictEqual(includeAt('!include a.puml', 3), undefined);
        assert.strictEqual(includeAt("' !include a.puml", 12), undefined);
        assert.strictEqual(includeAt('$toto()', 1), undefined);
    });
});
