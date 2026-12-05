# Coloration des procédures, fonctions et variables PlantUML

Date : 2026-12-05
Branche : `feature/coloration`, partie de `feature/navigation` (réutilise son analyseur).

## Intention

L'utilisateur veut repérer d'un coup d'œil, dans ses fichiers PlantUML, la nature des
procédures et fonctions (d'après une convention de nommage : `ihm`, `log`, `exigence`, `adu`,
`Ok`, `Nok`) et les variables, avec des couleurs **exactes** qu'il a choisies, quel que soit le
thème de VS Code.

## Règles

**Procédures et fonctions** (même traitement pour `!procedure` et `!function`) : seul le **nom**
est coloré (pas `!procedure`, ni parenthèses, ni arguments), à la déclaration et à chaque appel.
La règle s'applique au nom sans le `$`, en respectant la casse. Première règle qui correspond :

| Priorité | Condition sur le nom | Couleur |
|---|---|---|
| 1 | commence par `ihm` | `#4FAF6D` (vert) |
| 2 | commence par `log` | `#E8794A` (orange) |
| 3 | commence par `exigence` | `#3E9EC9` (bleu) |
| 4 | commence par `adu` | `#E0B23C` (jaune) |
| 5 | contient `Nok` | `#E85A4F` (rouge) |
| 6 | contient `Ok` | `#4FAF6D` (vert) |
| — | aucune | couleur du thème, inchangée |

Le début du nom l'emporte sur `Ok`/`Nok` (décision de l'utilisateur) : `$ihmValiderNok` est vert.
`Nok` passe avant `Ok` pour un nom qui contiendrait les deux *(décision du concepteur)* ;
`Nok` ne déclenche jamais la règle `Ok` (casse respectée : son « ok » est en minuscules).

**Variables** globales et locales : violet `#B267E6` *(couleur proposée par le concepteur, non
contestée)*, à la déclaration et à chaque utilisation, y compris dans une chaîne (`"$msg"`),
puisque PlantUML y substitue la valeur. Les paramètres de procédure/fonction sont traités comme
des variables locales *(décision du concepteur)*.

**Quels noms sont colorés :** seulement les noms **connus** comme définis dans le fichier ou dans
sa chaîne d'`!include` (même recherche que la navigation, y compris `includepaths`), pour ne pas
colorer un mot quelconque suivi de `(` dans un diagramme. Une occurrence est un appel de
procédure/fonction si le nom correspond à une procédure/fonction connue ; une variable si le nom
correspond à une variable connue (globale visible, ou locale/paramètre de la procédure qui
contient la ligne).

## Approches envisagées

- **A. Décorations posées par l'extension, à partir de l'analyseur de navigation (retenue).**
  `TextEditorDecorationType` avec la couleur exacte. Couleurs garanties quel que soit le thème,
  réutilise `parse`/`expand`. Limite : ne s'adapte pas au thème (clair/sombre).
- **B. Coloration sémantique VS Code.** Mécanisme standard ajustable par le thème, mais certains
  thèmes la désactivent et l'extension ne peut probablement pas imposer ses couleurs par défaut.
  Écartée.
- **C. Grammaire TextMate.** Ne voit qu'une ligne, ne distingue pas locale/globale/paramètre, et
  ne fixe pas de couleur sans réglage manuel de l'utilisateur. Écartée.

## Objectifs

- Couleurs exactes ci-dessus, uniquement sur les noms, dans les fichiers de langage `plantuml`.
- Mise à jour pendant la frappe (sans enregistrer), sans ralentir l'éditeur : recalcul différé
  (~200 ms après la dernière frappe) et seulement pour les éditeurs visibles.
- Couleurs et règles modifiables dans les réglages *(proposé par le concepteur dans le choix
  d'approche, non contesté)*, valeurs par défaut = tableau ci-dessus :
  - `plantuml.coloration.enabled` (booléen, défaut `true`) ;
  - `plantuml.coloration.variableColor` (défaut `"#B267E6"`) ;
  - `plantuml.coloration.nameRules` : liste ordonnée de
    `{ "startsWith"?: string, "contains"?: string, "color": string }`, première qui correspond.

## Non-objectifs

- Blocs ```plantuml dans le Markdown ou d'autres langages.
- Adaptation automatique des couleurs au thème clair/sombre.
- Toute autre coloration (mots-clés, diagrammes) : la grammaire existante reste inchangée.

## Anti-objectifs

- Colorer un nom qui n'est pas une procédure/fonction/variable PlantUML.
- Ralentir la frappe sur un fichier de taille courante avec ses includes.
- Modifier le comportement de la navigation, de l'Outline ou de la grammaire existante.

## Laissé au développeur

- Découpage : logique pure (calcul des plages colorées à partir du texte, testée unitairement
  comme les modules de `src/plantuml/navigation/`) séparée d'un fournisseur VS Code mince.
- Portée par bloc `@startuml` : réutiliser `expand` une fois par bloc (et une fois hors bloc)
  et prendre toutes les définitions visibles, sans tenir compte de la position du curseur.
- Ignorer les occurrences dans les commentaires (`'` et `/' … '/`), comme l'analyseur.
- Une seule `TextEditorDecorationType` par couleur distincte, recréées quand les réglages changent.

## Révision 1 (après test utilisateur, 2026-12-05)

**Casse ignorée** pour toutes les règles de nom (décision de l'utilisateur, option B) :
- `startsWith` : préfixe comparé sans tenir compte de la casse (`ihm`, `IHM`, `Ihm`…).
- `contains` : texte comparé sans tenir compte de la casse **et seulement comme mot entier** du
  nom : début ou fin du nom, ou séparé par `_`, ou frontière de casse « camelCase » (le mot
  commence par une majuscule précédée d'une minuscule/chiffre, et est suivi d'une majuscule,
  d'un `_`, ou de la fin). Exemples : `controleOk`, `controle_OK`, `OK_final`, `ihmValiderNOK`
  correspondent ; `token`, `book`, `lookup`, `okay` ne correspondent pas à `Ok`.
- L'ordre de priorité ne change pas (début du nom, puis `Nok`, puis `Ok`).

**Couleur par défaut** des procédures et fonctions sans règle : rose `#D16D9E` (choix de
l'utilisateur), réglage `plantuml.coloration.defaultColor`. Valeur vide `""` = pas de couleur
par défaut ; valeur invalide = `#D16D9E` *(décisions du concepteur)*.

**Version** du paquet : reste `2.18.1+RVA.2` (décision de l'utilisateur ; réinstaller avec
`code --install-extension … --force`).
