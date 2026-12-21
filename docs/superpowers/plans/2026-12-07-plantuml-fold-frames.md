# Réduire les cadres de séquence dans l'aperçu — Plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un clic sur l'en-tête d'un cadre (`loop`, `alt`/`else`, `opt`, `par`, `break`, `critical`, `group`) dans l'aperçu le réduit ; un nouveau clic le déplie.

**Architecture:** Le plan s'organise en trois couches.

- **Modules purs dans `src/plantuml/fold/`.** Ils font l'essentiel du travail :
  - analyse des cadres du texte final (`-preproc`) ;
  - lignes de séquence (messages, participants, `autonumber`) ;
  - réduction du texte ;
  - état des réductions ;
  - lecture des en-têtes dans le SVG et génération des zones `<area>`.
- **Couche VS Code dans `previewer.ts`.** Elle lance `-preproc` en parallèle du rendu, rend le texte final réduit quand au moins un cadre est réduit, et injecte les zones dans l'image map de chaque page.
- **Webview, script `fold.js`.** Il intercepte les clics sur les zones et renvoie l'action au plugin.

**Tech Stack:** TypeScript 4.8, API VS Code `^1.57.0`, Mocha tdd (`npm run test:unit`), PlantUML jar (rendu local).

**Spec:** `docs/superpowers/specs/2026-12-07-plantuml-fold-frames-design.md`

## Global Constraints
- **Aucun cadre réduit** : le rendu se fait à partir du texte original, chemin actuel `exportToBuffer(diagram, "svg")` inchangé. Le texte final ne sert alors qu'aux zones cliquables.
- **Fichier source** : jamais modifié. Les exports ne sont pas concernés.
- **Rendu local seulement** : `config.render(uri) === "Local"`. Sinon l'aperçu reste exactement comme aujourd'hui.
- **Diagrammes concernés** : zones posées seulement si la racine du SVG de la page porte `data-diagram-type="SEQUENCE"`.
- **Ligne de remplacement** : `... contenu masqué ...`, une ligne de délai PlantUML.
- **Numérotation `autonumber`** : les messages visibles gardent le numéro du rendu sans réduction.
- **Participants** : présents et dans le même ordre qu'en rendu non réduit.
- **Cadre contenant un `newpage`** : non réductible, aucune zone sur son en-tête.
- **Échec du rendu réduit** : on annule la dernière bascule, on garde le rendu précédent et on affiche une bulle. Si l'échec suit une modification du texte et non un clic, toutes les réductions sont abandonnées et le rendu normal est affiché.
- **Correspondance SVG impossible sur une page** : aucune zone sur cette page.
- **Durée de vie** : réductions remises à zéro au changement de diagramme (`TargetChanged`) et à la fermeture de l'aperçu.
- **Textes de l'interface**, en français :
  - `Réduire`
  - `Déplier`
  - `Tout déplier`
  - `Ce cadre ne peut pas être réduit`

  Ils sont ajoutés aux indices 58 à 61 de `langs/lang.nls.json` (anglais : `Collapse`, `Expand`, `Expand all`, `This frame cannot be collapsed`) et de `langs/lang.nls.fr.json`. Les autres fichiers `langs/lang.nls.*.json` reçoivent le texte anglais.
- **Version** : `2.18.1+RVA.6`, dans `package.json` et à la racine de `package-lock.json` (deux occurrences). Entrée RVA.6 dans `readme_rva.md`.

## Écart assumé avec la spec (point 4)
La spec prévoit un préambule de déclarations de participants placé avant le premier message. Le plan fait autrement : il insère ces déclarations à l'endroit du contenu masqué, juste avant la ligne de délai. On y met les déclarations explicites trouvées dans le contenu masqué, recopiées telles quelles, et un `participant X` pour chaque participant dont la première apparition est masquée. Ce choix garde l'ordre de création des participants et ne casse ni les `box` ni les alias. L'objectif de la spec (participants tous visibles, même ordre) est tenu.

## Review Focus
1. **Procédure appelée plusieurs fois avec le même libellé** (`loop 3 fois` trois fois) : chaque cadre se réduit seul. Après l'ajout d'un cadre au-dessus, la réduction suit son cadre ou est abandonnée, jamais déplacée sur un voisin. → tests Task 4.
2. **`autonumber` avec départ, pas et format** (`autonumber 10 5 "<b>[000]"`), avec `stop` / `resume` : mêmes numéros visibles qu'en rendu non réduit. → tests Task 3 et Task 6 (oracle jar).
3. **Numéros `autonumber` en gras dans le SVG** : ils ne sont pas pris pour des en-têtes, et les zones restent sur les bons cadres. → test Task 5.
4. **Mot `end` dans une note ou dans `ref over … end ref`**, et `box … end box` : ils ne ferment pas un cadre. → test Task 1.
5. **Participant dont le seul message est masqué** : la colonne reste à sa place. → tests Task 3 et Task 6.

---

### Task 1: Analyse des cadres (`frames.ts`)

**Files:** Create `src/plantuml/fold/frames.ts`, `test/unit/frames.test.ts`

**Interfaces:** Produces
```ts
export type FrameKind = 'loop' | 'alt' | 'else' | 'opt' | 'par' | 'break' | 'critical' | 'group';
export interface Frame {
    id: number;            // ordre d'apparition dans le texte, à partir de 0, toutes pages confondues ; un `else` compte
    kind: FrameKind;
    label: string;         // texte après le mot-clé, trim ; '' si absent
    headerLine: number;    // ligne de l'en-tête (0-based)
    bodyStart: number;     // headerLine + 1
    bodyEnd: number;       // dernière ligne du contenu (avant le `else` suivant ou le `end`) ; bodyEnd < bodyStart si vide
    endLine: number;       // ligne du `end` qui ferme le bloc (pour un else : celui de son alt/critical)
    parent?: number;       // id du cadre englobant ; un `else` a pour parent son `alt`/`critical`
    path: string[];        // clés `kind:label` des cadres englobants, du plus externe au parent
    page: number;          // numéro de page (0-based) de l'en-tête, en comptant les `newpage` hors de tout cadre et dedans
    hasNewpage: boolean;   // un `newpage` se trouve entre bodyStart et bodyEnd
}
export function parseFrames(text: string): Frame[];
```
Règles :
- **Lignes ignorées** : les commentaires `'` et `/' … '/` (réutiliser `codeLines` de `src/plantuml/navigation/parser.ts`), et l'intérieur des blocs `note … end note`, `hnote`, `rnote`, `ref over … end ref`, `box … end box`, `legend … endlegend`.
- **En-tête** : insensible à la casse, `^\s*(loop|alt|opt|par|break|critical|group)\b(.*)$`.
- **`else`** : il n'est reconnu que dans un `alt` ou un `critical` en cours. Il ferme le contenu de la branche précédente.
- **`end`** : `^\s*end\s*$`, avec en option `end group` ou `end loop`. Il ferme le cadre ouvert le plus récent.
- **Pour un `alt` ou un `critical`** : `bodyEnd` couvre tout le bloc jusqu'à la ligne avant le `end`, else compris. Réduire l'`alt` masque toutes les branches.

- [ ] **Step 1: Tests** (`suite('frames')`)
```ts
test('ids in order, else is a frame, alt body covers all branches', () => {
    const t = '@startuml\nloop 10 fois\nA -> B : x\nalt ok\nB -> A : y\nelse erreur\nB -> A : z\nend\nend\n@enduml';
    const f = parseFrames(t);
    assert.deepStrictEqual(f.map(x => [x.id, x.kind, x.label, x.headerLine, x.bodyEnd, x.parent]),
        [[0, 'loop', '10 fois', 1, 7, undefined], [1, 'alt', 'ok', 3, 6, 0], [2, 'else', 'erreur', 5, 6, 1]]);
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
```

- [ ] **Step 2:** `npm run test:unit` → FAIL (module absent).
- [ ] **Step 3:** Implement `parseFrames` with a stack of open frames.
- [ ] **Step 4:** `npm run test:unit` → PASS.
- [ ] **Step 5:** Commit `feat(fold): parse sequence frames`.

### Task 2: Lignes de séquence (`sequence.ts`)

**Files:** Create `src/plantuml/fold/sequence.ts`, `test/unit/sequence.test.ts`

**Interfaces:** Produces
```ts
// Participants d'un message (sans les extrémités `[` / `]` de messages entrants ou sortants), nom ou alias tel qu'écrit, guillemets retirés.
export function messageParticipants(line: string): string[] | undefined;   // undefined si la ligne n'est pas un message
// Déclaration explicite : `participant|actor|boundary|control|entity|database|collections|queue "Nom" as X ...` → ['X'] (alias, sinon nom).
export function declaredParticipant(line: string): string | undefined;
export interface NumberingState { active: boolean; next: string; step: number; format?: string; }
export const INITIAL_NUMBERING: NumberingState;       // { active: false, next: '1', step: 1 }
// Applique une ligne (directive autonumber ou message numéroté) à l'état.
export function applyNumbering(state: NumberingState, line: string): NumberingState;
// Directive qui remet la numérotation à `state` (utilisée après un contenu masqué) ; '' si rien à émettre.
export function numberingDirective(state: NumberingState): string;
```
À vérifier avec le jar avant d'écrire les attentes, en cas de doute (chemin du jar dans la Task 6) :
- les formes de flèches : `->`, `-->`, `->>`, `-\\`, `<-`, `<->`, `-[#red]>`, `->x`, `o->`, `[->`, `->]` ;
- `return` ;
- les lignes qui consomment un numéro ;
- la sémantique de `autonumber stop`, `autonumber resume`, `autonumber resume 5`, `autonumber inc A`, et des numéros hiérarchiques `1.1.1`.

`numberingDirective` doit reproduire le départ, le pas et le format, et rester `stop` si la numérotation était arrêtée.

- [ ] **Step 1: Tests** (`suite('sequence')`)
```ts
test('message participants', () => {
    assert.deepStrictEqual(messageParticipants('A -> B : x'), ['A', 'B']);
    assert.deepStrictEqual(messageParticipants('"Long nom" -[#red]>> B'), ['Long nom', 'B']);
    assert.deepStrictEqual(messageParticipants('[-> B : in'), ['B']);
    assert.strictEqual(messageParticipants('loop 3 fois'), undefined);
    assert.strictEqual(messageParticipants('... contenu masqué ...'), undefined);
});
test('declared participant uses alias', () => {
    assert.strictEqual(declaredParticipant('database "Base client" as DB #lightblue'), 'DB');
    assert.strictEqual(declaredParticipant('actor Bob'), 'Bob');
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
```
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS (complete the hierarchical and `resume` cases with tests whose expected values are checked against the jar).
- [ ] **Step 5:** Commit `feat(fold): sequence messages, participants and numbering`.

### Task 3: Réduction du texte (`foldText.ts`)

**Files:** Create `src/plantuml/fold/foldText.ts`, `test/unit/foldText.test.ts`

**Interfaces:**
- Consumes: `parseFrames`, `Frame` (Task 1) ; `messageParticipants`, `declaredParticipant`, `applyNumbering`, `numberingDirective`, `INITIAL_NUMBERING` (Task 2).
- Produces:
```ts
export const HIDDEN_LINE = '... contenu masqué ...';
export interface FoldResult { text: string; visible: Frame[]; }   // visible = cadres dont l'en-tête reste dessiné, ids d'origine
export function foldText(text: string, frames: Frame[], folded: ReadonlySet<number>): FoldResult;
```
Règles :
- **Cadre réduit** : on garde l'en-tête et le `end`. Les lignes de `bodyStart` à `bodyEnd` sont remplacées, dans cet ordre, par :
  1. les déclarations de participants (voir l'écart assumé plus haut) ;
  2. `HIDDEN_LINE` ;
  3. `numberingDirective(état après le contenu masqué)`, si la numérotation est active ou a changé dans le contenu masqué.
- **`else` réduit** : seule sa branche est remplacée.
- **Cadres ignorés** : les ids dans `folded` dont le cadre a `hasNewpage`, et ceux déjà contenus dans un cadre réduit.
- **Participants déjà vus** : ils sont suivis en parcourant le texte complet dans l'ordre, contenus masqués compris.

- [ ] **Step 1: Tests** (`suite('foldText')`)
```ts
const T = '@startuml\nautonumber 10 5\nA -> B : un\nloop L\nA -> C : deux\nend\nA -> B : trois\n@enduml';
test('folded loop keeps header, declares hidden-first participant, restarts numbering', () => {
    const r = foldText(T, parseFrames(T), new Set([0]));
    assert.strictEqual(r.text, '@startuml\nautonumber 10 5\nA -> B : un\nloop L\nparticipant C\n... contenu masqué ...\nautonumber 20 5\nend\nA -> B : trois\n@enduml');
});
test('nothing folded returns the text unchanged with all frames visible', () => {
    const f = parseFrames(T);
    assert.deepStrictEqual(foldText(T, f, new Set()), { text: T, visible: f });
});
test('children of a folded frame are not visible; folded child inside stays in the set', () => {
    const t = 'loop A\nopt B\nx -> y\nend\nend';
    const r = foldText(t, parseFrames(t), new Set([0, 1]));
    assert.deepStrictEqual(r.visible.map(f => f.id), [0]);
});
test('else folds only its branch', () => {
    const t = 'alt ok\nA -> B : y\nelse ko\nA -> B : z\nend';
    assert.strictEqual(foldText(t, parseFrames(t), new Set([1])).text, 'alt ok\nA -> B : y\nelse ko\n... contenu masqué ...\nend');
});
test('frame with newpage is never folded', () => {
    const t = 'loop A\nx -> y\nnewpage\nend';
    assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text, t);
});
test('explicit declaration inside hidden content is kept verbatim', () => {
    const t = 'opt O\ndatabase "Base" as DB\nA -> DB : q\nend';
    assert.strictEqual(foldText(t, parseFrames(t), new Set([0])).text, 'opt O\ndatabase "Base" as DB\nparticipant A\n... contenu masqué ...\nend');
});
```
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(fold): collapse frames in final text`.

### Task 4: État des réductions (`foldState.ts`)

**Files:** Create `src/plantuml/fold/foldState.ts`, `test/unit/foldState.test.ts`

**Interfaces:**
- Consumes: `Frame` (Task 1).
- Produces:
```ts
export function frameKey(f: Frame): string;   // [...f.path, `${f.kind}:${f.label}`].join('\u0000')
export class FoldState {
    get ids(): ReadonlySet<number>;
    get size(): number;
    toggle(id: number): void;
    clear(): void;
    // Réaligne les ids sur une nouvelle liste de cadres (après un nouveau -preproc). Garde uniquement les réductions
    // dont le cadre est rattaché de façon certaine ; retourne true si quelque chose a été abandonné.
    remap(oldFrames: Frame[], newFrames: Frame[]): boolean;
    snapshot(): number[]; restore(ids: number[]): void;   // pour annuler la dernière bascule
}
```
Algorithme de `remap` : on calcule une plus longue sous-séquence commune (LCS) entre les suites `frameKey(old)` et `frameKey(new)`.
- Une réduction est conservée si son cadre ancien appartient à la LCS, et si cet appariement est unique : aucune autre LCS de même longueur n'apparie ce cadre ancien à un autre cadre nouveau. En pratique, on calcule la LCS par l'avant et par l'arrière, et on garde l'appariement seulement s'il est identique dans les deux.
- Toute autre réduction est abandonnée.
- Les listes de clés identiques sont le chemin rapide : ids inchangés.

- [ ] **Step 1: Tests** (`suite('foldState')`)
```ts
const frames = (t: string) => parseFrames(t);
const three = 'loop 3 fois\nend\nloop 3 fois\nend\nloop 3 fois\nend';
test('toggle and unchanged text keeps ids', () => {
    const s = new FoldState(); s.toggle(1);
    assert.strictEqual(s.remap(frames(three), frames(three)), false);
    assert.deepStrictEqual([...s.ids], [1]);
});
test('frame added above: fold follows its frame', () => {
    const s = new FoldState(); s.toggle(0);
    const t2 = 'opt nouveau\nend\nloop A\nend';
    s.remap(frames('loop A\nend'), frames(t2));
    assert.deepStrictEqual([...s.ids], [1]);
});
test('same-label siblings: ambiguous alignment drops the fold instead of moving it', () => {
    const s = new FoldState(); s.toggle(1);
    const dropped = s.remap(frames(three), frames(three.replace(/\nend$/, '\nend\nloop 3 fois\nend')));
    assert.strictEqual(dropped, true);
    assert.deepStrictEqual([...s.ids], []);
});
test('snapshot / restore', () => {
    const s = new FoldState(); s.toggle(2); const snap = s.snapshot(); s.toggle(4);
    s.restore(snap); assert.deepStrictEqual([...s.ids], [2]);
});
```
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(fold): fold state with safe remapping`.

### Task 5: En-têtes du SVG et zones (`svgHeaders.ts`)

**Files:** Create `src/plantuml/fold/svgHeaders.ts`, `test/unit/svgHeaders.test.ts`, fixture `test/testFixture/fold/autonumber.svg` (produced by the jar from the Task 6 source, see below)

**Interfaces:**
- Consumes: `Frame` (Task 1).
- Produces:
```ts
export interface SvgText { text: string; x: number; y: number; width: number; height: number; bold: boolean; }
export function diagramType(svg: string): string | undefined;      // valeur de data-diagram-type de la racine <svg>
export function svgTexts(svg: string): SvgText[];                  // ordre du document, entités XML décodées ; height = font-size, y du haut = y - font-size
export interface HeaderArea { frameId: number; x: number; y: number; width: number; height: number; }
// Associe dans l'ordre chaque cadre attendu (visible, de cette page) à ses textes gras d'en-tête ; undefined si un cadre n'est pas trouvé.
export function matchHeaders(texts: SvgText[], expected: Frame[]): HeaderArea[] | undefined;
export function areasHtml(areas: HeaderArea[], folded: ReadonlySet<number>, labels: { collapse: string; expand: string }, foldable: (id: number) => boolean): string;
```
Textes attendus pour un cadre :
- `loop` / `alt` / `opt` / `par` / `break` / `critical` : le mot-clé, puis `[label]` si le label n'est pas vide ;
- `else` : `[label]` ;
- `group` : le label, sinon `group`, puis l'éventuel `[second]`.

La comparaison ignore la casse et les espaces multiples. Les textes gras qui ne correspondent pas (numéros `autonumber`) sont sautés. La zone d'un cadre est le rectangle qui englobe ses textes d'en-tête.

`areasHtml` produit `<area shape="rect" coords="x1,y1,x2,y2" href="#" data-fold="ID" title="Réduire|Déplier">`, en arrondissant les coordonnées. Les cadres non réductibles (`foldable` faux) n'ont pas de zone.

- [ ] **Step 1: Tests** (`suite('svgHeaders')`)
```ts
const svg = fs.readFileSync(path.resolve(__dirname, '../../../test/testFixture/fold/autonumber.svg')).toString();
test('diagram type', () => assert.strictEqual(diagramType(svg), 'SEQUENCE'));
test('autonumber bold numbers are skipped; loop header matched', () => {
    const src = '@startuml\nautonumber 10 5 "<b>[000]"\nA -> B : un\nloop L\nA -> B : deux\nend\nautonumber 25 5 "<b>[000]"\nA -> B : trois\n@enduml';
    const areas = matchHeaders(svgTexts(svg), parseFrames(src))!;
    assert.deepStrictEqual(areas.map(a => a.frameId), [0]);
    assert.ok(areas[0].width > 28);   // couvre `loop` et `[L]`
});
test('missing header gives undefined', () => {
    assert.strictEqual(matchHeaders(svgTexts(svg), parseFrames('opt absent\nend')), undefined);
});
test('areas html', () => {
    assert.strictEqual(areasHtml([{ frameId: 3, x: 1.4, y: 2, width: 10, height: 5 }], new Set([3]), { collapse: 'Réduire', expand: 'Déplier' }, () => true),
        '<area shape="rect" coords="1,2,11,7" href="#" data-fold="3" title="Déplier">');
});
```
Fixture : rendre la source ci-dessus avec `java -jar "$PLANTUML_JAR" -tsvg -pipe < source > test/testFixture/fold/autonumber.svg`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (regexes on `<text …>…</text>`, no XML dependency). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(fold): read frame headers from svg`.

### Task 6: Oracle avec le jar (test d'intégration)

**Files:** Create `test/unit/foldJar.test.ts`, `test/testFixture/fold/main.puml`, `test/testFixture/fold/lib.puml`

Le test est sauté (`this.skip()`) si la variable d'environnement `PLANTUML_JAR` n'est pas définie ou si `java` est absent. Sur la machine de dev :
`PLANTUML_JAR=/home/romain/.local/share/containers/storage/overlay/12245453da6812c4c6ec104b9028a24b54a19779524a6ce72d47b3ec9402192e/diff/usr/local/bin/plantuml.jar`.

Contenu des fixtures :
- `lib.puml` : `!procedure $echange($n)` contenant `loop $n fois` / `A -> C : ping` / `end`.
- `main.puml` :
  - `@startuml` ;
  - `autonumber 10 5 "<b>[000]"` ;
  - `!include lib.puml` ;
  - `A -> B : un` ;
  - `$echange(3)` ;
  - `alt ok` / `B -> A : y` / `else ko` / `B -> A : z` / `end` ;
  - `$echange(3)` ;
  - `A -> B : fin` ;
  - `@enduml`.

Aide : `run(args, stdin, cwd)` lance `java -jar $PLANTUML_JAR` de façon synchrone (`child_process.spawnSync`).

- [ ] **Step 1: Tests**
```ts
test('preproc then fold: each procedure call is its own frame', () => {
    const final = run(['-preproc', '-pipe'], main, dir);
    assert.deepStrictEqual(parseFrames(final).map(f => [f.kind, f.label]), [['loop', '3 fois'], ['alt', 'ok'], ['else', 'ko'], ['loop', '3 fois']]);
});
test('folded render keeps visible message numbers and participant order', () => {
    const final = run(['-preproc', '-pipe'], main, dir);
    const plain = svgTexts(run(['-tsvg', '-pipe'], final, dir));
    const folded = foldText(final, parseFrames(final), new Set([0, 3]));
    const svg = run(['-tsvg', '-pipe'], folded.text, dir);
    const nums = (ts: SvgText[]) => ts.filter(t => /^\[\d{3}\]$/.test(t.text)).map(t => t.text);
    // messages visibles : un, y, z, fin → leurs numéros d'origine
    assert.deepStrictEqual(nums(svgTexts(svg)), nums(plain).filter(n => !['[015]', '[030]'].includes(n)));
    const heads = (ts: SvgText[]) => ts.filter(t => !t.bold && /^[ABC]$/.test(t.text)).map(t => t.text);
    assert.deepStrictEqual(heads(svgTexts(svg)), heads(plain));
    assert.deepStrictEqual(matchHeaders(svgTexts(svg), folded.visible)!.map(a => a.frameId), [0, 1, 2, 3]);
});
```
Vérifier d'abord, avec le jar, les numéros des messages masqués (`[015]` pour le premier ping, `[030]` pour le second) et corriger la liste s'ils diffèrent.
- [ ] **Step 2:** Run `PLANTUML_JAR=… npm run test:unit` → corrige Tasks 2 et 3 jusqu'au PASS ; sans `PLANTUML_JAR`, les tests sont `pending`.
- [ ] **Step 3:** Commit `test(fold): jar oracle for folding`.

### Task 7: Branchement dans l'aperçu

**Files:**
- Modify `src/plantuml/renders/local.ts` (extract the parameter construction from `createTask`, add `preprocess`)
- Create `src/plantuml/fold/foldController.ts` (VS Code side)
- Modify `src/providers/previewer.ts`
- Create `templates/js/fold.js`
- Modify `templates/preview.html` (script + `btnUnfoldAll` button in `#controls`) and `templates/js/preview.js` (calls)
- Modify `langs/lang.nls*.json`, `package.json`, `package-lock.json`, `readme_rva.md`

**Interfaces:**
- Consumes: Tasks 1 to 5.
- Produces:
```ts
// local.ts : même java, mêmes commandArgs, jarArgs, -Dplantuml.include.path et -charset utf-8 que le rendu ; un seul processus, -preproc -pipe, stdin = diagram.content.
localRender.preprocess(diagram: Diagram): RenderTask;   // promise résout [Buffer] du texte final
// foldController.ts
export class FoldController {
    state: FoldState;
    frames: Frame[] | undefined;       // du dernier -preproc réussi
    lastToggle: number[] | undefined;  // snapshot avant la dernière bascule (undefined si le rendu vient d'une frappe)
    // Diagramme à rendre : `diagram` lui-même si aucune réduction ; sinon un Diagram construit avec
    // new Diagram(folded.text, diagram.document, diagram.start, diagram.end).
    diagramToRender(diagram: Diagram, final: string | undefined): { diagram: Diagram; visible: Frame[] | undefined };
    // Zones à ajouter à la map de chaque page (une chaîne par page, '' si rien).
    pageAreas(svgPages: string[], visible: Frame[]): string[];
}
```

Flux de `doUpdate`, quand `config.render(diagram.parentUri) === "Local"` :
1. Lancer `preprocess(diagram)`. Ses processus sont ajoutés à `this.task.processes` pour que `killTasks` les arrête.
2. **Si aucune réduction** : rendu actuel en parallèle, sans changement.
3. **Si au moins une réduction** :
   - attendre le texte final ;
   - `state.remap(anciens frames, nouveaux)` ;
   - rendre `diagramToRender(...).diagram` avec `exportToBuffer(d, "svg")`.
4. **Pages et maps** : `result` contient les pages SVG puis les maps, dans l'ordre (voir `exportDiagram` et `combine`). Les zones de `pageAreas` sont injectées dans la map de la page correspondante (`'<map></map>'` → `'<map>…</map>'`), après le remplacement existant `'<area '` → `'<area target="_blank"'`, pour qu'elles n'ouvrent pas de lien externe.
5. **Échec du rendu réduit** :
   - après un clic (`lastToggle` défini) : `state.restore(lastToggle)`, on garde `this.images`, et `updateWebView` affiche la bulle `localize(61)` ;
   - sinon : `state.clear()` puis nouveau rendu normal.
6. **Échec de `-preproc`** : comportement actuel, sans zone.

Messages du webview, gérés dans le listener existant de `previewer.ts` :
- `{action: "toggleFold", id}` : on refuse si le cadre a `hasNewpage`. Sinon `lastToggle = state.snapshot()`, `state.toggle(id)`, puis `update(false)`.
- `{action: "unfoldAll"}` : `state.clear()`, puis `update(false)`.

`TargetChanged`, `reset()` et la fermeture de l'aperçu appellent `state.clear()`, et mettent `frames` et `lastToggle` à `undefined`.

`settings` du webview reçoit :
- `hasFolds: state.size > 0`, pour afficher `btnUnfoldAll` ;
- `tip` : texte de la bulle à afficher une fois, ou `''` ;
- les libellés `localize(58..60)`.

`fold.js`, sur le modèle de `hyperlink.js` :
- des écouteurs en phase de capture sur `#image-container` (`mousedown`, `mouseup`, `click`) ;
- si `e.target.dataset.fold` est défini : `preventDefault`, `stopImmediatePropagation`, et, au `click` seulement, `vscode.postMessage({action: 'toggleFold', id: Number(...)})` ;
- le style CSS `area[data-fold] { cursor: pointer; }` ;
- `btnUnfoldAll` envoie `unfoldAll` ;
- si `settings.tip` est défini, `showTip(settings.tip, 2500)`.

- [ ] **Step 1:** `local.ts` : extraire `private params(diagram, index?): string[]` et ajouter `preprocess`. Vérification : `npx tsc -p ./ --noEmit` sans erreur, et `npm run test:unit` PASS. L'export et l'aperçu restent identiques : le code de construction des paramètres est déplacé, pas modifié.
- [ ] **Step 2:** `foldController.ts` + `previewer.ts` (flux ci-dessus). Vérification : compilation sans erreur.
- [ ] **Step 3:** `fold.js`, `preview.html`, `preview.js`, `preview.css`. Vérification : compilation, puis smoke test dans le navigateur. On ouvre `templates/preview.html` rempli avec un SVG du jar et une map contenant une `<area data-fold>`. On vérifie, à défaut de VS Code, que le clic appelle `postMessage` avec un mock et ne zoome pas.
- [ ] **Step 4:** Textes `langs/lang.nls*.json` (indices 58 à 61), version `2.18.1+RVA.6`, entrée `readme_rva.md`. Elle décrit :
  - le clic sur l'en-tête, `else`, « Tout déplier » ;
  - le cas « cadre non réductible » ;
  - les numéros conservés ;
  - le rendu local seulement ;
  - les réductions oubliées à la fermeture.
- [ ] **Step 5:** `npm run test:unit` (et avec `PLANTUML_JAR`) PASS ; build du `.vsix` (procédure habituelle : retirer temporairement la ligne 5 du README, `npx --yes @vscode/vsce package --allow-missing-repository`, `git checkout README.md`).
- [ ] **Step 6:** Commit `feat(fold): collapse sequence frames from the preview, version RVA.6`.
- [ ] **Step 7:** Liste de vérifications manuelles pour l'utilisateur (VS Code) :
  - réduire et déplier un `loop` direct, un `loop` venant d'une procédure appelée deux fois, un `else` ;
  - « Tout déplier » ;
  - numéros conservés ;
  - zoom et page conservés ;
  - un diagramme d'activité ne présente aucune zone ;
  - un cadre avec `return` à cheval affiche la bulle.
