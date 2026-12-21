# Réduire les cadres d'un diagramme de séquence dans l'aperçu

Date : 2026-12-07. Branche `feature/fold-frames`, partie de `feature/include-search`. Version `2.18.1+RVA.6`.

## Intention
Certains diagrammes de séquence sont trop grands pour être lus d'un coup dans l'aperçu.
L'utilisateur veut réduire des cadres comme `loop`, `alt` ou `group` directement dans l'aperçu,
à la manière du repli d'une fonction dans la marge d'un éditeur de code.
Il clique sur l'en-tête d'un cadre pour le réduire, et clique de nouveau pour le déplier.

## Objectifs
- Les blocs concernés sont ceux des diagrammes de séquence : `loop`, `alt` / `else`, `opt`, `par`,
  `break`, `critical` et `group`.
- Le fonctionnement est le même dans tous les cas :
  - quand le cadre est écrit directement dans le diagramme ;
  - quand il est produit par une `!procedure` ou une `!function` ;
  - quand il vient d'un fichier `!include`, à toute profondeur.
- Chaque cadre se réduit indépendamment des autres. Une procédure appelée trois fois produit trois
  cadres, que l'on réduit séparément.
- Un cadre réduit garde son en-tête et son libellé, par exemple `loop 10 fois`. À l'intérieur
  s'affiche une seule ligne en pointillés, `… contenu masqué …` *(proposition du concepteur)*.
- Un clic sur le libellé d'un `else` ne réduit que cette branche. Un clic sur l'en-tête `alt`
  réduit tout le bloc *(proposition du concepteur)*.
- Les participants restent tous visibles, dans le même ordre, même quand leurs messages sont masqués.
- Les cadres imbriqués conservent leur état. Si on replie puis déplie le cadre parent, un enfant
  réduit avant reste réduit.
- Un bouton « Tout déplier » est ajouté dans la barre de l'aperçu. Il n'est visible que lorsqu'au
  moins un cadre est réduit *(proposition du concepteur)*.

## Non-objectifs
- Les autres types de diagrammes ne sont pas couverts pour l'instant. Les suites prévues sont les
  cas d'utilisation (`package`, `rectangle`) et les diagrammes d'état (états composés). La structure
  du code doit permettre de les ajouter, mais rien n'est construit pour eux maintenant.
- Les réductions ne sont pas mémorisées une fois l'aperçu fermé. Elles disparaissent aussi quand on
  passe à un autre diagramme.
- Le rendu par serveur PlantUML (`plantuml.render` = `PlantUMLServer`) n'est pas pris en charge.
  L'aperçu y reste tel qu'aujourd'hui, sans zone cliquable.
- L'export (fichiers PNG/SVG) n'est jamais concerné, et le fichier source n'est jamais modifié.

## Ce qui ne doit jamais arriver
- Un aperçu qui ne s'affiche plus, ou qui s'affiche différemment, alors qu'aucun cadre n'est réduit.
- Une modification du fichier de l'utilisateur.
- Un ralentissement notable pour les diagrammes qui ne sont pas des diagrammes de séquence.
- Un clic qui réduit un autre cadre que celui visé.

## Contraintes constatées
Ces points ont été vérifiés le 2026-12-07 avec PlantUML 1.2026.8.

- **L'aperçu actuel.** Le rendu SVG s'affiche dans une balise `<img>` (data URL). Les liens sont
  rendus cliquables par une image map produite par `-pipemap`. Les zones `<area>` sont mises à
  l'échelle par `imageMapResizer.js` et interceptées par `hyperlink.js`. Le clic sur l'image sert
  aussi au zoom (`zoom.js`, `addClickEvent`).
- **Une image par page.** En cas de `newpage`, chaque page est rendue séparément
  (`-pipeimageindex n`).
- **Le texte final.** `java -jar plantuml.jar -preproc -pipe` renvoie le texte une fois
  préprocesseur appliqué. Ce texte a les caractéristiques suivantes :
  - les include sont résolus avec le même `-Dplantuml.include.path` que le rendu ;
  - les appels de procédures et de fonctions sont développés ;
  - les `!if` sont tranchés ;
  - les variables sont remplacées par leur valeur ;
  - `!theme` est remplacé par des blocs `<style>` et `skinparam`.

  On peut redessiner le diagramme à partir de ce texte, mais l'équivalence avec le rendu du texte
  original n'est pas garantie dans tous les cas.
- **Le SVG des cadres.** Il ne porte aucun identifiant de cadre. Les en-têtes y sont des `<text>`
  en gras (`font-weight="700"`), dans l'ordre du texte :
  - `loop` puis `[10 fois]` ;
  - `critical` puis `[crit]` ;
  - pour un `else`, seulement `[autre]` ;
  - pour un `group Mon titre [second]`, `Mon titre` puis `[second]`.

  Chaque `<text>` a une position (`x`, `y`, `textLength`).
- **Une ligne de délai** `... texte ...` à l'intérieur d'un cadre s'affiche correctement.

## Approches
- **Retenue : passer par le texte final de PlantUML.** C'est la seule approche qui distingue les
  différents appels d'une même procédure.
  1. Le plugin demande à PlantUML le texte final du diagramme.
  2. Il y numérote les cadres.
  3. Il redessine à partir de ce texte, avec les cadres choisis réduits.
  4. Il pose une zone cliquable sur chaque en-tête de l'image.
- Écartée : refaire le préprocesseur dans le plugin (procédures paramétrées, `!if`, `!while`). Le
  travail serait énorme, et le résultat divergerait de PlantUML.
- Écartée : annoter les blocs dans les sources. Une procédure n'est écrite qu'une fois, ce qui ne
  permet pas de distinguer ses appels.
- Écartées pour l'interaction : un lien dans l'éditeur au-dessus de chaque bloc, et le suivi des
  replis de la marge (VS Code ne donne pas l'état des replis aux extensions). L'utilisateur a
  choisi le clic sur l'en-tête dans l'aperçu.

## Fonctionnement décidé
1. **Aucun cadre réduit : rendu inchangé.** Le diagramme est dessiné comme aujourd'hui, à partir du
   texte original, ce qui évite tout risque de différence. Le texte final est demandé en parallèle,
   uniquement pour connaître les cadres et poser les zones cliquables.
2. **Au moins un cadre réduit.** Le diagramme est dessiné à partir du texte final, dans lequel le
   contenu des cadres réduits est remplacé par la ligne de délai. Le préambule de participants
   décrit au point 4 y est ajouté.
3. **Identité d'un cadre.** C'est son numéro d'ordre dans le texte final, en comptant toutes les
   pages et en traitant chaque `else` comme une branche. Le libellé de l'en-tête est mémorisé avec
   ce numéro. Après chaque nouveau rendu (frappe, sauvegarde, fichier inclus modifié), une réduction
   dont l'en-tête ne correspond plus est abandonnée, et le cadre est déplié.
4. **Participants conservés.** Avant le premier message, le texte rendu déclare tous les
   participants dans leur ordre d'apparition dans le texte final complet, non réduit. Il faut
   respecter les déclarations explicites existantes, avec leur type (`actor`, `database`…), leurs
   alias et leurs `box`.
5. **Zones cliquables.** Les en-têtes sont retrouvés dans le SVG de chaque page : on prend les
   `<text>` en gras dans l'ordre, et on les fait correspondre aux en-têtes attendus. Les en-têtes
   attendus sont les cadres visibles du texte rendu, puisque les enfants d'un cadre réduit ne sont
   pas dessinés. On ajoute une `<area>` par en-tête, qui porte le numéro du cadre, au même endroit
   que les zones de liens, pour qu'elle suive le zoom. Si la correspondance échoue sur une page, on
   ne pose aucune zone sur cette page : il vaut mieux ne rien proposer que réduire le mauvais cadre.
6. **Clic.** Un clic sur une zone d'en-tête bascule l'état du cadre. Il ne déclenche ni le zoom ni
   la sélection, sur le modèle de `hyperlink.js`. Le pointeur de la souris change au survol, et une
   info-bulle indique « Réduire » ou « Déplier ». Le zoom et la page courante sont conservés après
   le nouveau rendu.
7. **Échec du texte final.** Si le texte final ne peut pas être obtenu (erreur de syntaxe, Java
   absent, serveur PlantUML), l'aperçu se comporte exactement comme aujourd'hui, sans zone cliquable.
8. **Diagrammes concernés.** Les zones ne sont proposées que pour les diagrammes de séquence. Les
   mots-clés `group` et `end` existent aussi dans les diagrammes d'activité, il faut donc les
   distinguer. En cas de doute sur le type, on ne propose rien.

9. **`autonumber` : les numéros d'origine sont gardés** *(décision de l'utilisateur)*. Chaque
   message visible porte le même numéro que dans le rendu sans réduction. Les messages masqués
   sont comptés, et la numérotation est relancée après la ligne de délai, en respectant le départ,
   le pas, le format, `autonumber stop` / `resume` et les numéros hiérarchiques s'ils sont utilisés.
   Les numéros sont eux aussi des `<text>` en gras dans le SVG : la lecture des en-têtes doit les
   écarter.
10. **Cadre impossible à réduire** *(choix du concepteur, après relecture)*. Masquer un contenu
    peut rendre le texte invalide pour PlantUML, par exemple :
    - un `return` placé après le cadre alors que l'appel correspondant est dedans ;
    - un `activate` / `deactivate`, un `create` ou un `destroy` à cheval sur la limite du cadre.

    Si le rendu réduit échoue, la dernière réduction est annulée, le rendu précédent est conservé,
    et une courte bulle (`tip.js`) indique que ce cadre ne peut pas être réduit. Aucune erreur n'est
    jamais affichée à cause d'une réduction. Les lignes de vie actives ne sont pas reconstituées.
11. **Cadre contenant un `newpage`** *(choix du concepteur)*. Il n'est pas réductible, et aucune
    zone n'est posée sur son en-tête.
12. **Nombre de pages** *(choix du concepteur)*. Le rendu réduit compte les pages sur le texte
    final, donc avec les `newpage` venus des procédures et des include. Le calcul existant pour le
    rendu sans réduction n'est pas modifié.
13. **Identité après une modification** *(choix du concepteur, remplace la fin du point 3)*.
    L'ancienne et la nouvelle liste d'en-têtes (libellé et chemin des cadres parents) sont alignées
    comme le fait un outil de comparaison de fichiers. Une réduction dont le cadre n'est pas
    rattaché de façon certaine est abandonnée, et ce cadre redevient déplié. Ainsi, une réduction
    ne glisse jamais sur un cadre voisin qui porte le même libellé.
14. **Détection du type de diagramme.** La racine du SVG porte `data-diagram-type="SEQUENCE"` : c'est
    ce critère qui décide du point 8.

## Laissé au constructeur
- La lecture de `data-diagram-type` dans le SVG, page par page.
- L'analyse des blocs : imbrication, `end` / `end group`, `else` sur les seuls `alt` et `critical`,
  lignes commentées, blocs `note … end note` qui contiennent le mot `end`. Les cas `ref over … end ref`,
  `box … end box` et `partition` ne sont pas des cadres réductibles.
- La forme exacte de la correspondance entre les `<text>` du SVG et les en-têtes attendus. Les
  libellés vides et les caractères spéciaux sont échappés en XML.
- La façon de lancer `-preproc` avec les mêmes arguments que le rendu local (`commandArgs`,
  `jarArgs`, include path), et sa mise en cache tant que le texte n'a pas changé.
- La transmission des zones d'en-tête au webview : soit ajoutées à l'image map de la page, soit dans
  une map dédiée.
- Toutes les fonctions qui n'ont pas besoin de VS Code (analyse des blocs, réduction du texte,
  préambule de participants, lecture des en-têtes du SVG) sont écrites dans des modules purs, testés
  avec Mocha comme `src/plantuml/navigation/*`.

## Livrables
- Le code, avec des tests unitaires sur les modules purs.
- `readme_rva.md` : une entrée pour la RVA.6.
- `package.json` et `package-lock.json` : version `2.18.1+RVA.6`.
