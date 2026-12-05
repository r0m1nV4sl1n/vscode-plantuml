import * as assert from 'assert';
import { parse } from '../../src/plantuml/navigation/parser';
import { expand, Located } from '../../src/plantuml/navigation/includeGraph';
import { findDefinitions } from '../../src/plantuml/navigation/resolve';
import { files, mem } from './memSource';

function find(name: string, file: string, line: number, text = files[file]) {
    return findDefinitions(name, file, line, parse(text), expand(file, text, line, mem))
        .map((l: Located) => [l.file, l.def.name, l.def.kind, l.def.line]);
}

suite('resolve', () => {
    const shadow = '!$x = 1\n!procedure $p($x)\n!local $y\n$x $y\n!endprocedure\n$x';

    test('parameter shadows global', () => {
        assert.deepStrictEqual(find('$x', '/root/shadow.puml', 3, shadow),
            [['/root/shadow.puml', '$x', 'parameter', 1]]);
    });

    test('local is found inside its procedure', () => {
        assert.deepStrictEqual(find('$y', '/root/shadow.puml', 3, shadow),
            [['/root/shadow.puml', '$y', 'local', 2]]);
    });

    test('global is used outside the procedure', () => {
        assert.deepStrictEqual(find('$x', '/root/shadow.puml', 5, shadow),
            [['/root/shadow.puml', '$x', 'global', 0]]);
    });

    test('only the included file is used (a.puml, not other.puml)', () => {
        assert.deepStrictEqual(find('$toto', '/root/onlya.puml', 2),
            [['/root/a.puml', '$toto', 'procedure', 1]]);
    });

    test('last definition before cursor wins', () => {
        const text = '!include a.puml\n!include other.puml\n$toto()';
        assert.deepStrictEqual(find('$toto', '/root/x.puml', 2, text),
            [['/root/other.puml', '$toto', 'procedure', 0]]);
    });

    test('no definition before cursor returns all', () => {
        const text = '$toto()\n!include a.puml\n!include other.puml';
        assert.deepStrictEqual(find('$toto', '/root/x.puml', 0, text), [
            ['/root/a.puml', '$toto', 'procedure', 1],
            ['/root/other.puml', '$toto', 'procedure', 0]]);
    });

    test('unknown name returns empty', () => {
        assert.deepStrictEqual(find('$nope', '/root/onlya.puml', 2), []);
    });

    test('Ctrl+click on a redefinition own name stays on it', () => {
        const text = '!include a.puml\n!procedure $toto()\n!endprocedure';
        assert.deepStrictEqual(find('$toto', '/root/x.puml', 1, text),
            [['/root/x.puml', '$toto', 'procedure', 1]]);
    });
});
