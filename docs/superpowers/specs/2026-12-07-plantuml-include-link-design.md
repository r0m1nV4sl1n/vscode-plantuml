# Ctrl+clic sur un `!include` : ouvrir le fichier inclus

Date : 2026-12-07 — Branche `feature/include-link` (depuis `feature/coloration`) — Version `2.18.1+RVA.4`.

## Intention
Sur une ligne `!include xxxx/yyyy.puml`, Ctrl+clic (ou F12) sur le chemin ouvre le fichier inclus
dans un onglet normal ; le fichier courant reste ouvert. Validé par l'utilisateur.

## Décisions
- Directives : `!include`, `!include_once`, `!include_many`, `!includesub fichier!BLOC`
  (saut à la ligne `!startsub BLOC`) *(proposition du concepteur, validée)*.
- Zone cliquable : le chemin entier (avec `!BLOC`), souligné au survol avec Ctrl ; pas le mot-clé.
- Résolution : celle de la navigation (`createFileSource().resolve` : dossier du fichier,
  `includepaths`, `diagramsRoot`) ; lignes commentées ignorées.
- Introuvable, `<stdlib>`, URL : aucune action *(proposition du concepteur, validée)*.
- Construction : extension du `DefinitionProvider` existant (comportement de « aller à la
  définition » : nouvel onglet, le fichier courant est conservé ; corrigé après relecture : cet
  onglet est probablement un onglet d'aperçu avec `workbench.editor.enablePreview` actif, à
  confirmer par l'utilisateur) ; fonction pure `includeAt` testée.
- `readme_rva.md` : entrée RVA.4.

## Approches
- **DefinitionProvider (retenue)** : réutilise le Ctrl+clic existant, onglet normal.
- DocumentLinkProvider : soulignement permanent de tous les chemins. Écartée.
