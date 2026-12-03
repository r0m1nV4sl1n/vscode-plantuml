import * as assert from 'assert';
import { expand } from '../../src/plantuml/navigation/includeGraph';
import { files, mem } from './memSource';

suite('includeGraph', () => {
    test('nested includes in preprocessor order with cursorIndex', () => {
        const e = expand('/root/main.puml', files['/root/main.puml'], 2, mem);
        assert.deepStrictEqual(e.ordered.map(l => [l.file, l.def.name]), [
            ['/root/nested.puml', '$deep'], ['/root/a.puml', '$toto'],
            ['/root/b.puml', '$toto'], ['/root/b.puml', '$afterMissing']]);
        assert.strictEqual(e.cursorIndex, 2);
    });

    test('missing, stdlib and URL includes are skipped', () => {
        const e = expand('/root/b.puml', files['/root/b.puml'], 5, mem);
        assert.deepStrictEqual(e.ordered.map(l => l.def.name), ['$toto', '$afterMissing']);
    });

    test('include loop terminates', () => {
        const e = expand('/root/loop1.puml', files['/root/loop1.puml'], 1, mem);
        assert.deepStrictEqual(e.ordered.map(l => l.def.name), ['$l2', '$l1']);
    });

    test('includesub only sees the sub block', () => {
        const e = expand('/root/usesub.puml', files['/root/usesub.puml'], 0, mem);
        assert.deepStrictEqual(e.ordered.map(l => l.def.name), ['$inside']);
    });

    test('only the diagram block under the cursor is visible', () => {
        const e = expand('/root/two.puml', files['/root/two.puml'], 6, mem);
        assert.deepStrictEqual(e.ordered.map(l => l.def.name), ['$two']);
    });
});
