import * as assert from 'assert';
import { parse } from '../../src/plantuml/navigation/parser';
import { outline, OutlineNode } from '../../src/plantuml/navigation/outline';

const shape = (nodes: OutlineNode[]): any[] => nodes.map(n =>
    n.children.length ? [n.kind, n.name, shape(n.children)] : [n.kind, n.name]);

suite('outline', () => {
    test('definitions are nested under their diagram, locals under their procedure', () => {
        const text = '!$top = 1\n@startuml\n!procedure $p($a)\n!local $l\n!endprocedure\n@enduml\n@startuml\n@enduml';
        assert.deepStrictEqual(shape(outline(parse(text))), [
            ['global', '$top'],
            ['diagram', '', [['procedure', '$p', [['parameter', '$a'], ['local', '$l']]]]],
            ['diagram', ''],
        ]);
    });

    test('library file without @startuml has definitions at the root and no diagram entry', () => {
        const text = '!function $f()\n!endfunction\n!$g = 1';
        assert.deepStrictEqual(shape(outline(parse(text))), [['function', '$f'], ['global', '$g']]);
    });

    test('diagram nodes carry their index and line range', () => {
        const nodes = outline(parse('@startuml\n@enduml\n@startuml\nA\n@enduml'));
        assert.deepStrictEqual(nodes.map(n => [n.diagramIndex, n.line, n.endLine]), [[0, 0, 1], [1, 2, 4]]);
    });
});
