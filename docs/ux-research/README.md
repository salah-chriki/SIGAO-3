# Recherche utilisateurs SIGAO — plan d’étude

Objectif : vérifier, avec les agents qui utilisent SIGAO chaque jour, que les deux décisions les plus sensibles du
circuit se font **sans erreur, sans aide et sans perte de saisie** :

1. **Retourner un dossier** (SM → ST, CE → SM) et le corriger côté ST ;
2. **Enregistrer une réserve** (SB sur l’estimation, SM qui publie malgré une réserve).

Et, avant tout nouveau chantier de conception, répondre aux hypothèses les plus risquées du registre
(`../ux-process/evidence-and-assumptions.md`) : les décisions sont-elles saisies au moment où elles sont prises ou
recopiées depuis le papier (A1), comment l’agent apprend-il qu’un dossier l’attend (A2), et les corrections déjà
livrées aident-elles vraiment (A10). D’où l’entretien de 10 minutes en début de séance (`task-scripts.md`).

Et vérifier que ces mêmes parcours fonctionnent **au lecteur d’écran** (NVDA + Brave, voir
[`screen-reader-protocol.md`](screen-reader-protocol.md)).

| Document | Contenu |
| --- | --- |
| [`task-scripts.md`](task-scripts.md) | Le déroulé d’une séance et les tâches par rôle, avec critères de réussite |
| [`screen-reader-protocol.md`](screen-reader-protocol.md) | Le passage NVDA + Brave, page par page, avec ce qui doit être annoncé |
| [`results-log.csv`](results-log.csv) | Le tableau de saisie des résultats (une ligne par participant et par tâche) |

## Participants : 5 par rôle, 20 séances

| Rôle | Nombre | Profil à rechercher dans le panel |
| --- | ---: | --- |
| ST — Service Technique | 5 | au moins 2 qui ont déjà reçu un DAO retourné ; 1 qui élabore peu de DAO |
| SM — Service Marché | 5 | au moins 2 qui publient régulièrement ; 1 arrivé depuis moins de 6 mois ; au moins 2 qui saisissent la contractualisation |
| CE — Contrôleur d’État | 5 | toutes directions confondues |
| SB — Service Budget | 5 | au moins 2 qui ont déjà émis une réserve |

SOR et TP ne sont pas recrutés : le paiement n’est pas dans l’application, ils n’auraient aucune tâche. Un entretien
court reste possible (voir `task-scripts.md`).

**Si le temps manque**, commencer par 2 ST et 2 SM (≈ 3 heures) : l’entretien et ces tâches répondent déjà à A1, A2
et à la question du circuit de renvoi. Le reste des séances confirme et mesure.

- Cinq personnes par rôle font apparaître l’essentiel des problèmes d’utilisabilité d’un parcours ; au-delà, on
  retrouve surtout les mêmes.
- **Accessibilité :** recruter au moins **2 agents qui utilisent un lecteur d’écran ou un agrandisseur** au quotidien
  (tous rôles confondus), en plus du passage NVDA fait par l’équipe. Le service RH / la cellule handicap peut aider à
  les identifier, sur la base du volontariat.
- Pas d’administrateur fonctionnel, pas de membre de l’équipe projet, pas de personne qui a formé les autres sur SIGAO.

## Format

- **45 minutes**, en présentiel sur le poste habituel de l’agent (écran, navigateur, zoom tels qu’il les utilise) ou en
  visio avec partage d’écran. Un modérateur, un observateur qui note.
- **Environnement de test** (préproduction), jamais la production : chaque participant reçoit un compte de test de son
  rôle et des dossiers préparés à la bonne étape (voir « Préparation » dans `task-scripts.md`).
- Méthode : **réflexion à voix haute**, sans aide du modérateur pendant la tâche. Si l’agent est bloqué plus de
  3 minutes, la tâche est notée « échec » et le modérateur débloque pour passer à la suite.
- Enregistrement écran + audio **uniquement avec l’accord écrit** du participant (modèle ci-dessous). Les enregistrements
  restent sur le partage de l’équipe, sont supprimés à la fin de l’analyse, et les noms n’apparaissent jamais dans le
  rapport (P01, P02…).

## Ce qu’on mesure

| Mesure | Comment | Seuil d’alerte |
| --- | --- | --- |
| Réussite de la tâche | réussie / réussie avec difficulté / échec (définitions dans `task-scripts.md`) | < 4 réussites sur 5 pour un rôle |
| Temps sur la tâche | du début de la consigne au message de confirmation | > 2× le temps médian du rôle |
| Erreurs | mauvais bouton, mauvais dossier, commentaire vide refusé, retour en arrière | toute erreur qui change le dossier |
| Facilité perçue (SEQ) | « Globalement, cette tâche était… » 1 (très difficile) à 7 (très facile) | médiane < 5 |
| Confiance | « Êtes-vous sûr(e) que votre décision a bien été enregistrée ? » oui / plutôt / non | un « non » |
| Fin de séance (SUS) | les 10 questions SUS, version française | score < 68 |

## Analyse et restitution

1. Après chaque séance : l’observateur complète `results-log.csv` le jour même.
2. Après les 20 séances : regrouper les observations par problème (pas par participant), noter pour chacun
   **combien de participants** l’ont rencontré et sa **gravité** :
   - **bloquant** — la tâche échoue ou le dossier part dans un mauvais état ;
   - **majeur** — réussite avec difficulté, erreur rattrapée, perte de saisie ;
   - **mineur** — hésitation, libellé mal compris sans conséquence.
3. Restitution d’une heure à l’équipe : les 10 problèmes les plus graves, avec un extrait vidéo ou une citation chacun,
   et une proposition de correction. Chaque problème devient un ticket.

## Calendrier indicatif

| Semaine | Étape |
| --- | --- |
| S1 | Recrutement, comptes et données de test, séance pilote avec un collègue hors projet |
| S2–S3 | 20 séances (3 par demi-journée maximum) + passage NVDA par l’équipe |
| S4 | Analyse, restitution, tickets |

## Modèle de consentement

> J’accepte de participer à une séance de test de l’application SIGAO d’environ 45 minutes. Ce n’est pas moi qui suis
> évalué(e), c’est l’application. Je peux arrêter à tout moment sans avoir à me justifier.
>
> ☐ J’accepte que l’écran et ma voix soient enregistrés. Ces enregistrements servent uniquement à l’équipe SIGAO pour
> améliorer l’application, ne sont pas transmis à ma hiérarchie et sont supprimés au plus tard le … .
>
> Nom, date, signature.
