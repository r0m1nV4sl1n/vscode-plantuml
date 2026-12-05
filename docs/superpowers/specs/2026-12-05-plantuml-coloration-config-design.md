# Coloration PlantUML — configuration entièrement externe

Date : 2026-12-05 — Branche `feature/coloration` — Version cible `2.18.1+RVA.3` *(proposée, validée)*.

## Intention

Aucune règle ni couleur de coloration ne doit être inscrite dans le plugin. Toute la
configuration vient du `settings.json` de l'utilisateur (niveau utilisateur ou projet).
Sans configuration : aucune coloration, navigation et Outline inchangées.

## Décisions

- **Un seul réglage objet `plantuml.coloration`** (option B choisie par l'utilisateur), défaut `{}` :

| Champ | Type | Rôle | Absent |
|---|---|---|---|
| `enabled` | booléen | `false` coupe la coloration sans effacer la config | `true` |
| `variables` | `#RRGGBB` | couleur des variables globales, locales, paramètres | non colorées |
| `default` | `#RRGGBB` | couleur des procédures/fonctions sans règle | non colorées |
| `rules` | tableau | `{ startsWith?, contains?, color }`, première qui correspond | aucune règle |

- Sémantique des règles inchangée (révision 1) : casse ignorée, `contains` = mot entier,
  priorité dans l'ordre ; `startsWith` et `contains` ensemble = les deux doivent correspondre.
- **Retirés :** `plantuml.coloration.enabled`, `.variableColor`, `.defaultColor`, `.nameRules`
  (VS Code ne permet pas un réglage objet et des sous-réglages du même nom) ; constantes
  `DEFAULT_NAME_RULES`, `DEFAULT_VARIABLE_COLOR`, `DEFAULT_PROCEDURE_COLOR` du code. Pas de
  migration automatique : l'exemple documenté reproduit la configuration actuelle.
- Entrées invalides ignorées sans erreur (`sanitizeRules`, couleur invalide = champ absent) ;
  schéma JSON dans `package.json` pour l'autocomplétion et le soulignement des erreurs.

## Documentation

- `readme_rva.md`, section « Configurer la coloration » : où placer le réglage (Paramètres
  utilisateur / `.vscode/settings.json` du projet ; VS Code fusionne les objets champ par
  champ, la liste `rules` du projet remplace celle de l'utilisateur en bloc — corrigé après
  relecture), format, règles acceptées, exemples de correspondance, erreurs courantes (dont
  l'ancien `plantuml.coloration.enabled: false`, encore vu comme `enabled`).
- `exemples/coloration.settings.json` : configuration actuelle complète (6 règles, `#B267E6`,
  `#D16D9E`), prête à coller.
- Entrée `2.18.1+RVA.3` dans `readme_rva.md`.

## Approches

Une seule voie sensée : conserver le calcul pur `colorRanges` (déjà testé) et ne changer que
le format du réglage et sa lecture. Un fichier JSON séparé a été écarté par l'utilisateur au
profit du `settings.json`.

## Non-objectifs

Migration automatique des anciens réglages ; fichier de configuration hors `settings.json`.
