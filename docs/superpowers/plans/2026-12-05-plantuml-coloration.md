# Coloration PlantUML — Plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colorer avec des couleurs exactes les noms de procédures/fonctions (selon des règles de nommage) et les variables PlantUML, quel que soit le thème.

**Architecture:** Un module pur `coloring.ts` calcule, à partir du texte et de la chaîne d'includes (réutilise `parse` et `expand` de la navigation), la liste des plages à colorer. Un fournisseur VS Code mince (`providers/colorizer.ts`) lit les réglages, recalcule de façon différée et applique des `TextEditorDecorationType` (une par couleur).

**Tech Stack:** TypeScript 4.8, API VS Code `^1.57.0`, Mocha (UI `tdd`, `npm run test:unit`).

**Spec:** `docs/superpowers/specs/2026-12-05-plantuml-coloration-design.md`

## Global Constraints

- Langage `plantuml` uniquement ; Markdown et autres langages non concernés.
- Seul le nom est coloré (avec son `$`), jamais `!procedure`, parenthèses ou arguments.
- Règles par défaut, dans cet ordre, première qui correspond, casse respectée, nom sans `$` :
  `startsWith ihm → #4FAF6D`, `startsWith log → #E8794A`, `startsWith exigence → #3E9EC9`,
  `startsWith adu → #E0B23C`, `contains Nok → #E85A4F`, `contains Ok → #4FAF6D`.
- Variables (globales, locales, paramètres) : `#B267E6`, y compris dans les chaînes.
- Seuls les noms **définis** dans le fichier ou sa chaîne d'includes sont colorés.
- Réglages : `plantuml.coloration.enabled` (défaut `true`), `plantuml.coloration.variableColor`
  (défaut `"#B267E6"`), `plantuml.coloration.nameRules` (défaut = règles ci-dessus).
- `coloring.ts` n'importe ni `vscode` ni `fs`. Navigation, Outline et grammaire inchangées.
- Version finale du paquet : `2.18.1+RVA.2`.

## Review Focus

1. **Nom au préfixe d'une règle mais non défini** (`ihmTexte(` dans un libellé de diagramme) : non coloré. → test Task 1 (`unknown names followed by ( are not colored`).
2. **Réglage invalide** (`"color": "vert"`, règle sans `startsWith`/`contains`, valeur non-tableau) : la règle est ignorée, pas d'exception. → test Task 1 (`sanitizeRules`).
3. **Procédure définie dans un autre bloc `@startuml` du même fichier** : non colorée à l'appel (même portée que la navigation). → test Task 1.
4. **Fins de ligne CRLF** : colonnes identiques à LF. → test Task 1.
5. **Variable locale utilisée après la fin de sa procédure** : non colorée (n'est pas une globale). → test Task 1.

---

### Task 1: Calcul des plages colorées (`coloring.ts`)

**Files:**
- Modify: `src/plantuml/navigation/parser.ts` (ajouter `codeLines`)
- Create: `src/plantuml/navigation/coloring.ts`
- Create: `test/unit/coloring.test.ts`

**Interfaces:**
- Consumes: `parse`, `ParsedFile`, `Definition` (parser) ; `expand`, `FileSource` (includeGraph).
- Produces:
```ts
// parser.ts
export function codeLines(text: string): boolean[]; // true = ligne non commentée (mêmes règles que parse)
// coloring.ts
export interface NameRule { startsWith?: string; contains?: string; color: string; }
export const DEFAULT_NAME_RULES: NameRule[];        // les 6 règles des Global Constraints, dans l'ordre
export const DEFAULT_VARIABLE_COLOR = '#B267E6';
export function sanitizeRules(raw: unknown): NameRule[];   // garde les entrées objet avec color /^#[0-9A-Fa-f]{6}$/ et startsWith ou contains string non vide
export function colorForName(name: string, rules: NameRule[]): string | undefined; // retire le `$` initial
export interface ColoredRange { line: number; start: number; end: number; color: string; }
export function colorRanges(file: string, text: string, source: FileSource, rules: NameRule[], variableColor: string): ColoredRange[];
```

Algorithme de `colorRanges` : portées = chaque bloc `diagrams` + les lignes hors bloc (tout le fichier s'il n'y a aucun bloc). Pour chaque portée, `expand(file, text, <une ligne de la portée>, source).ordered` donne les noms connus : `callables` (kind procedure/function) et `globals` (kind global). Parcourir chaque ligne de la portée où `codeLines` est vrai ; pour chaque identifiant (`\$?[A-Za-z_][A-Za-z0-9_]*`) : s'il est dans `callables` → `colorForName` (rien si `undefined`) ; sinon, s'il commence par `$` et est un paramètre/local de la procédure/fonction de `parsed.definitions` qui contient la ligne, ou s'il est dans `globals` → `variableColor`. Résultat trié par ligne puis colonne.

- [ ] **Step 1: Écrire les tests (`suite('coloring')`)**, avec un `FileSource` en mémoire local au fichier (`'/r/lib.puml': '!procedure $logTrace()\n!endprocedure'`) :

```ts
const G = '#4FAF6D', V = '#B267E6';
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
    assert.deepStrictEqual(ranges('!function $aduF()\n!return 1\n!endfunction'), [{ line: 0, start: 10, end: 15, color: '#E0B23C' }]);
});
test('procedure from an included file is colored at the call', () => {
    assert.deepStrictEqual(ranges('!include lib.puml\n$logTrace()'), [{ line: 1, start: 0, end: 9, color: '#E8794A' }]);
});
test('unknown names followed by ( are not colored', () => {        // Review Focus 1
    assert.deepStrictEqual(ranges('@startuml\nihmTexte(1)\n$ihmZ()\n@enduml'), []);
});
test('variables: globals, params and locals in violet, also in strings', () => {
    assert.deepStrictEqual(ranges('!$g = 1\n!procedure $p($a)\n!local $l\nnote "$g $a $l"\n!endprocedure').map(r => [r.line, r.start, r.color]),
        [[0, 1, V], [1, 14, V], [2, 7, V], [3, 6, V], [3, 9, V], [3, 12, V]]);
});
test('local used after its procedure is not colored', () => {       // Review Focus 5
    assert.deepStrictEqual(ranges('!procedure $p()\n!local $l\n!endprocedure\n$l').filter(r => r.line === 3), []);
});
test('procedure of another @startuml block is not colored', () => { // Review Focus 3
    const r = ranges('@startuml\n!procedure $ihmA()\n!endprocedure\n@enduml\n@startuml\n$ihmA()\n@enduml');
    assert.deepStrictEqual(r.map(x => x.line), [1]);
});
test('commented lines are ignored', () => {
    assert.deepStrictEqual(ranges("!procedure $ihmA()\n!endprocedure\n' $ihmA()\n/'\n$ihmA()\n'/").map(r => r.line), [0]);
});
test('CRLF gives same columns as LF', () => {                        // Review Focus 4
    assert.deepStrictEqual(ranges('!procedure $ihmA()\r\n!endprocedure\r\n$ihmA()'),
        ranges('!procedure $ihmA()\n!endprocedure\n$ihmA()'));
});
test('codeLines', () => {
    assert.deepStrictEqual(codeLines("a\n' b\n/'\nc\n'/\nd"), [true, false, false, false, false, true]);
});
```
(`ranges(text) = colorRanges('/r/main.puml', text, mem, DEFAULT_NAME_RULES, DEFAULT_VARIABLE_COLOR)`.)

- [ ] **Step 2:** `npm run test:unit` → FAIL (module `coloring` introuvable).
- [ ] **Step 3:** Implémenter `codeLines` (même logique de commentaires que `parse` : la factoriser pour que `parse` l'utilise, sans changer son comportement) puis `coloring.ts`.
- [ ] **Step 4:** `npm run test:unit` → tous PASS (les 25 tests existants inclus).
- [ ] **Step 5:** `git add src/plantuml/navigation test/unit && git commit -m "feat(coloration): compute colored ranges"`

---

### Task 2: Application dans VS Code (`providers/colorizer.ts` + réglages)

**Files:**
- Create: `src/providers/colorizer.ts`
- Modify: `src/extension.ts` (import + `new Colorizer()` après `new DefinitionNavigator()`)
- Modify: `package.json` (`contributes.configuration.properties` : les 3 réglages)
- Modify: `package.nls.json`, `package.nls.fr.json` (descriptions `%plantuml.configuration.coloration.*%`)
- Create: `test/testFixture/coloration/main.puml` (une procédure de chaque règle, `Ok`, `Nok`, une sans règle, une globale, une locale, un paramètre)

**Interfaces:**
- Consumes: `colorRanges`, `sanitizeRules`, `DEFAULT_NAME_RULES`, `DEFAULT_VARIABLE_COLOR` (Task 1) ; `createFileSource()` (vscodeSource) ; `languageid`.
- Produces: `export class Colorizer extends vscode.Disposable`.

Comportement : à la construction, s'abonne à `onDidChangeVisibleTextEditors`, `onDidChangeTextDocument` (différé 200 ms par document via `setTimeout` annulé à chaque frappe), `onDidChangeConfiguration` (si `e.affectsConfiguration('plantuml.coloration')` : dispose toutes les décorations puis réapplique), puis colore les éditeurs visibles. Pour un éditeur `plantuml` : lire `getConfiguration('plantuml', uri)` (`coloration.enabled`, `sanitizeRules(coloration.nameRules)`, `coloration.variableColor` validée sinon défaut) ; si désactivé, vider les décorations. Une `TextEditorDecorationType` par couleur (`{ color }`), gardée dans une `Map<string, TextEditorDecorationType>` ; `setDecorations` sur chaque type connu (tableau vide pour les couleurs absentes). `dispose` libère abonnements, minuteries et types.
Réglages `package.json` (`scope: "resource"`) : `enabled` boolean `true` ; `variableColor` string `"#B267E6"` ; `nameRules` array d'objets `{startsWith?, contains?, color}` avec le défaut exact des Global Constraints.
Descriptions FR : « Active la coloration des noms de procédures, fonctions et variables. », « Couleur des variables globales et locales. », « Règles de couleur des noms de procédures et fonctions, dans l'ordre : la première qui correspond s'applique (nom sans $, casse respectée). » ; EN équivalentes dans `package.nls.json`.

- [ ] **Step 1:** Implémenter `colorizer.ts`, enregistrement, réglages, descriptions, fixture.
- [ ] **Step 2:** `npm run compile && npm run test:unit` → compilation OK, tests PASS.
- [ ] **Step 3:** Smoke test sans interface : script node qui appelle `colorRanges` sur `test/testFixture/coloration/main.puml` avec un `FileSource` disque et affiche nom → couleur ; chaque nom a la couleur attendue.
- [ ] **Step 4: Vérification manuelle (utilisateur, Extension Development Host ou `.vsix`)** : couleurs exactes sur la fixture, mise à jour pendant la frappe, réglage `plantuml.coloration.enabled: false` → plus de couleurs, changement de `variableColor` → appliqué sans recharger.
- [ ] **Step 5:** `git add src package.json package.nls.json package.nls.fr.json test/testFixture/coloration && git commit -m "feat(coloration): decorate names in PlantUML editors"`

---

### Task 3: Version et paquet

- [ ] **Step 1:** Version `2.18.1+RVA.2` dans `package.json` et `package-lock.json` (racine et `packages[""]`).
- [ ] **Step 2:** `npm run test:unit` → PASS.
- [ ] **Step 3:** Construire le `.vsix` (retirer temporairement la ligne 5 du README, badge SVG refusé par vsce, puis `git checkout README.md`) : `npx @vscode/vsce package --allow-missing-repository` → `plantuml-2.18.1+RVA.2.vsix`.
- [ ] **Step 4:** `git commit -am "chore: version 2.18.1+RVA.2"`
