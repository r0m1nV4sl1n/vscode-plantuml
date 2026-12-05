# Coloration PlantUML — Révision 1 — Plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Règles de nom insensibles à la casse (« contient » = mot entier) et couleur par défaut rose pour les procédures/fonctions sans règle.

**Architecture:** Changement limité à `colorForName`/`colorRanges` (module pur, testé) et à la lecture d'un nouveau réglage dans `providers/colorizer.ts`.

**Tech Stack:** TypeScript 4.8, API VS Code `^1.57.0`, Mocha (`npm run test:unit`).

**Spec:** `docs/superpowers/specs/2026-12-05-plantuml-coloration-design.md` (section « Révision 1 »)

## Global Constraints

- `startsWith` : préfixe insensible à la casse. `contains` : insensible à la casse, mot entier (début/fin du nom, `_`, frontière camelCase).
- Priorité inchangée : règles dans l'ordre, première qui correspond ; sinon couleur par défaut.
- Couleur par défaut `#D16D9E`, réglage `plantuml.coloration.defaultColor` ; `""` = aucune ; invalide = `#D16D9E`.
- Version reste `2.18.1+RVA.2`.

## Review Focus

1. **`Nok` en majuscules/minuscules dans un nom à préfixe** (`$IHMValiderNOK`) : vert (préfixe). → test Task 1.
2. **Mot `Ok` collé à des minuscules** (`$token`, `$okay`, `$book`) : couleur par défaut, pas vert. → test Task 1.
3. **`defaultColor: ""`** : procédure sans règle non colorée. → test Task 1 (paramètre `undefined`).
4. **Variables jamais colorées en rose** (la couleur par défaut ne concerne que procédures/fonctions). → test Task 1.
5. **Nom sans `$` dans un libellé** reste non coloré même avec couleur par défaut. → test Task 1.

---

### Task 1: Règles insensibles à la casse et couleur par défaut (`coloring.ts`)

**Files:** Modify `src/plantuml/navigation/coloring.ts`, `test/unit/coloring.test.ts`

**Interfaces:**
- Produces: `export const DEFAULT_PROCEDURE_COLOR = '#D16D9E';` ; `colorRanges(file, text, source, rules, variableColor, defaultColor?: string): ColoredRange[]` (appelant sans `defaultColor` = pas de couleur par défaut, comportement actuel) ; `colorForName` inchangée en signature.

Mot entier pour `contains` (sur le nom sans `$`, `n` = longueur du texte, occurrence en `p`, comparaison en minuscules) : début OK si `p == 0`, ou `name[p-1] == '_'`, ou (`name[p]` majuscule et `name[p-1]` minuscule ou chiffre) ; fin OK si `p+n == name.length`, ou `name[p+n] == '_'`, ou `name[p+n]` majuscule ou chiffre. Essayer toutes les occurrences.

- [ ] **Step 1: Tests** (ajouter à `suite('coloring')`, modifier les deux assertions existantes `$checkOK` → `'#4FAF6D'` et `$IhmX` → `'#4FAF6D'`) :
```ts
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
```
- [ ] **Step 2:** `npm run test:unit` → FAIL.
- [ ] **Step 3:** Implémenter dans `coloring.ts`.
- [ ] **Step 4:** `npm run test:unit` → PASS (tous).
- [ ] **Step 5:** `git commit -m "feat(coloration): case-insensitive rules, whole-word contains, default color"`

### Task 2: Réglage et paquet

**Files:** Modify `src/providers/colorizer.ts`, `package.json`, `package.nls.json`, `package.nls.fr.json`, `test/testFixture/coloration/main.puml`

- `package.json` : `plantuml.coloration.defaultColor` (`string`, `scope: resource`, défaut `"#D16D9E"`, `pattern: "^(#[0-9A-Fa-f]{6})?$"`), après `variableColor`. Description FR : « Couleur des procédures et fonctions qui ne correspondent à aucune règle (vide = aucune couleur). » ; EN équivalente. Description `nameRules` FR/EN : « casse ignorée ; "contains" = mot entier ».
- `colorizer.ts` : lire `coloration.defaultColor` ; `""` → `undefined` ; invalide → `DEFAULT_PROCEDURE_COLOR` ; passer à `colorRanges`.
- Fixture : ajouter `$IHMMajuscules()`, `$controle_OK()`, `$tokenCheck()` (déclaration + appel).
- [ ] **Step 1:** Implémenter ; `npm run compile && npm run test:unit` → PASS.
- [ ] **Step 2:** Smoke node sur la fixture : `$IHMMajuscules` vert, `$controle_OK` vert, `$tokenCheck` et `$sansRegle` rose.
- [ ] **Step 3:** `.vsix` (ligne 5 du README retirée temporairement) → `plantuml-2.18.1+RVA.2.vsix` ; commit `"feat(coloration): default color setting"`.
