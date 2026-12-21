import * as assert from 'assert';
import {
    noteParticipants,
    applyNumbering, declaredParticipant, INITIAL_NUMBERING, messageParticipants, numberingDirective, NumberingState,
} from '../../src/plantuml/fold/sequence';

function run(lines: string[], from: NumberingState = INITIAL_NUMBERING): NumberingState {
    return lines.reduce(applyNumbering, from);
}

suite('sequence', () => {
    test('message participants', () => {
        assert.deepStrictEqual(messageParticipants('A -> B : x'), ['A', 'B']);
        assert.deepStrictEqual(messageParticipants('"Long nom" -[#red]>> B'), ['Long nom', 'B']);
        assert.deepStrictEqual(messageParticipants('[-> B : in'), ['B']);
        assert.strictEqual(messageParticipants('loop 3 fois'), undefined);
        assert.strictEqual(messageParticipants('... contenu masqué ...'), undefined);
    });
    test('all arrow forms are messages', () => {
        for (const arrow of ['->', '-->', '->>', '-\\\\', '-\\', '<-', '<->', '-[#red]>', '->x', 'o->', '<<--', '->>o', '-/']) {
            assert.deepStrictEqual(messageParticipants(`A ${arrow} B : m`), ['A', 'B'], arrow);
            if (!/^o|[xo]$/.test(arrow)) { assert.deepStrictEqual(messageParticipants(`A${arrow}B`), ['A', 'B'], arrow); }
        }
        assert.deepStrictEqual(messageParticipants('A o-> B'), ['A', 'B']);
        assert.deepStrictEqual(messageParticipants('A ->x B : m'), ['A', 'B']);
        assert.deepStrictEqual(messageParticipants('A ->>o B'), ['A', 'B']);
        assert.deepStrictEqual(messageParticipants('A ->] : out'), ['A']);
        assert.deepStrictEqual(messageParticipants('A ->o]'), ['A']);
        assert.deepStrictEqual(messageParticipants('A ->x]'), ['A']);
        assert.deepStrictEqual(messageParticipants('[<- B'), ['B']);
        assert.deepStrictEqual(messageParticipants('A -> A : self'), ['A', 'A']);
        assert.deepStrictEqual(messageParticipants('A -> B ++ : x'), ['A', 'B']);
        assert.deepStrictEqual(messageParticipants('B --> A-- : x'), ['B', 'A']);
        assert.deepStrictEqual(messageParticipants('my-svc -> B'), ['my-svc', 'B']);
    });
    test('compact arrows keep names ending or starting with o / x (jar)', () => {
        assert.deepStrictEqual(messageParticipants('Alex->Bob'), ['Alex', 'Bob']);
        assert.deepStrictEqual(messageParticipants('Bob->Max'), ['Bob', 'Max']);
        assert.deepStrictEqual(messageParticipants('Cleo->xavier'), ['Cleo', 'xavier']);
        assert.deepStrictEqual(messageParticipants('Ao->B'), ['Ao', 'B']);
        assert.deepStrictEqual(messageParticipants('A->>oB : m'), ['A', 'oB']);
        assert.deepStrictEqual(messageParticipants('Aox->B'), ['Aox', 'B']);
    });
    test('non messages', () => {
        for (const l of ['note over A : a -> b', 'A - B', 'activate A', 'autonumber 10 5', 'return x', 'alt x', '== a -> b ==', '']) {
            assert.strictEqual(messageParticipants(l), undefined, l);
        }
    });
    test('declared participant uses alias', () => {
        assert.strictEqual(declaredParticipant('database "Base client" as DB #lightblue'), 'DB');
        assert.strictEqual(declaredParticipant('actor Bob'), 'Bob');
        assert.strictEqual(declaredParticipant('participant "Seul"'), 'Seul');
        assert.strictEqual(declaredParticipant('queue Q as "File"'), 'Q');
        assert.strictEqual(declaredParticipant('collections C order 5'), 'C');
        assert.strictEqual(declaredParticipant('A -> B'), undefined);
        assert.strictEqual(declaredParticipant('participants x'), undefined);
    });
    test('autonumber start, step, format and restart directive', () => {
        let s = applyNumbering(INITIAL_NUMBERING, 'autonumber 10 5 "<b>[000]"');
        s = applyNumbering(s, 'A -> B : un');
        s = applyNumbering(s, 'A -> B : deux');
        assert.strictEqual(s.next, '20');
        assert.strictEqual(numberingDirective(s), 'autonumber 20 5 "<b>[000]"');
    });
    test('autonumber stop then directive stays stopped', () => {
        const s = applyNumbering(applyNumbering(INITIAL_NUMBERING, 'autonumber'), 'autonumber stop');
        assert.match(numberingDirective(s), /^autonumber stop$/);
    });
    test('never started: nothing to emit and messages do not count', () => {
        assert.strictEqual(numberingDirective(run(['A -> B', 'B -> A'])), '');
        assert.deepStrictEqual(run(['A -> B']), INITIAL_NUMBERING);
    });
    test('plain autonumber and step 1 directive', () => {
        const s = run(['autonumber', 'A -> B', 'B -> A', 'A -> B']);
        assert.strictEqual(s.next, '4');
        assert.strictEqual(numberingDirective(s), 'autonumber 4');
        assert.strictEqual(numberingDirective(run(['autonumber 7 "n#"'])), 'autonumber 7 "n#"');
    });
    test('return and found/lost messages consume a number', () => {
        assert.strictEqual(run(['autonumber 5', 'A -> B', 'return r', '[-> B', 'A ->]', 'A ->o]', 'A ->x]']).next, '11');
    });
    test('lines that are not messages do not consume a number', () => {
        assert.strictEqual(run(['autonumber', 'note over A : x', '== s ==', '... d ...', 'activate A', 'alt x', 'end']).next, '1');
    });
    test('stop: messages are not counted, resume continues with step and format', () => {
        let s = run(['autonumber 10 5 "<b>[00]"', 'A -> B']);
        s = run(['autonumber stop', 'A -> B', 'A -> B'], s);
        assert.strictEqual(s.active, false);
        assert.strictEqual(s.next, '15');
        assert.strictEqual(numberingDirective(s), 'autonumber 15 5 "<b>[00]"\nautonumber stop');
        s = run(['autonumber resume', 'A -> B'], s);
        assert.strictEqual(s.active, true);
        assert.strictEqual(s.next, '20');
        assert.strictEqual(s.format, '<b>[00]');
    });
    test('resume N sets the step, not the start (jar: next number is unchanged)', () => {
        const s = run(['autonumber 10 5', 'A -> B', 'autonumber stop', 'autonumber resume 200']);
        assert.deepStrictEqual([s.active, s.next, s.step], [true, '15', 200]);
        assert.strictEqual(run(['A -> B', 'A -> B'], s).next, '415');
    });
    test('resume with a format keeps the counter', () => {
        const s = run(['autonumber 30', 'A -> B', 'autonumber stop', 'autonumber resume 2 "y#"']);
        assert.deepStrictEqual([s.next, s.step, s.format], ['31', 2, 'y#']);
    });
    test('a new autonumber resets what it does not specify', () => {
        let s = run(['autonumber 10 5 "<b>[00]"', 'A -> B', 'autonumber 3']);
        assert.deepStrictEqual([s.next, s.step, s.format], ['3', 1, undefined]);
        s = run(['autonumber 7', 'A -> B', 'autonumber "z#"']);
        assert.deepStrictEqual([s.next, s.step, s.format], ['1', 1, 'z#']);
        s = run(['autonumber stop', 'autonumber 7']);
        assert.deepStrictEqual([s.active, s.next], [true, '7']);
        s = run(['autonumber 7', 'autonumber stop', 'autonumber']);
        assert.deepStrictEqual([s.active, s.next], [true, '1']);
    });
    test('hierarchical numbering increments the last level', () => {
        const s = run(['autonumber 1.1.1', 'A -> B', 'A -> B']);
        assert.strictEqual(s.next, '1.1.3');
        assert.strictEqual(numberingDirective(s), 'autonumber 1.1.3');
        assert.strictEqual(run(['autonumber 2.2.1 5', 'A -> B', 'A -> B']).next, '2.2.11');
        assert.strictEqual(numberingDirective(run(['autonumber 2.2.1 5', 'A -> B'])), 'autonumber 2.2.6 5');
    });
    test('autonumber inc A / B bumps a level and resets the lower ones', () => {
        let s = run(['autonumber 1.1.1', 'A -> B', 'A -> B', 'autonumber inc A']);
        assert.strictEqual(s.next, '2.1.1');
        s = run(['A -> B', 'autonumber inc B'], s);
        assert.strictEqual(s.next, '2.2.1');
        assert.strictEqual(run(['autonumber 1.1', 'A -> B', 'autonumber inc B']).next, '1.3');
        assert.strictEqual(run(['autonumber 5', 'A -> B', 'autonumber inc A']).next, '7');
        assert.strictEqual(run(['autonumber 5', 'autonumber inc C']).next, '5');
    });
    test('hierarchical stop / inc / resume', () => {
        const s = run(['autonumber 1.1.1', 'A -> B', 'autonumber stop', 'A -> B', 'autonumber inc A', 'autonumber resume', 'A -> B']);
        assert.strictEqual(s.next, '2.1.2');
        assert.strictEqual(run(['autonumber 1.1.1', 'A -> B', 'autonumber stop', 'A -> B', 'autonumber resume']).next, '1.1.2');
    });
    test('directive round-trips: replaying it gives the same state', () => {
        for (const lines of [['autonumber 10 5 "<b>[000]"', 'A -> B'], ['autonumber 1.2.3', 'A -> B', 'autonumber inc A'], ['autonumber', 'A -> B', 'A -> B']]) {
            const s = run(lines);
            assert.deepStrictEqual(applyNumbering(INITIAL_NUMBERING, numberingDirective(s)), s);
        }
    });
    test('note / ref headers name their participants', () => {
        assert.deepStrictEqual(noteParticipants('note over A, "B b" #red : x'), ['A', 'B b']);
        assert.deepStrictEqual(noteParticipants('hnote left of C [[http://x:1]]'), ['C']);
        assert.deepStrictEqual(noteParticipants('ref over D, E'), ['D', 'E']);
        assert.strictEqual(noteParticipants('note left : attached'), undefined);
        assert.strictEqual(noteParticipants('note across : x'), undefined);
    });
});
