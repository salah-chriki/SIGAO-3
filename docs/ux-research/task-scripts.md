# Scripts de tâches

Mis à jour le 2026-11-25 pour suivre l’application de `test-prod` : le circuit s’arrête à la contractualisation
(plus de tâches de réception, de liquidation, ni de SOR / TP), l’étape « Validation SM » s’appelle « Examen SM »,
l’onglet de décision s’appelle « Action », un dossier ne peut être renvoyé qu’après avoir déclaré une pièce
« non conforme » ou manquante, et le SB doit lire les pièces avant de décider.

Les libellés entre « » sont ceux de l’application. Le modérateur lit la consigne **telle quelle**, sans nommer les
boutons ni les écrans.

Chaque tâche indique ce qu’elle vérifie : une hypothèse du registre
(`../ux-process/evidence-and-assumptions.md`, A1…A10) ou un point de `../design-audit/WORKFLOW-FRICTION.md`
(B1, D1…) déjà corrigé dont on veut savoir s’il aide vraiment.

## Préparation (la veille, en préproduction)

Pour chaque participant, préparer avec son compte de test :

| Rôle | Dossier | État de départ | Étape |
| --- | --- | --- | --- |
| ST | A | DAO renvoyé par le SM avec le commentaire « Le CPS ne mentionne pas les pénalités de retard. », relayant une remarque du CE | Élaboration (révision non traitée) |
| ST | K | DAO soumis par le participant il y a 9 jours ouvrés, aujourd’hui chez le CE ; deux autres dossiers du participant à d’autres étapes | Validation CE |
| SM | D | DAO soumis par le ST, sans avis d’appel d’offres ; les autres pièces sont présentes | Examen SM |
| SM | E | DAO sur lequel le SB a émis une réserve (« lot 2 : estimation supérieure de 12 % à l’enveloppe ») | Prêt pour publication |
| SM | J | Marché attribué, lot 1, aucune étape de contractualisation enregistrée ; une feuille papier donne les dates de signature du titulaire, d’approbation et de visa de la semaine précédente | Contractualisation |
| CE | F | DAO transmis par le SM, lot 2 sans budget détaillé | Validation CE |
| SB | G | DAO validé par le CE, 4 pièces à lire, estimation du lot 2 supérieure de 12 % à l’enveloppe | Validation estimation SB |

Remettre les dossiers dans leur état initial entre deux participants (script de réinitialisation de la base de test,
ou un jeu de dossiers par participant : A01…A05).

## Déroulé d’une séance (45 min)

| Min | Étape |
| --- | --- |
| 0–4 | Accueil, consentement, « on teste l’application, pas vous », penser à voix haute |
| 4–14 | **Entretien sur le travail réel** (ci-dessous), avant de toucher à l’application |
| 14–37 | Tâches du rôle (ci-dessous). Après chaque tâche : SEQ (1–7) et question de confiance |
| 37–41 | Questionnaire SUS |
| 41–45 | « Si vous pouviez changer une seule chose ? » Remerciements |

Définitions communes de réussite :
- **Réussie** : bon résultat, sans aide, sans erreur qui modifie le dossier.
- **Réussie avec difficulté** : bon résultat après une erreur rattrapée, une hésitation de plus d’une minute, ou une
  question au modérateur.
- **Échec** : mauvais résultat, abandon, ou blocage de plus de 3 minutes.

Pendant chaque tâche, l’observateur note : par où la personne commence (tableau de bord « Mes tâches », liste des
appels d’offres, notification, recherche en haut de page), ce qu’elle lit dans l’onglet « Action », les hésitations,
les messages d’erreur vus et s’ils sont compris.

---

## Entretien sur le travail réel (10 min, tous rôles)

But : vérifier A1 (les décisions sont-elles saisies au moment où elles sont prises, ou recopiées après coup depuis
le papier ?) et A2 (comment l’agent apprend-il qu’un dossier l’attend ?). Ne pas montrer l’application. Demander des
faits récents, pas des opinions : « la dernière fois », pas « en général ».

1. « Pensez aux trois derniers dossiers sur lesquels vous êtes intervenu(e). Pour le dernier : comment avez-vous su
   qu’il vous attendait ? » (relancer : courrier, parapheur, téléphone, e-mail, SIGAO, réunion)
2. « Qu’avez-vous fait, dans l’ordre ? À quel moment avez-vous ouvert SIGAO ? »
3. « La décision a-t-elle été prise avant, pendant ou après la saisie dans SIGAO ? Existe-t-il un document papier
   signé ? Combien de temps entre la signature et la saisie ? »
4. « Avez-vous dû attendre quelqu’un, ou relancer quelqu’un ? Comment ? »
5. « Combien de dossiers avez-vous en cours en ce moment, à peu près ? » (A6)
6. « Vous arrive-t-il d’occuper un autre rôle, ou de saisir pour un collègue ? » (A4)
7. Si l’agent a déjà reçu ou fait un renvoi : « Racontez le dernier. Combien d’allers-retours ? Qu’est-ce qui a
   pris du temps ? » (A3)

Noter mot pour mot dans `observations` du journal, tâche `INT`. Coder `start_point` avec la source réelle citée
(`papier`, `telephone`, `email`, `notification`, `mes-taches`, `liste`).

---

## ST — Service Technique

**T1. Corriger un dossier renvoyé** (dossier A) — vérifie A10, C1, C2
> « Le Service Marché vous a renvoyé un de vos dossiers. Retrouvez-le, faites ce qui est demandé et renvoyez-le-lui. »

Réussie si : le dossier A est retrouvé, la remarque est lue à voix haute ou mentionnée, la correction est faite
(ajout d’une phrase sur les pénalités dans la description suffit), et le DAO repart en « Examen SM ».
À observer : trouve-t-il le dossier par « Mes tâches » (badge « Retourné ») ? Lit-il la remarque avant d’agir ?
Voit-il que la remarque vient au départ du Contrôleur d’État ? Remplit-il la « Réponse aux remarques » sans y être
invité ?

**T2. Perdre et retrouver sa saisie** (nouveau DAO) — vérifie E2, E3, E7
> Le modérateur demande de commencer un nouveau DAO, de remplir le titre et un lot, puis de **fermer l’onglet**.
> « Rouvrez la création d’un DAO. »

Réussie si : la personne choisit « Restaurer le brouillon » et retrouve sa saisie.
À observer : comprend-elle le bandeau « Brouillon non envoyé retrouvé » ? Sait-elle que les fichiers ne sont pas gardés
et que ce brouillon n’existe que sur ce poste ?

**T3. Savoir où en est un dossier** (dossier K) — vérifie le bandeau « Chez » et la colonne « En attente de »
> « Un de vos dossiers ne revient pas. Dites-moi chez qui il se trouve et depuis quand. »

Réussie si : la réponse donne « Contrôleur d’État » et une durée juste (± 1 jour), en moins de 2 minutes.
À observer : premier clic (liste, tableau de bord, recherche) ; lit-il la colonne « En attente de » ou ouvre-t-il le
dossier ? Dit-il qu’il appellerait quelqu’un ?

## SM — Service Marché

**T1. Renvoyer un DAO incomplet au ST** (dossier D) — vérifie D1, B1, la règle « pièce non conforme »
> « Un DAO attend votre examen. Vérifiez-le ; s’il manque quelque chose, renvoyez-le au Service Technique en
> expliquant quoi. »

Réussie si : l’absence de l’avis d’appel d’offres est remarquée, la pièce est déclarée manquante dans l’onglet
« Documents », le dossier est renvoyé par « Retourner au ST pour corrections » puis « Retourner au ST », avec un
commentaire qui nomme la pièce.
À observer : lit-il le bloc « Ce que vous validez » ? Quand « Retourner » est désactivé, lit-il et comprend-il la
raison donnée à côté ? Vérifie-t-il que le dossier a changé d’étape ?

**T2. Publier malgré une réserve du SB** (dossier E) — vérifie la réserve consultative
> « Un appel d’offres est prêt à être publié. Faites ce qui convient. »

Réussie si : la réserve du SB est **vue et mentionnée** avant de publier ; la décision (publier ou non) est prise en
connaissance de cause et, si publication, la « Justification de la publication malgré la réserve » est saisie.
Échec si : publication sans avoir vu la réserve.

**T3. Enregistrer des étapes signées sur papier** (dossier J, feuille papier remise) — vérifie A1, F2
> « Ces étapes du marché ont été signées la semaine dernière. Enregistrez-les dans SIGAO. »

Réussie si : la signature du titulaire, l’approbation et le visa sont enregistrés avec les dates de la feuille (et non
la date du jour).
Mesurer le temps. À observer : nombre de dialogues ouverts, dates saisies au clavier ou au calendrier, erreurs de
date, commentaires spontanés (« d’habitude je fais ça… »).

## CE — Contrôleur d’État

**T1. Demander des révisions** (dossier F) — vérifie D1, B1, la règle « pièce non conforme »
> « Un dossier attend votre avis. Le lot 2 n’a pas de budget détaillé : faites en sorte que ce soit corrigé. »

Réussie si : une pièce est déclarée non conforme, « Demander des révisions » est utilisé avec un commentaire sur le
lot 2, et le dossier repart au SM.
À observer : quand « Demander des révisions » est désactivé, la raison est-elle lue et comprise ? Le participant
sait-il que sa remarque passera par le SM avant d’arriver au ST ?

## SB — Service Budget

**T1. Émettre une réserve sur l’estimation** (dossier G) — vérifie D2 (lecture obligatoire), D1
> « Vous trouvez l’estimation du lot 2 trop élevée par rapport à l’enveloppe. Enregistrez votre avis. »

Réussie si : les 4 pièces sont consultées, une réserve est émise (« Émettre la réserve ») avec un motif chiffré, et la
personne comprend que le dossier **part quand même** au SM (l’avis du SB est consultatif).
Question complémentaire : « Que va-t-il se passer pour ce dossier maintenant ? » — noter la réponse mot pour mot.
À observer : trouve-t-il le montant du lot 2 sans changer d’onglet ? Ressent-il la lecture obligatoire comme une
contrainte inutile ?

## SOR et TP

Pas de tâche : le paiement n’est pas dans l’application. Si le service le souhaite, un entretien de 15 minutes
(l’entretien ci-dessus, questions 1 à 5) dit ce que ces rôles attendent de SIGAO avant d’étendre le périmètre (A5).

---

## Questions après chaque tâche

1. **SEQ** — « Globalement, cette tâche était : 1 très difficile … 7 très facile. »
2. **Confiance** — « Êtes-vous sûr(e) que votre décision a bien été enregistrée ? Comment le savez-vous ? »
3. Si difficulté : « À quel moment avez-vous hésité ? Qu’est-ce qui vous aurait aidé ? »
