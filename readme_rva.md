# VSCode PlantUML — Versions RVA

Fonctionnalités ajoutées dans les versions RVA du plugin, fork de
[qjebbs/vscode-plantuml](https://github.com/qjebbs/vscode-plantuml) (base `2.18.1`).
Format du numéro : `<version officielle>+RVA.<x>`.

## 2.18.1+RVA.2

- Coloration des noms de procédures et de fonctions selon leur nom, avec des couleurs fixes quel que soit le thème. Seul le nom est coloré, à la déclaration et à chaque appel :
  - commence par `ihm` : vert `#4FAF6D`
  - commence par `log` : orange `#E8794A`
  - commence par `exigence` : bleu `#3E9EC9`
  - commence par `adu` : jaune `#E0B23C`
  - contient le mot `Nok` : rouge `#E85A4F`
  - contient le mot `Ok` : vert `#4FAF6D`
  - aucune règle : rose `#D16D9E`
- Règles insensibles à la casse (`ihm`, `IHM`, `Ihm`) ; le début du nom l'emporte sur `Ok`/`Nok` (`$ihmValiderNok` est vert).
- `Ok`/`Nok` ne sont reconnus que comme mot entier : `$controleOk`, `$controle_OK`, `$verifNOK` oui ; `$token`, `$book`, `$OKAY`, `$NOKIA` non.
- Coloration des variables globales, locales et des paramètres en violet `#B267E6`, y compris dans les chaînes (`"$msg"`).
- Seuls les noms définis dans le fichier ou dans ses `!include` sont colorés ; un nom de procédure déclaré sans `$` n'est coloré que suivi de `(`.
- Mise à jour pendant la frappe, sans enregistrer.
- Nouveaux réglages :
  - `plantuml.coloration.enabled` : active ou désactive la coloration (défaut `true`)
  - `plantuml.coloration.variableColor` : couleur des variables (défaut `#B267E6`)
  - `plantuml.coloration.defaultColor` : couleur des procédures et fonctions sans règle (défaut `#D16D9E`, vide = aucune)
  - `plantuml.coloration.nameRules` : liste ordonnée de règles `{ "startsWith" | "contains", "color" }`, la première qui correspond s'applique

## 2.18.1+RVA.1

- Aller à la définition (Ctrl+clic / F12) sur les procédures, fonctions, variables globales, variables locales et paramètres.
- Recherche dans le fichier courant et dans toute la chaîne d'`!include` (`!include`, `!include_once`, `!include_many`, `!includesub`), à tous les niveaux, en tenant compte de `plantuml.includepaths` et `plantuml.diagramsRoot`.
- Si un nom est défini plusieurs fois, la navigation mène à la dernière définition avant l'appel, celle qu'utilise PlantUML ; une variable locale ou un paramètre masque une globale du même nom.
- Les modifications non enregistrées (fichier courant et fichiers inclus ouverts) sont prises en compte immédiatement.
- Plan du fichier (Outline) enrichi : procédures, fonctions et variables globales, avec variables locales et paramètres sous leur procédure ; les blocs `@startuml` restent affichés.
- Les inclusions de la bibliothèque standard (`<C4/...>`) et par URL sont ignorées.
