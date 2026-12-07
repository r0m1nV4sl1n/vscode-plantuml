# Ctrl+clic sur `!include` — Plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ctrl+clic / F12 sur le chemin d'un `!include` ouvre le fichier inclus.

**Architecture:** Fonction pure `includeAt` dans `parser.ts` ; `DefinitionNavigator` renvoie un `LocationLink` vers le fichier résolu par `createFileSource()`.

**Tech Stack:** TypeScript 4.8, API VS Code `^1.57.0`, Mocha (`npm run test:unit`).

**Spec:** `docs/superpowers/specs/2026-12-07-plantuml-include-link-design.md`

## Global Constraints
- Directives : `include`, `include_once`, `include_many`, `includesub` ; zone = chemin entier (avec `!BLOC`).
- Introuvable / `<stdlib>` / URL / ligne commentée : rien.
- Comportement existant du Ctrl+clic sur les noms inchangé.
- Version `2.18.1+RVA.4`.

## Review Focus
1. **Curseur sur le mot-clé `!include`** : pas de lien (le comportement noms reste). → test Task 1.
2. **Ligne commentée `' !include a.puml`** : rien. → test Task 1.
3. **Espaces en fin de ligne / indentation** : zone exacte du chemin. → test Task 1.
4. **`!includesub` avec bloc absent du fichier** : ouvre le fichier en ligne 0. → Task 2 (smoke).
5. **Chemin introuvable** : aucun saut, pas d'erreur. → Task 2 (smoke).

---

### Task 1: `includeAt` (parser.ts)

**Files:** Modify `src/plantuml/navigation/parser.ts`, `test/unit/parser.test.ts`

**Interfaces:** Produces
`export function includeAt(lineText: string, character: number): { kind: IncludeKind; target: string; sub?: string; start: number; end: number } | undefined;`
(`start`/`end` = bornes du chemin tel qu'écrit, `!BLOC` compris, sans espaces de fin ; `undefined` si la ligne n'est pas un include, est commentée, ou si `character` est hors `[start, end]`).

- [ ] **Step 1: Tests**
```ts
test('includeAt: path range and target', () => {
    assert.deepStrictEqual(includeAt('!include xxxx/yyyy.puml', 12), { kind: 'include', target: 'xxxx/yyyy.puml', start: 9, end: 23 });
    assert.deepStrictEqual(includeAt('  !include_once a.puml  ', 17), { kind: 'include_once', target: 'a.puml', start: 16, end: 22 });
    assert.deepStrictEqual(includeAt('!includesub lib.puml!PART', 14), { kind: 'includesub', target: 'lib.puml', sub: 'PART', start: 12, end: 25 });
    assert.deepStrictEqual(includeAt('!include_many m.puml', 20), { kind: 'include_many', target: 'm.puml', start: 14, end: 20 });
});
test('includeAt: keyword, comment and other lines give nothing', () => {
    assert.strictEqual(includeAt('!include a.puml', 3), undefined);
    assert.strictEqual(includeAt("' !include a.puml", 12), undefined);
    assert.strictEqual(includeAt('$toto()', 1), undefined);
});
```
- [ ] **Step 2:** `npm run test:unit` → FAIL.
- [ ] **Step 3:** Implémenter `includeAt` (même expression que `INCLUDE_REG`, même découpage `!BLOC` que `parse`).
- [ ] **Step 4:** `npm run test:unit` → PASS.
- [ ] **Step 5:** commit `"feat(include-link): locate include path under cursor"`.

### Task 2: Ctrl+clic, doc, version, paquet

**Files:** Modify `src/providers/definition.ts`, `readme_rva.md`, `package.json`, `package-lock.json`; Create `test/testFixture/navigation/lib/sub.puml` (bloc `!startsub PART`), ligne `!includesub lib/sub.puml!PART` dans `test/testFixture/navigation/main.puml`.

- `provideDefinition` : si `includeAt(ligne, position.character)` → `createFileSource().resolve(target, document.uri.fsPath)` ; introuvable → `[]` ; sinon ligne cible = `subs[sub].startLine - 1` si `includesub` et bloc trouvé (via `parse(source.read(fichier))`), sinon 0 ; renvoyer `[{ originSelectionRange: Range(ligne, start, ligne, end), targetUri, targetRange: Range(l,0,l,0) }]` (`vscode.LocationLink`). Sinon, comportement actuel. Type de retour `vscode.Location[] | vscode.LocationLink[]`.
- `readme_rva.md` : entrée `## 2.18.1+RVA.4` en tête.
- Version `2.18.1+RVA.4`.
- [ ] **Step 1:** Implémenter ; `npm run compile && npm run test:unit` → PASS.
- [ ] **Step 2:** Smoke node : `includeAt` + résolution disque sur la fixture → `lib/a.puml` ligne 0, `lib/sub.puml` ligne du `!startsub`, chemin inexistant → introuvable.
- [ ] **Step 3:** `.vsix` → `plantuml-2.18.1+RVA.4.vsix` ; commit `"feat(include-link): Ctrl+click on include opens the file, version RVA.4"`.
