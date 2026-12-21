import * as assert from 'assert';
import { parseFrames } from '../../src/plantuml/fold/frames';

suite('frames', () => {
    test('ids in order, else is a frame, alt body is its first branch', () => {
        const t = '@startuml\nloop 10 fois\nA -> B : x\nalt ok\nB -> A : y\nelse erreur\nB -> A : z\nend\nend\n@enduml';
        const f = parseFrames(t);
        assert.deepStrictEqual(f.map(x => [x.id, x.kind, x.label, x.headerLine, x.bodyEnd, x.parent]),
            [[0, 'loop', '10 fois', 1, 7, undefined], [1, 'alt', 'ok', 3, 4, 0], [2, 'else', 'erreur', 5, 6, 1]]);
        assert.deepStrictEqual(f[2].path, ['loop:10 fois', 'alt:ok']);
    });
    test('end inside note, ref and box does not close a frame', () => {
        const t = 'loop L\nnote over A\nend\nend note\nref over A\nend\nend ref\nend';
        assert.deepStrictEqual(parseFrames(t).map(x => [x.headerLine, x.endLine]), [[0, 7]]);
    });
    test('commented headers are ignored', () => {
        const f = parseFrames("' loop X\n/'\nopt Y\n'/\ngroup G\nend");
        assert.deepStrictEqual(f.map(x => [x.id, x.kind, x.label, x.headerLine, x.endLine]), [[0, 'group', 'G', 4, 5]]);
    });
    test('newpage inside a frame and page numbers', () => {
        const f = parseFrames('loop A\nx -> y\nnewpage\nx -> y\nend\nnewpage\nopt B\nend');
        assert.deepStrictEqual(f.map(x => [x.hasNewpage, x.page]), [[true, 0], [false, 2]]);
    });
    test('frame inside an else has the else as parent and in its path', () => {
        const f = parseFrames('alt A\nloop L\nend\nelse\nloop L\nend\nend');
        assert.deepStrictEqual(f.map(x => [x.kind, x.parent, x.path]), [
            ['alt', undefined, []], ['loop', 0, ['alt:A']], ['else', 0, ['alt:A']], ['loop', 2, ['alt:A', 'else:']]]);
    });
    test('messages starting with a keyword are not headers', () => {
        assert.deepStrictEqual(parseFrames('par -> X : m\ngroup -> y\nalt-svc -> B\npar <- X : m\ngroup --> y\npar->X'), []);
    });
    test('labels starting with - or < are still headers', () => {
        const f = parseFrames('alt <cond>\nend\nloop < 3 tries\nend\nopt - degraded\nend\ngroup -- retries\nend');
        assert.deepStrictEqual(f.map(x => [x.kind, x.label]),
            [['alt', '<cond>'], ['loop', '< 3 tries'], ['opt', '- degraded'], ['group', '-- retries']]);
    });
    test('multi-line note with a link colon still opens an ignored block', () => {
        const t = 'loop L\nnote over A [[http://x]]\nopt Z\nend\nend note\nend';
        assert.deepStrictEqual(parseFrames(t).map(x => [x.kind, x.endLine]), [['loop', 5]]);
    });
    test('unclosed frame keeps endLine = bodyEnd = headerLine', () => {
        const f = parseFrames('opt A\nx -> y');
        assert.deepStrictEqual(f.map(x => [x.headerLine, x.bodyStart, x.bodyEnd, x.endLine]), [[0, 1, 0, 0]]);
    });
    test('style blocks are not code and `end alt` closes a frame', () => {
        const f = parseFrames('<style>\ngroup {\n  LineColor red\n}\nnote {\n  BackgroundColor blue\n}\n</style>\nalt ok\nA -> B\nend alt\nopt o\nend opt');
        assert.deepStrictEqual(f.map(x => [x.kind, x.headerLine, x.endLine]), [['alt', 8, 10], ['opt', 11, 12]]);
    });
    test('a line ending with a backslash goes on on the next line: end or alt there is text', () => {
        const f = parseFrames('alt x\nrnote over A : a\\\nend alt\nloop L\nnote over A : b\\\nalt y\nend\nend loop\nrnote over A : c\\\\\nend');
        assert.deepStrictEqual(f.map(x => [x.kind, x.headerLine, x.endLine]), [['alt', 0, 7], ['loop', 3, 6]]);
    });
});
