# VSCode PlantUML — Versions RVA

Fonctionnalités ajoutées dans les versions RVA du plugin, fork de
[qjebbs/vscode-plantuml](https://github.com/qjebbs/vscode-plantuml) (base `2.18.1`).
Format du numéro : `<version officielle>+RVA.<x>`.

## 2.18.1+RVA.6

- Diagrammes de séquence : un clic sur l'en-tête d'un cadre (`loop`, `alt`, `opt`, `par`, `break`, `critical`, `group`) dans l'aperçu le réduit ; son contenu est remplacé par une note `...` posée sur les lignes de vie concernées, ce qui garde le cadre à sa place (ligne `... contenu masqué ...` si le contenu ne touche aucun participant). Pour un `alt`, seule la première branche est réduite : les `else` restent ouverts et se réduisent chacun par un clic sur leur en-tête. Un nouveau clic sur l'en-tête le déplie. Le pointeur change au survol de l'en-tête et une info-bulle indique « Réduire » ou « Déplier ».
- Chaque branche `else` d'un `alt` ou d'un `critical` se réduit seule, par un clic sur son libellé (un `else` sans libellé n'a rien à cliquer).
- Un cadre écrit dans une procédure appelée plusieurs fois se réduit séparément à chaque appel.
- Bouton « Tout déplier » dans la barre de l'aperçu, affiché dès qu'un cadre est réduit.
- Les participants restent tous affichés, dans le même ordre ; avec `autonumber`, les messages visibles gardent le numéro qu'ils ont dans le diagramme complet.
- Le zoom et la page affichée sont conservés après un clic.
- Cadre non réductible : si le diagramme réduit ne peut pas être dessiné (par exemple un `return`, un `activate` ou un `deactivate` dont l'appel est de l'autre côté du bord du cadre), le cadre reste déplié, l'image précédente est gardée et une bulle « Ce cadre ne peut pas être réduit » s'affiche. Un cadre qui contient un `newpage` n'est jamais réductible : son en-tête n'est pas cliquable.
- Un `newpage` qui vient d'un fichier inclus ou d'une procédure rend tous les cadres du diagramme non réductibles : aucun en-tête n'est cliquable.
- Après une modification du texte, chaque cadre réduit le reste s'il est retrouvé de façon certaine ; sinon il redevient déplié. Si le diagramme réduit ne peut plus être dessiné après la modification, tous les cadres sont dépliés.
- Rendu local seulement (`plantuml.render` à `Local`) : avec un serveur PlantUML, l'aperçu ne change pas. Les autres diagrammes (activité…) n'ont aucune zone cliquable.
- Les réductions ne concernent que l'aperçu : le fichier n'est jamais modifié et les exports dessinent toujours le diagramme complet. Elles sont oubliées quand on passe à un autre diagramme ou qu'on ferme l'aperçu.

## 2.18.1+RVA.5

- Les fichiers inclus sont cherchés comme le fait l'aperçu (rendu local) : la navigation, la coloration et le Ctrl+clic sur un `!include` trouvent les mêmes fichiers que le rendu.
- Chemins relatifs de `plantuml.includepaths` (ex. `"commun/lib"`) : comptés à partir du dossier du projet ouvert dans VS Code, comme pour l'aperçu. Avant, ils n'étaient pas trouvés.
- `!include` dans un fichier inclus, à toute profondeur : cherché d'abord dans le dossier du fichier inclus, puis dans le dossier du diagramme ouvert, puis dans `plantuml.includepaths` et `plantuml.diagramsRoot`. Avant, le dossier du diagramme ouvert n'était pas consulté, et les procédures des fichiers atteints ainsi n'étaient ni colorées ni accessibles par Ctrl+clic.

## 2.18.1+RVA.4

- Ctrl+clic (ou F12) sur le chemin d'un `!include`, `!include_once`, `!include_many` ou `!includesub` : ouvre le fichier inclus dans un nouvel onglet ; le fichier courant reste ouvert.
  Comme pour tout « aller à la définition » de VS Code, l'onglet ouvert peut être un onglet d'aperçu (nom en italique), remplacé par le prochain fichier ouvert d'un simple clic : double-cliquez sur son onglet pour le garder, ou désactivez `workbench.editor.enablePreview` pour ne plus avoir d'onglets d'aperçu.
- `!includesub fichier!BLOC` : ouvre le fichier sur la ligne `!startsub BLOC` (début du fichier si le bloc n'existe pas).
- Le fichier est cherché comme pour la navigation : dossier du fichier courant, `plantuml.includepaths`, `plantuml.diagramsRoot`.
- Fichier introuvable, bibliothèque standard (`<C4/...>`) ou URL : aucune action.

## 2.18.1+RVA.3

- Plus aucune règle ni couleur de coloration dans le plugin : tout se configure dans le réglage `plantuml.coloration` du `settings.json` (voir [Configurer la coloration](#configurer-la-coloration)).
- Sans ce réglage, aucune coloration : les noms gardent les couleurs du thème ; la navigation et le plan du fichier ne changent pas.
- Les réglages `plantuml.coloration.enabled`, `plantuml.coloration.variableColor`, `plantuml.coloration.defaultColor` et `plantuml.coloration.nameRules` sont **supprimés** et remplacés par le réglage unique `plantuml.coloration`. Pour retrouver la coloration de la RVA.2, recopier l'[exemple complet](#exemple-complet) et **effacer les anciens réglages** de vos `settings.json` (voir [Erreurs courantes](#erreurs-courantes)).
- Fichier d'exemple prêt à copier : [`exemples/coloration.settings.json`](exemples/coloration.settings.json).

## 2.18.1+RVA.2

- Coloration des noms de procédures et de fonctions selon leur nom, avec des couleurs fixes quel que soit le thème ; seul le nom est coloré, à la déclaration et à chaque appel. Les règles et couleurs de cette version (`ihm` vert, `log` orange, `exigence` bleu, `adu` jaune, `Nok` rouge, `Ok` vert, rose par défaut) sont depuis la RVA.3 celles de l'[exemple complet](#exemple-complet), et non plus des valeurs intégrées.
- Règles insensibles à la casse (`ihm`, `IHM`, `Ihm`) ; le début du nom l'emporte sur `Ok`/`Nok` (`$ihmValiderNok` est vert).
- `Ok`/`Nok` ne sont reconnus que comme mot entier : `$controleOk`, `$controle_OK`, `$verifNOK` oui ; `$token`, `$book`, `$OKAY`, `$NOKIA` non.
- Coloration des variables globales, locales et des paramètres, y compris dans les chaînes (`"$msg"`).
- Seuls les noms définis dans le fichier ou dans ses `!include` sont colorés ; un nom de procédure déclaré sans `$` n'est coloré que suivi de `(`.
- Mise à jour pendant la frappe, sans enregistrer.

## 2.18.1+RVA.1

- Aller à la définition (Ctrl+clic / F12) sur les procédures, fonctions, variables globales, variables locales et paramètres.
- Recherche dans le fichier courant et dans toute la chaîne d'`!include` (`!include`, `!include_once`, `!include_many`, `!includesub`), à tous les niveaux, en tenant compte de `plantuml.includepaths` et `plantuml.diagramsRoot`.
- Si un nom est défini plusieurs fois, la navigation mène à la dernière définition avant l'appel, celle qu'utilise PlantUML ; une variable locale ou un paramètre masque une globale du même nom.
- Les modifications non enregistrées (fichier courant et fichiers inclus ouverts) sont prises en compte immédiatement.
- Plan du fichier (Outline) enrichi : procédures, fonctions et variables globales, avec variables locales et paramètres sous leur procédure ; les blocs `@startuml` restent affichés.
- Les inclusions de la bibliothèque standard (`<C4/...>`) et par URL sont ignorées.

---

# Configurer la coloration

## Où placer le réglage

Le réglage `plantuml.coloration` s'écrit dans un fichier `settings.json` de VS Code :

- **Pour tous vos projets** : Paramètres utilisateur. Palette de commandes (`Ctrl+Maj+P`) → *Préférences : Ouvrir les paramètres utilisateur (JSON)*.
- **Pour un seul projet** : le fichier `.vscode/settings.json` à la racine du dossier ouvert (à créer s'il n'existe pas). Il peut être versionné avec le projet pour partager les règles.

Si les deux existent, VS Code **combine les deux objets champ par champ** : chaque champ défini dans le projet (`rules`, `variables`, `default`, `enabled`) remplace celui de l'utilisateur, les autres sont repris de l'utilisateur. La liste `rules` est remplacée **en bloc**, jamais fusionnée règle par règle. Exemples :

| Utilisateur | Projet | Résultat |
|---|---|---|
| exemple complet | `{ "variables": "#112233" }` | règles et couleur par défaut de l'utilisateur, variables en `#112233` |
| exemple complet | `{ "rules": [ … ] }` | seulement les règles du projet, `variables` et `default` de l'utilisateur |
| exemple complet | `{ "enabled": false }` | aucune coloration dans ce projet |

Le changement est appliqué immédiatement, sans recharger VS Code.

## Format

```json
{
  "plantuml.coloration": {
    "enabled": true,
    "variables": "#B267E6",
    "default": "#D16D9E",
    "rules": [
      { "startsWith": "ihm", "color": "#4FAF6D" },
      { "contains": "Nok", "color": "#E85A4F" }
    ]
  }
}
```

| Champ | Valeur | Rôle | Si absent |
|---|---|---|---|
| `rules` | liste de règles | couleur des noms de procédures et fonctions, voir ci-dessous | aucune règle |
| `variables` | couleur `#RRGGBB` | variables globales, locales et paramètres | variables non colorées |
| `default` | couleur `#RRGGBB` | procédures et fonctions qui ne correspondent à aucune règle | non colorées |
| `enabled` | `true` / `false` | `false` coupe la coloration sans effacer la configuration | `true` |

Tous les champs sont facultatifs. Exemples : seulement `variables` pour ne colorer que les variables ; seulement `default` pour colorer toutes les procédures et fonctions de la même couleur.

## Règles acceptées

Chaque règle est un objet avec une couleur et au moins une condition :

| Champ | Signification |
|---|---|
| `startsWith` | le nom commence par ce texte |
| `contains` | le nom contient ce texte **comme mot entier** |
| `color` | couleur appliquée, obligatoire, au format `#RRGGBB` (6 chiffres hexadécimaux) |

- Le nom est comparé **sans le `$`** et **sans tenir compte de la casse** : `startsWith: "ihm"` reconnaît `$ihmAfficher`, `$IHMAfficher`, `$Ihm_afficher`.
- **Mot entier** pour `contains` : le texte doit être au début ou à la fin du nom, séparé par `_`, ou former un mot du nom en « camelCase » (commencer par une majuscule après une minuscule ou un chiffre, et être suivi d'une majuscule qui commence un nouveau mot, d'un chiffre, d'un `_` ou de la fin).

  | Nom | `contains: "Ok"` |
  |---|---|
  | `$controleOk`, `$controle_OK`, `$OK_final`, `$OkStatus`, `$checkOKValue` | oui |
  | `$token`, `$book`, `$okay`, `$OKAY`, `$controleNok` | non |

- Une règle avec `startsWith` **et** `contains` ne s'applique que si les deux correspondent.
- **L'ordre compte** : la première règle qui correspond donne la couleur. Placez les préfixes avant `Nok`/`Ok` pour que le début du nom l'emporte.
- Seuls les noms réellement définis (dans le fichier ou ses `!include`) sont colorés ; un nom déclaré sans `$` n'est coloré que suivi de `(`.

## Erreurs courantes

Une entrée invalide est ignorée sans message. VS Code souligne dans le `settings.json` les couleurs mal écrites, les champs inconnus et les règles sans `color` ; une règle sans `startsWith` ni `contains` n'est pas soulignée mais reste ignorée.

- Couleur sans `#` ou mal écrite (`"4FAF6D"`, `"vert"`, `"#4FAF6"`) : la règle ou la couleur est ignorée.
- Règle sans `startsWith` ni `contains` : ignorée.
- Virgule après le dernier élément d'une liste ou d'un objet : JSON invalide, VS Code le signale.
- Anciens réglages de la RVA.2 (`plantuml.coloration.nameRules`, `.variableColor`, `.defaultColor`, `.enabled`) : à **effacer**. Les trois premiers ne sont plus lus, mais `"plantuml.coloration.enabled": false` est encore vu par VS Code comme le champ `enabled` du nouveau réglage et **coupe toute la coloration**, même si des règles sont définies ailleurs.
- Réglage de projet avec sa propre liste `rules` : elle remplace en bloc la liste de l'utilisateur ; les règles de l'utilisateur absentes de cette liste ne s'appliquent pas dans ce projet.

## Exemple complet

Configuration de la RVA.2, à coller dans le `settings.json` (même contenu que [`exemples/coloration.settings.json`](exemples/coloration.settings.json)) :

```json
{
  "plantuml.coloration": {
    "variables": "#B267E6",
    "default": "#D16D9E",
    "rules": [
      { "startsWith": "ihm", "color": "#4FAF6D" },
      { "startsWith": "log", "color": "#E8794A" },
      { "startsWith": "exigence", "color": "#3E9EC9" },
      { "startsWith": "adu", "color": "#E0B23C" },
      { "contains": "Nok", "color": "#E85A4F" },
      { "contains": "Ok", "color": "#4FAF6D" }
    ]
  }
}
```

Si le `settings.json` contient déjà d'autres réglages, n'ajoutez que la partie `"plantuml.coloration": { … }` à l'intérieur des accolades existantes, séparée des autres réglages par une virgule.
