# Coloration — configuration externe — Plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Retirer toute règle/couleur du plugin ; toute la coloration vient du réglage objet `plantuml.coloration` du `settings.json`, documenté avec un exemple.

**Architecture:** Une fonction pure `readColorationConfig` (dans `coloring.ts`) valide l'objet du réglage ; `colorRanges` est inchangé sauf `variableColor` devenu optionnel ; `colorizer.ts` lit `plantuml.coloration` et ne colore rien si la config est absente.

**Tech Stack:** TypeScript 4.8, API VS Code `^1.57.0`, Mocha (`npm run test:unit`).

**Spec:** `docs/superpowers/specs/2026-12-05-plantuml-coloration-config-design.md`

## Global Constraints

- Réglage unique `plantuml.coloration` (objet, défaut `{}`), champs `enabled` (défaut true), `variables`, `default` (`#RRGGBB`), `rules` (`{startsWith?, contains?, color}`).
- Aucune règle ni couleur dans `src/` ni dans les défauts de `package.json` ; anciens réglages `plantuml.coloration.enabled|variableColor|defaultColor|nameRules` supprimés (package.json et package.nls*.json).
- Sans config : aucune coloration. Entrée invalide : ignorée.
- Version `2.18.1+RVA.3`.

## Review Focus

1. **Réglage absent ou `{}`** : aucune décoration. → test Task 1 (`readColorationConfig(undefined)` / `({})` → `undefined`).
2. **`enabled: false` avec des règles** : aucune coloration. → test Task 1.
3. **`variables` invalide (`"violet"`) avec règles valides** : règles appliquées, variables non colorées. → test Task 1.
4. **Exemple documenté** : se lit sans perte (6 règles, 2 couleurs). → test Task 1 (lit `exemples/coloration.settings.json`).
5. **Aucune valeur par défaut cachée** : `package.json` n'a que `plantuml.coloration` avec défaut `{}`. → test Task 1.

---

### Task 1: Lecture de la configuration (`coloring.ts`) + exemple

**Files:** Modify `src/plantuml/navigation/coloring.ts`, `test/unit/coloring.test.ts` ; Create `exemples/coloration.settings.json`

**Interfaces:**
- Produces:
```ts
export interface ColorationConfig { rules: NameRule[]; variables?: string; default?: string; }
export function readColorationConfig(raw: unknown): ColorationConfig | undefined;
// undefined si raw n'est pas un objet, si enabled === false, ou si ni rules valides, ni variables, ni default valides
export function colorRanges(file, text, source, rules: NameRule[], variableColor?: string, defaultColor?: string): ColoredRange[];
```
- Removes: `DEFAULT_NAME_RULES`, `DEFAULT_VARIABLE_COLOR`, `DEFAULT_PROCEDURE_COLOR`.

`exemples/coloration.settings.json` : objet JSON valide `{ "plantuml.coloration": { "variables": "#B267E6", "default": "#D16D9E", "rules": [ les 6 règles ihm/log/exigence/adu/Nok/Ok avec leurs couleurs ] } }`.

- [ ] **Step 1: Tests.** Dans `coloring.test.ts`, remplacer l'import des constantes par la lecture de l'exemple :
```ts
const example = readColorationConfig(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../exemples/coloration.settings.json'), 'utf8'))['plantuml.coloration'])!;
const RULES = example.rules, VAR = example.variables!, DEF = example.default!;
```
et utiliser `RULES`/`VAR`/`DEF` partout où les constantes étaient utilisées. Ajouter :
```ts
test('example config reads back the current RVA configuration', () => {
    assert.strictEqual(RULES.length, 6);
    assert.deepStrictEqual(RULES[0], { startsWith: 'ihm', color: '#4FAF6D' });
    assert.deepStrictEqual(RULES[5], { contains: 'Ok', color: '#4FAF6D' });
    assert.strictEqual(VAR, '#B267E6'); assert.strictEqual(DEF, '#D16D9E');
});
test('readColorationConfig: absent, empty or disabled gives no coloring', () => {
    assert.strictEqual(readColorationConfig(undefined), undefined);
    assert.strictEqual(readColorationConfig({}), undefined);
    assert.strictEqual(readColorationConfig({ enabled: false, rules: [{ startsWith: 'a', color: '#112233' }] }), undefined);
    assert.strictEqual(readColorationConfig('x'), undefined);
});
test('readColorationConfig: invalid fields are dropped, valid ones kept', () => {
    assert.deepStrictEqual(readColorationConfig({ variables: 'violet', rules: [{ startsWith: 'a', color: '#112233' }] }),
        { rules: [{ startsWith: 'a', color: '#112233' }] });
    assert.deepStrictEqual(readColorationConfig({ default: '#D16D9E' }), { rules: [], default: '#D16D9E' });
});
test('package.json declares only plantuml.coloration with an empty default', () => {
    const props = /* contributes.configuration properties of package.json */;
    assert.deepStrictEqual(Object.keys(props).filter(k => k.startsWith('plantuml.coloration')), ['plantuml.coloration']);
    assert.deepStrictEqual(props['plantuml.coloration'].default, {});
});
```
- [ ] **Step 2:** `npm run test:unit` → FAIL.
- [ ] **Step 3:** Implémenter `readColorationConfig`, retirer les constantes, rendre `variableColor` optionnel ; `package.json` : remplacer les 4 réglages par `plantuml.coloration` (type object, défaut `{}`, `additionalProperties: false`, propriétés `enabled` boolean, `variables`/`default` string pattern `^#[0-9A-Fa-f]{6}$`, `rules` array d'objets `{startsWith, contains, color}` avec `required: ["color"]`), description `%plantuml.configuration.coloration%` ; `package.nls.json`/`package.nls.fr.json` : retirer les 4 anciennes clés, ajouter la nouvelle (FR : « Coloration des procédures, fonctions et variables : règles et couleurs. Aucune coloration sans ce réglage. Voir readme_rva.md. »).
- [ ] **Step 4:** `npm run test:unit` → PASS.
- [ ] **Step 5:** Commit `"feat(coloration): all rules from the plantuml.coloration setting"`.

### Task 2: Colorizer, documentation, version, paquet

**Files:** Modify `src/providers/colorizer.ts`, `readme_rva.md`, `package.json`, `package-lock.json`

- `colorizer.ts` : `const config = readColorationConfig(conf.get('coloration'))` ; si `undefined` → vider les décorations ; sinon `colorRanges(..., config.rules, config.variables, config.default)`.
- `readme_rva.md` : entrée `## 2.18.1+RVA.3` en tête (règles retirées du plugin, réglage unique, anciens réglages supprimés → recopier l'exemple) ; section `## Configurer la coloration` (où placer : Paramètres utilisateur ou `.vscode/settings.json` du projet ; le réglage projet remplace l'objet utilisateur en entier ; format ; tableau des champs ; règles acceptées : casse ignorée, `contains` = mot entier avec exemples, ordre = priorité, `startsWith`+`contains` = les deux ; couleurs `#RRGGBB` ; erreurs courantes : virgule finale, couleur sans `#`, anciens réglages ; exemple complet = contenu de `exemples/coloration.settings.json`). Mettre à jour la section RVA.2 pour signaler que ses valeurs sont désormais l'exemple, pas des défauts.
- Version `2.18.1+RVA.3` (package.json, package-lock.json racine et `packages[""]`).
- [ ] **Step 1:** Implémenter ; `npm run compile && npm run test:unit` → PASS.
- [ ] **Step 2:** Smoke node : `colorRanges` sur `test/testFixture/coloration/main.puml` avec la config lue depuis l'exemple → mêmes couleurs qu'en RVA.2 ; avec `readColorationConfig({})` → `undefined`.
- [ ] **Step 3:** `.vsix` (ligne 5 du README retirée temporairement) → `plantuml-2.18.1+RVA.3.vsix` ; commit `"feat(coloration): read plantuml.coloration, docs, version RVA.3"`.
