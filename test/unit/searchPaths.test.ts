import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { expand, FileSource } from '../../src/plantuml/navigation/includeGraph';
import { searchPaths } from '../../src/plantuml/navigation/searchPaths';

suite('searchPaths', () => {
    const settings = {
        mainFile: '/ws/diagrams/main.puml',
        includePaths: ['commun/lib', '/abs/lib'],
        workspaceDir: '/ws',
        diagramsRoot: '/ws/root',
    };

    test('main file: its folder, include paths (relative to workspace), diagramsRoot', () => {
        assert.deepStrictEqual(searchPaths('/ws/diagrams/main.puml', settings),
            ['/ws/diagrams', '/ws/commun/lib', '/abs/lib', '/ws/root']);
    });

    test('nested include: folder of the including file first, then the main file folder', () => {
        assert.deepStrictEqual(searchPaths('/ws/diagrams/lib/deep/a.puml', settings),
            ['/ws/diagrams/lib/deep', '/ws/diagrams', '/ws/commun/lib', '/abs/lib', '/ws/root']);
    });

    test('relative include paths are skipped without a workspace folder', () => {
        assert.deepStrictEqual(searchPaths('/x/main.puml',
            { mainFile: '/x/main.puml', includePaths: ['rel', '/abs'] }), ['/x', '/abs']);
    });

    test('empty include path entries are ignored', () => {
        assert.deepStrictEqual(searchPaths('/x/main.puml',
            { mainFile: '/x/main.puml', includePaths: ['', '/abs'], workspaceDir: '/ws' }), ['/x', '/abs']);
    });
});

suite('searchPaths with expand (fixture test/testFixture/search)', () => {
    // main.puml → lib/a.puml → lib/b.puml (relative to main.puml) → outils/c.puml (in includepaths "commun")
    const ws = path.resolve(__dirname, '../../../test/testFixture/search');
    const main = path.join(ws, 'diagrams/main.puml');
    const fsSource = (includePaths: string[]): FileSource => {
        const settings = { mainFile: main, includePaths, workspaceDir: ws };
        return {
            resolve: (target, from) => searchPaths(from, settings)
                .map(d => path.join(d, target)).find(f => fs.existsSync(f)),
            read: f => fs.existsSync(f) ? fs.readFileSync(f).toString() : undefined,
        };
    };

    test('procedure three includes deep is found', () => {
        const e = expand(main, fs.readFileSync(main).toString(), 2, fsSource(['commun']));
        assert.deepStrictEqual(e.ordered.map(l => [path.relative(ws, l.file), l.def.name]),
            [[path.join('commun', 'outils', 'c.puml'), '$profond']]);
    });

    test('without the include path the deep file is not found', () => {
        const e = expand(main, fs.readFileSync(main).toString(), 2, fsSource([]));
        assert.deepStrictEqual(e.ordered, []);
    });
});
