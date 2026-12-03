# Navigation PlantUML : Outline et Ctrl+clic (aller à la définition)

Date : 2026-12-03
Base : fork de `qjebbs/vscode-plantuml` (v2.18.1) sur le compte GitHub de l'utilisateur.

## Intention

L'utilisateur maintient du code PlantUML structuré comme une bibliothèque : des procédures,
fonctions et variables réparties dans plusieurs fichiers, reliés par des `!include` imbriqués
sur plusieurs niveaux. Aujourd'hui, l'extension ne permet ni de voir la structure d'un fichier
(l'Outline ne liste que les blocs `@startuml`), ni de sauter à une définition. Il veut naviguer
dans ce code comme dans un langage de programmation.

## Objectifs

1. **Ctrl+clic / F12 (Go to Definition)** sur :
   - un appel de procédure ou de fonction (`$maProc(...)`, ou `maProc(...)` si elle a été déclarée sans `$`) ;
   - une variable globale (`$x`) ;
   - une variable locale (`!local $x`) ou un paramètre de procédure/fonction.
   La cible peut être dans le fichier courant ou dans un fichier atteint par la chaîne des
   `!include` (récursivement, à n'importe quelle profondeur).
2. **Outline** du fichier courant :
   - les blocs `@startuml` existants (comportement actuel conservé) ;
   - les procédures et fonctions définies dans le fichier ;
   - les variables globales définies dans le fichier ;
   - les variables locales et paramètres, en enfants de leur procédure/fonction.
3. **Prise en compte immédiate** : une définition qu'on vient de taper, même non enregistrée,
   est trouvable tout de suite.

## Non-objectifs

- Recherche hors chaîne d'includes (pas de recherche dans tout le workspace) : l'utilisateur
  confirme que les fichiers incluent toujours explicitement ce qu'ils utilisent.
- Navigation dans la bibliothèque standard (`!include <...>`) et les includes par URL : ignorés.
- « Find All References », renommage, Workspace Symbols : hors périmètre.
- Évaluation du préprocesseur (conditions `!if`, noms construits dynamiquement) : non gérée.
- Chemins d'include calculés (`$VAR`, `%dirpath()`, `%getenv`) : non gérés ; l'utilisateur
  n'utilise que des chemins en dur.
- Anciennes macros `!define` / `!definelong` : non concernées (non utilisées).

## Anti-objectifs

- Ralentir l'éditeur : le Ctrl+clic doit rester instantané sur une bibliothèque de taille
  courante (dizaines de fichiers).
- Casser l'existant : l'Outline des blocs `@startuml`, la complétion, les signatures et
  l'export doivent se comporter comme avant, y compris dans les autres langages (Markdown, etc.)
  où l'extension détecte des diagrammes.
- Sauter au mauvais endroit en silence quand une définition locale masque une globale.

## Contraintes

- TypeScript, API VS Code `^1.57.0` (version du `package.json` actuel).
- Rester dans l'architecture existante (providers dans `src/providers/`, logique dans
  `src/plantuml/`) pour pouvoir proposer une pull request en amont.
- Réutiliser la résolution de chemins existante de `src/plantuml/diagram/include.ts`
  (`getSearchPaths`, `findFile` : dossier du fichier, `plantuml.includepaths`, `diagramsRoot`).
  Ces fonctions ne sont pas exportées aujourd'hui : les exporter (ou les extraire dans un module
  partagé) sans changer leur comportement.

## Approches envisagées

- **A. Analyseur léger dans l'extension (retenue par l'utilisateur).** Analyse ligne à ligne par
  expressions régulières, graphe d'includes construit avec la résolution existante, branché sur
  `DefinitionProvider` et `DocumentSymbolProvider`. Cohérent avec le code actuel, rapide,
  testable unitairement. Limite : approximatif sur les constructions dynamiques.
- **B. Serveur de langage (LSP) séparé.** Réutilisable dans d'autres éditeurs, mais beaucoup
  plus de code et de configuration, et s'écarte de l'architecture du projet. Écartée.
- **C. Préprocesseur de PlantUML (jar).** Ne donne pas les positions dans les fichiers sources
  et nécessite de lancer Java à chaque clic. Écartée.

## Décisions de conception

### Syntaxe reconnue

Définitions (insensibles à la casse sur le mot-clé, indentation autorisée) :

| Forme | Type |
|---|---|
| `!procedure [$]nom(params)` / `!unquoted procedure [$]nom(params)` | procédure |
| `!function [$]nom(params)` / `!unquoted function [$]nom(params)` | fonction |
| `!endprocedure` / `!endfunction` (et `!end procedure`, `!end function`) | fin de bloc |
| `!$x = ...`, `!$x ?= ...` hors bloc | variable globale |
| `!global $x` (avec ou sans affectation) | variable globale |
| `!local $x` (avec ou sans affectation) dans un bloc | variable locale |
| `!$x = ...` dans un bloc | variable locale (règle PlantUML : sans `!global`, l'affectation dans une procédure/fonction est locale) |
| paramètres `$a`, `$b = "defaut"` de la signature | paramètre (locale au bloc) |

Le `$` initial est facultatif à la déclaration et fait partie du nom : la correspondance est
exacte (`$f` ≠ `f`). `!unquoted` ne change que le passage des arguments, pas le nom.
*(décision du concepteur)* Les définitions sur une ligne
(`!function $f($a) !return $a + 1`) sont reconnues ; elles n'ont pas de bloc ni de locales.

Includes suivis : `!include`, `!include_once`, `!include_many`, `!includesub fichier!BLOC`,
`!import` n'est pas suivi (archives). L'actuel `INCLUDE_REG` ne reconnaît que
`!include` et `!includesub` : le nouveau module doit couvrir les quatre formes listées.
Pour `!includesub`, seules les définitions situées entre `!startsub BLOC` et `!endsub` du
fichier cible sont visibles.

### Résolution d'un Ctrl+clic

0. Portée : comme PlantUML, seul le bloc `@startuml…@enduml` qui contient le curseur (et ce qui
   est hors de tout bloc, ex. fichier de bibliothèque) est visible ; les définitions et includes
   d'un autre bloc du même fichier ne le sont pas. On s'appuie sur `diagramAt` existant.
   *(décision du concepteur)*
1. Identifier le mot sous le curseur (`$?[A-Za-z_][A-Za-z0-9_]*`).
2. Si le curseur est dans un bloc procédure/fonction du fichier courant : chercher d'abord
   parmi ses paramètres et variables locales. Trouvé → s'arrêter là (masquage).
3. Sinon, dérouler le fichier courant **dans l'ordre du préprocesseur** : chaque `!include`
   est remplacé à sa place par le contenu du fichier inclus (récursivement ; `!include_once`
   et les boucles ne sont visités qu'une fois). On obtient la liste ordonnée des définitions
   de procédures, fonctions et globales visibles.
4. Choix de la cible : parmi les définitions du nom cherché, prendre **la dernière qui précède
   le curseur** dans cet ordre déroulé : c'est celle que PlantUML utilise au moment de l'appel.
   Ainsi, si `a.puml` et `b.puml` définissent tous deux `$titre` et que le fichier inclut `a`
   puis `b`, un appel situé après les deux includes mène à `b.puml`.
   S'il n'y en a aucune avant le curseur (ex. appel depuis le corps d'une procédure, résolu
   seulement à l'exécution), renvoyer toutes les définitions trouvées : VS Code affiche la
   liste. À vérifier avec le jar PlantUML pendant l'implémentation : comportement exact en cas
   de redéfinition (écrasement ou erreur) ; si PlantUML refuse les doublons, garder la même
   règle, qui reste correcte.
   Pour une variable, seule **la première** déclaration/affectation d'un nom dans un fichier
   compte comme définition (plus tout `!global $x` explicite) ; les réaffectations suivantes du
   même fichier (compteurs, `!$i = $i + 1`) sont ignorées, dans la navigation comme dans
   l'Outline. *(décision du concepteur)*
5. Rien trouvé → ne rien renvoyer (comportement standard de VS Code).

Le mot-clé de définition lui-même (Ctrl+clic sur le nom dans `!procedure $x(...)`) renvoie sa
propre position, ce qui est le comportement standard.

### Source du contenu

- Fichier courant et tout fichier inclus ouvert dans un éditeur : contenu de l'éditeur
  (`vscode.workspace.textDocuments`), donc modifications non enregistrées prises en compte.
- Fichier inclus non ouvert : lecture disque.
- Pas d'index persistant : analyse à la demande. Cache par fichier (clé : chemin + version du
  document ou `mtime`) seulement si une mesure montre une lenteur.

### Outline

- `DocumentSymbolProvider` existant (`src/providers/symboler.ts`) enrichi, uniquement pour le
  langage `plantuml` (les autres langages gardent le comportement actuel : blocs de diagrammes).
- Passer de `SymbolInformation` à `DocumentSymbol` hiérarchique pour imbriquer les locales.
- Les définitions sont placées sous le bloc `@startuml` qui les contient quand il y en a un.
- Fichier sans aucun `@startuml` (bibliothèque) : aujourd'hui `diagramsOf` le traite comme un
  diagramme unique et l'Outline affiche une seule entrée « fichier entier ». Cette entrée est
  supprimée et les définitions sont mises au niveau racine. *(décision du concepteur)*
- Types d'icônes : procédure → `Method`, fonction → `Function`, globale → `Variable`,
  locale/paramètre → `Variable` (ou `TypeParameter` pour les paramètres), diagramme → `Object`
  (inchangé).

## Laissé au développeur

- Découpage exact en modules (proposition : `src/plantuml/navigation/parser.ts`,
  `includeGraph.ts`, et `src/providers/definition.ts`).
- Tests unitaires de l'analyseur et de la résolution (le projet a déjà `test/` avec Mocha et
  `testFixture/`), avec des fixtures multi-fichiers à includes imbriqués et une boucle d'include.
- Gestion des commentaires (`'` et `/' ... '/`) : ignorer les définitions commentées.
