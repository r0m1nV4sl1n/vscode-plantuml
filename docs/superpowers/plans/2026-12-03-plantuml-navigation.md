# Navigation PlantUML (Outline + Ctrl+clic) — Plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter à l'extension VS Code PlantUML le « Go to Definition » (Ctrl+clic / F12) sur procédures, fonctions et variables à travers la chaîne d'`!include`, et un Outline listant ces définitions.

**Architecture:** Trois modules purs (sans `import 'vscode'`, testés unitairement avec Mocha hors VS Code) : un analyseur de lignes (`parser.ts`), le déroulé des includes dans l'ordre du préprocesseur (`includeGraph.ts`), la règle de résolution (`resolve.ts`). Une fine couche VS Code (`vscodeSource.ts`, `providers/definition.ts`, `providers/symboler.ts`) branche ces modules sur l'éditeur et réutilise la résolution de chemins existante d'`include.ts`.

**Tech Stack:** TypeScript 4.8, API VS Code `^1.57.0`, Mocha (UI `tdd`), Node.js ≥ 16.

**Spec:** `docs/superpowers/specs/2026-12-03-plantuml-navigation-design.md`

## Global Constraints

- API VS Code `^1.57.0` (ne pas relever `engines.vscode`).
- Les modules de `src/plantuml/navigation/` sauf `vscodeSource.ts` n'importent jamais `vscode` ni `fs` : tout accès fichier passe par l'interface `FileSource`.
- Le comportement existant ne change pas : Outline des langages autres que `plantuml`, complétion, signatures, aperçu, export. `getSearchPaths` / `findFile` sont exportés sans modification de comportement.
- Includes ignorés : cible commençant par `<` (stdlib) ou par `http://` / `https://`.
- Hors périmètre : `!define`/`!definelong`, chemins d'include calculés, recherche hors chaîne d'includes.
- Correspondance des noms exacte et sensible à la casse, `$` compris (`$f` ≠ `f`). Mots-clés (`!procedure`, `!include`…) insensibles à la casse, indentation autorisée.
- Numéros de ligne et colonnes : base 0 partout (comme VS Code).

## Review Focus

1. **Définitions et includes commentés** (`' !procedure $x()` ou dans un bloc `/' … '/`) : ignorés. → test dans Task 2.
2. **Boucle d'include** (`a` inclut `b` qui inclut `a`) : pas de récursion infinie, chaque fichier visité une fois. → test dans Task 3.
3. **Cible d'include introuvable, stdlib `<C4/C4>` ou URL** : ignorée sans erreur, le reste de la chaîne continue d'être suivi. → test dans Task 3.
4. **Fins de ligne CRLF** (fichiers Windows) : lignes et colonnes identiques à LF, aucun `\r` dans les noms. → test dans Task 2.
5. **Curseur sur un nom dans une chaîne ou après `$`** (`"$titre"`, curseur sur le `$` lui-même) : `wordAt` renvoie le nom complet avec `$`. → test dans Task 2.

---

### Task 0: Environnement et fork (actions de l'utilisateur)

Rien à coder. Node.js et `gh` ne sont **pas** installés sur la machine ; Java l'est.

- [ ] **Step 1:** L'utilisateur installe Node.js ≥ 16 (ex. `nvm install 20`). Vérifier : `node -v && npm -v`.
- [ ] **Step 2:** Avec l'accord explicite de l'utilisateur : forker `qjebbs/vscode-plantuml` sur son compte GitHub (interface web, ou `gh repo fork qjebbs/vscode-plantuml --clone=false` après installation de `gh`).
- [ ] **Step 3:** Dans `/home/romain/dev/pluginPlantuml` (déjà initialisé, remote `upstream` = qjebbs, branche `master` à `v2.18.1`) : `git remote add origin <url du fork>` puis `git checkout -b feature/navigation`.
- [ ] **Step 4:** `npm install && npm run compile`. Attendu : compilation sans erreur. Si la compilation de `master` échoue d'origine, le signaler avant d'aller plus loin.
- [ ] **Step 5:** Commit du spec et du plan : `git add docs/superpowers && git commit -m "docs: navigation design and plan"`.

---

### Task 1: Analyseur (`parser.ts`) + harnais de tests unitaires

**Files:**
- Create: `src/plantuml/navigation/parser.ts`
- Create: `test/unit/parser.test.ts`
- Modify: `package.json` (devDependency `mocha`, script `test:unit`)

**Interfaces:**
- Produces:
```ts
export type DefinitionKind = 'procedure' | 'function' | 'global' | 'local' | 'parameter';
export interface Definition {
    name: string;            // avec le `$` s'il est écrit
    kind: DefinitionKind;
    line: number;            // ligne de la déclaration
    character: number;       // colonne du premier caractère du nom
    endLine?: number;        // procedure/function : ligne du !end… (= line pour une définition sur une ligne)
    children?: Definition[]; // procedure/function : paramètres puis locales, dans l'ordre source
}
export type IncludeKind = 'include' | 'include_once' | 'include_many' | 'includesub';
export interface IncludeRef { kind: IncludeKind; target: string; sub?: string; line: number; }
export interface Block { startLine: number; endLine: number; }
export interface ParsedFile {
    definitions: Definition[];          // niveau fichier : procedure, function, global ; ordre source
    includes: IncludeRef[];             // ordre source
    diagrams: Block[];                  // blocs @start…/@end…
    subs: { [name: string]: Block };    // blocs !startsub NAME … !endsub (lignes internes exclues des bornes)
}
export function parse(text: string): ParsedFile;
export function wordAt(lineText: string, character: number): { name: string; start: number; end: number } | undefined;
```

Règles (du spec) : `!procedure`, `!unquoted procedure`, `!function`, `!unquoted function` ; fins `!endprocedure`, `!endfunction`, `!end procedure`, `!end function` ; définition sur une ligne = contient `!return` après la signature → `endLine = line`, pas d'enfants hors paramètres. Paramètres : noms `$a` de la signature, valeur par défaut ignorée. Hors bloc : `!$x =`, `!$x ?=`, `!global $x` → `global`. Dans un bloc : `!local $x`, `!$x =` → `local` ; `!global $x` dans un bloc → `global` au niveau fichier. Pour une variable, seule la **première** occurrence d'un nom par portée (fichier, ou bloc pour les locales) est enregistrée. Lignes commentées (`'` en tête après indentation) et blocs `/' … '/` ignorés. Includes : `^\s*!(include|include_once|include_many|includesub)\s+(.+?)(?:!(\w+))?\s*$` (`sub` seulement pour `includesub`). Découper le texte sur `/\r\n|\r|\n/`. `wordAt` : identifiant `\$?[A-Za-z_][A-Za-z0-9_]*` contenant `character`, bornes `[start, end)`.

- [ ] **Step 1: Ajouter Mocha et le script**

`npm install --save-dev mocha@10`, puis dans `package.json` `"test:unit": "tsc -p ./ && mocha --ui tdd \"out/test/unit/**/*.test.js\""`.

- [ ] **Step 2: Écrire les tests (`suite('parser')`)**

```ts
test('procedures, functions, params and locals', () => {
    const p = parse([
        '!procedure $box($name, $color = "red")', // 0
        '  !local $tmp = 1',                       // 1
        '  !$tmp = 2',                             // 2  réaffectation : ignorée
        '  !$other = 3',                           // 3  local implicite
        '!endprocedure',                           // 4
        '!unquoted function plain($a) !return $a', // 5  une ligne, nom sans $
        '!function $f()',                          // 6
        '!end function',                           // 7
    ].join('\n'));
    assert.deepStrictEqual(p.definitions.map(d => [d.name, d.kind, d.line, d.endLine]),
        [['$box', 'procedure', 0, 4], ['plain', 'function', 5, 5], ['$f', 'function', 6, 7]]);
    assert.deepStrictEqual(p.definitions[0].children!.map(d => [d.name, d.kind, d.line]),
        [['$name', 'parameter', 0], ['$color', 'parameter', 0], ['$tmp', 'local', 1], ['$other', 'local', 3]]);
    assert.strictEqual(p.definitions[0].character, 11);
});
test('globals: first assignment only, !global inside a block is global', () => {
    const p = parse('!$g = 1\n!$g = 2\n!global $h\n!procedure $p()\n!global $k = 1\n!endprocedure');
    assert.deepStrictEqual(p.definitions.map(d => [d.name, d.kind, d.line]),
        [['$g', 'global', 0], ['$h', 'global', 2], ['$p', 'procedure', 3], ['$k', 'global', 4]]);
});
test('includes, diagrams and subs', () => {
    const p = parse('@startuml\n!include lib/a.puml\n!include_once b.puml\n!includesub c.puml!PART\n@enduml\n!startsub S\n!$x = 1\n!endsub');
    assert.deepStrictEqual(p.includes, [
        { kind: 'include', target: 'lib/a.puml', line: 1 },
        { kind: 'include_once', target: 'b.puml', line: 2 },
        { kind: 'includesub', target: 'c.puml', sub: 'PART', line: 3 }]);
    assert.deepStrictEqual(p.diagrams, [{ startLine: 0, endLine: 4 }]);
    assert.deepStrictEqual(p.subs, { S: { startLine: 6, endLine: 6 } });
});
test('commented definitions and includes are ignored', () => {          // Review Focus 1
    const p = parse("' !procedure $a()\n/'\n!procedure $b()\n!include x.puml\n'/\n!procedure $c()\n!endprocedure");
    assert.deepStrictEqual(p.definitions.map(d => d.name), ['$c']);
    assert.deepStrictEqual(p.includes, []);
});
test('CRLF gives same positions as LF', () => {                         // Review Focus 4
    const p = parse('!$a = 1\r\n!procedure $p()\r\n!endprocedure\r\n');
    assert.deepStrictEqual(p.definitions.map(d => [d.name, d.line, d.endLine]),
        [['$a', 0, undefined], ['$p', 1, 2]]);
});
test('wordAt', () => {                                                   // Review Focus 5
    assert.deepStrictEqual(wordAt('title "$titre"', 7), { name: '$titre', start: 7, end: 13 });
    assert.deepStrictEqual(wordAt('$box("x")', 2), { name: '$box', start: 0, end: 4 });
    assert.deepStrictEqual(wordAt('plain(1)', 0), { name: 'plain', start: 0, end: 5 });
    assert.strictEqual(wordAt('a + b', 2), undefined);
});
```

- [ ] **Step 3:** `npm run test:unit` → FAIL (module `parser` introuvable).
- [ ] **Step 4:** Implémenter `parse` et `wordAt` dans `src/plantuml/navigation/parser.ts`.
- [ ] **Step 5:** `npm run test:unit` → tous les tests `parser` PASS.
- [ ] **Step 6:** `git add package.json package-lock.json src/plantuml/navigation/parser.ts test/unit/parser.test.ts && git commit -m "feat(navigation): PlantUML definition parser"`

---

### Task 2: Déroulé des includes (`includeGraph.ts`)

**Files:**
- Create: `src/plantuml/navigation/includeGraph.ts`
- Create: `test/unit/includeGraph.test.ts`

**Interfaces:**
- Consumes: `parse`, `ParsedFile`, `Definition`, `IncludeRef` (Task 1).
- Produces:
```ts
export interface FileSource {
    resolve(target: string, fromFile: string): string | undefined; // chemin absolu, ou undefined si introuvable/ignoré
    read(file: string): string | undefined;
}
export interface Located { file: string; def: Definition; }
export interface Expansion {
    ordered: Located[];   // définitions de niveau fichier visibles, dans l'ordre du préprocesseur
    cursorIndex: number;  // nombre d'entrées de `ordered` qui précèdent la ligne du curseur
}
export function expand(file: string, text: string, cursorLine: number, source: FileSource): Expansion;
```

Algorithme : parser le fichier d'entrée. Portée : lignes du bloc `diagrams` contenant `cursorLine` **plus** les lignes hors de tout bloc ; sans aucun bloc, tout le fichier. Parcourir dans l'ordre des lignes les définitions de niveau fichier et les includes de la portée ; une définition est ajoutée à `ordered`, un include est remplacé sur place par le déroulé récursif du fichier cible (`source.resolve(target, fichierCourant)` puis `source.read`). Dans un fichier inclus : tout le fichier ; pour `includesub`, seulement les lignes de `subs[sub]`. Un ensemble `visited` (clé : chemin, ou `chemin!SUB`), initialisé avec le fichier d'entrée, empêche de revisiter. `cursorIndex` = longueur de `ordered` au moment où le parcours du fichier d'entrée dépasse `cursorLine`.

- [ ] **Step 1: Écrire les tests** avec un `FileSource` en mémoire (`resolve` = `/root/` + target si la clé existe, sinon `undefined`) :

```ts
const files: { [f: string]: string } = {
    '/root/main.puml': '@startuml\n!include a.puml\n$toto()\n!include b.puml\n@enduml',
    '/root/a.puml': '!include nested.puml\n!procedure $toto()\n!endprocedure',
    '/root/nested.puml': '!$deep = 1',
    '/root/b.puml': '!procedure $toto()\n!endprocedure\n!include <C4/C4>\n!include https://x/y.puml\n!include missing.puml\n!$afterMissing = 1',
    '/root/loop1.puml': '!include loop2.puml\n!$l1 = 1',
    '/root/loop2.puml': '!include loop1.puml\n!$l2 = 1',
    '/root/sub.puml': '!$outside = 1\n!startsub PART\n!$inside = 1\n!endsub',
    '/root/usesub.puml': '!includesub sub.puml!PART',
    '/root/two.puml': '@startuml\n!procedure $one()\n!endprocedure\n@enduml\n@startuml\n!procedure $two()\n!endprocedure\n@enduml',
};
test('nested includes in preprocessor order with cursorIndex', () => {
    const e = expand('/root/main.puml', files['/root/main.puml'], 2, mem);
    assert.deepStrictEqual(e.ordered.map(l => [l.file, l.def.name]), [
        ['/root/nested.puml', '$deep'], ['/root/a.puml', '$toto'],
        ['/root/b.puml', '$toto'], ['/root/b.puml', '$afterMissing']]);
    assert.strictEqual(e.cursorIndex, 2);
});
test('missing, stdlib and URL includes are skipped', ...);   // Review Focus 3 : '$afterMissing' présent (assertion ci-dessus), pas d'exception
test('include loop terminates', () => {                       // Review Focus 2
    const e = expand('/root/loop1.puml', files['/root/loop1.puml'], 1, mem);
    assert.deepStrictEqual(e.ordered.map(l => l.def.name), ['$l2', '$l1']);
});
test('includesub only sees the sub block', () => {
    assert.deepStrictEqual(expand('/root/usesub.puml', files['/root/usesub.puml'], 0, mem).ordered.map(l => l.def.name), ['$inside']);
});
test('only the diagram block under the cursor is visible', () => {
    assert.deepStrictEqual(expand('/root/two.puml', files['/root/two.puml'], 6, mem).ordered.map(l => l.def.name), ['$two']);
});
```

(Le `resolve` du `mem` renvoie `undefined` pour `<C4/C4>` et l'URL ; le filtrage stdlib/URL réel est testé via Task 4.)

- [ ] **Step 2:** `npm run test:unit` → FAIL (module introuvable).
- [ ] **Step 3:** Implémenter `expand` dans `src/plantuml/navigation/includeGraph.ts`.
- [ ] **Step 4:** `npm run test:unit` → PASS.
- [ ] **Step 5:** `git add src/plantuml/navigation/includeGraph.ts test/unit/includeGraph.test.ts && git commit -m "feat(navigation): expand include chain in preprocessor order"`

---

### Task 3: Règle de résolution (`resolve.ts`)

**Files:**
- Create: `src/plantuml/navigation/resolve.ts`
- Create: `test/unit/resolve.test.ts`

**Interfaces:**
- Consumes: `ParsedFile`, `Definition` (Task 1) ; `Expansion`, `Located` (Task 2).
- Produces:
```ts
export function findDefinitions(name: string, file: string, line: number, parsed: ParsedFile, expansion: Expansion): Located[];
```

Règle (spec, « Résolution d'un Ctrl+clic ») : (1) si `line` est dans `[def.line, def.endLine]` d'une procédure/fonction de `parsed.definitions`, chercher `name` dans ses `children` ; trouvé → `[{file, def: enfant}]`. (2) Sinon, parmi `expansion.ordered` filtrées sur `name` : s'il y en a d'indice `< cursorIndex`, renvoyer **la dernière** seule ; sinon renvoyer toutes. (3) Aucune → `[]`.

- [ ] **Step 1: Écrire les tests**

```ts
test('local and parameter shadow globals', () => { /* '!$x = 1\n!procedure $p($x)\n!local $y\n$x $y\n!endprocedure' ; findDefinitions('$x', f, 3, …) → parameter ligne 1 ; '$y' → local ligne 2 */ });
test('only included file is used (a.puml, not b.puml)', () => {
    // main inclut seulement a.puml ; b.puml définit aussi $toto mais n'est pas inclus
    // → exactement [{ file: '/root/a.puml', def.name: '$toto' }]
});
test('last definition before cursor wins', () => { /* ordered [a:$t, b:$t], cursorIndex 2 → seulement b */ });
test('no definition before cursor returns all', () => { /* cursorIndex 0, deux $t → les deux */ });
test('unknown name returns empty', () => { /* → [] */ });
```

Les tests construisent `parsed` avec `parse` et `expansion` avec `expand` (même `FileSource` en mémoire que Task 2, à extraire dans `test/unit/memSource.ts`).

- [ ] **Step 2:** `npm run test:unit` → FAIL.
- [ ] **Step 3:** Implémenter `findDefinitions`.
- [ ] **Step 4:** `npm run test:unit` → PASS.
- [ ] **Step 5:** `git add src/plantuml/navigation/resolve.ts test/unit && git commit -m "feat(navigation): definition resolution rules"`

---

### Task 4: Ctrl+clic dans VS Code (`vscodeSource.ts` + `providers/definition.ts`)

**Files:**
- Modify: `src/plantuml/diagram/include.ts` (ajouter `export` à `getSearchPaths` et `findFile`, rien d'autre)
- Create: `src/plantuml/navigation/vscodeSource.ts`
- Create: `src/providers/definition.ts`
- Modify: `src/extension.ts` (import + `new DefinitionNavigator()` dans `context.subscriptions.push`, après `new Symbol()`)
- Create: `test/testFixture/navigation/{main.puml,lib/a.puml,lib/b.puml,lib/nested.puml}` (le test `includepaths` de Step 5 est manuel et temporaire, rien à commiter)

**Interfaces:**
- Consumes: `expand`, `FileSource` (Task 2) ; `parse`, `wordAt` (Task 1) ; `findDefinitions` (Task 3) ; `getSearchPaths(uri: vscode.Uri): string[]`, `findFile(file: string, searchPaths: string[]): string`.
- Produces:
```ts
// vscodeSource.ts
export function createFileSource(): FileSource;
// providers/definition.ts
export class DefinitionNavigator extends vscode.Disposable implements vscode.DefinitionProvider {
    provideDefinition(document: vscode.TextDocument, position: vscode.Position, token: vscode.CancellationToken): vscode.Location[];
}
```

`createFileSource` : `resolve` renvoie `undefined` si `target` commence par `<` ou matche `/^https?:\/\//i` ; chemin absolu existant → tel quel ; sinon `findFile(target, getSearchPaths(vscode.Uri.file(fromFile)))`. `read` : si un `vscode.workspace.textDocuments` a ce `uri.fsPath` → `getText()` (contenu non enregistré) ; sinon `fs.readFileSync` si le fichier existe, sinon `undefined`.
`DefinitionNavigator` : sélecteur `[{ scheme: 'file', language: languageid }, { scheme: 'untitled', language: languageid }]` ; `wordAt` sur la ligne ; `parse` + `expand` sur `document.getText()` ; `findDefinitions` ; chaque résultat → `new vscode.Location(vscode.Uri.file(file), new vscode.Position(def.line, def.character))`.

- [ ] **Step 1:** Écrire les fixtures : `main.puml` (`@startuml`, `!include lib/a.puml`, appel `$toto()`, `@enduml`), `lib/a.puml` (`!include nested.puml` + `!procedure $toto()`), `lib/nested.puml` (`!$deep = 1`), `lib/b.puml` (définit aussi `$toto`, non inclus).
- [ ] **Step 2:** Implémenter `vscodeSource.ts`, `definition.ts`, exporter les deux fonctions d'`include.ts`, enregistrer dans `extension.ts`.
- [ ] **Step 3:** `npm run compile && npm run test:unit` → compilation OK, tests unitaires PASS.
- [ ] **Step 4: Vérification manuelle** (F5 → Extension Development Host, ouvrir `test/testFixture/navigation`) :
  - Ctrl+clic sur `$toto` dans `main.puml` → ouvre `lib/a.puml` sur la ligne `!procedure $toto()` (jamais `b.puml`).
  - Ctrl+clic sur `$deep` → `lib/nested.puml` ligne 0.
  - Ajouter sans enregistrer `!procedure $neuf()` / `!endprocedure` dans `lib/a.puml` ouvert, puis un appel `$neuf()` dans `main.puml` → Ctrl+clic mène à la nouvelle procédure.
- [ ] **Step 5: Vérification `includepaths`** : dans le workspace de test, `.vscode/settings.json` avec `"plantuml.includepaths": ["<chemin absolu vers test/testFixture/navigation/lib>"]`, remplacer dans `main.puml` `!include lib/a.puml` par `!include a.puml` → Ctrl+clic sur `$toto` mène toujours à `lib/a.puml`. Remettre le fixture d'origine après.
- [ ] **Step 6:** `git add src test/testFixture/navigation && git commit -m "feat(navigation): go to definition across includes"`

---

### Task 5: Outline (`providers/symboler.ts`)

**Files:**
- Modify: `src/providers/symboler.ts:74-91` (`provideDocumentSymbols`)

**Interfaces:**
- Consumes: `parse`, `Definition`, `Block` (Task 1).
- Produces: `provideDocumentSymbols(document, token): vscode.SymbolInformation[] | vscode.DocumentSymbol[]`.

Pour `document.languageId !== languageid` : code actuel inchangé. Pour `plantuml` : `DocumentSymbol` hiérarchiques depuis `parse(document.getText())`. Un symbole `Object` par bloc de `diagrams` (nom = `diagramsOf(document)[i].name`, comme aujourd'hui), contenant les définitions dont la ligne est dans le bloc ; définitions hors bloc à la racine. Fichier sans aucun `@start` : pas d'entrée « fichier entier », définitions à la racine. Kinds : procedure → `Method`, function → `Function`, global/local → `Variable`, parameter → `TypeParameter`. Range : `[line, endLine]` pour procedure/function (jusqu'à fin de ligne), ligne seule sinon ; selectionRange = le nom (`character` … `character + name.length`). Enfants des procedures/functions = leurs `children`.

- [ ] **Step 1:** Implémenter.
- [ ] **Step 2:** `npm run compile && npm run test:unit` → OK.
- [ ] **Step 3: Vérification manuelle** (Extension Development Host) :
  - `main.puml` : Outline = un nœud diagramme contenant ses définitions.
  - `lib/a.puml` (pas de `@startuml`) : `$toto` à la racine, plus d'entrée « fichier entier ».
  - Un fichier Markdown avec un bloc ```plantuml : Outline identique à avant la modification.
- [ ] **Step 4:** `git add src/providers/symboler.ts && git commit -m "feat(navigation): outline of procedures, functions and variables"`

---

### Task 6: Vérification finale et paquet

- [ ] **Step 1: Redéfinition dans PlantUML** (point ouvert du spec) : si un `plantuml.jar` est disponible, générer un fichier qui inclut deux fichiers définissant `$toto` et noter dans le spec si PlantUML écrase ou signale une erreur. La règle « dernière avant le curseur » reste correcte dans les deux cas ; ne rien changer au code.
- [ ] **Step 2:** `npm run test:unit` → PASS ; `npm run compile` → OK.
- [ ] **Step 3:** Sur le vrai projet de l'utilisateur (avec ses `includepaths`), répéter les vérifications manuelles de Task 4 et Task 5.
- [ ] **Step 4:** `npx @vscode/vsce package` → produit `plantuml-2.18.1.vsix` ; installation locale : `code --install-extension plantuml-2.18.1.vsix`.
- [ ] **Step 5:** Avec l'accord de l'utilisateur : `git push -u origin feature/navigation`.
