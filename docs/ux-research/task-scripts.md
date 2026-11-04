# Scripts de tâches

Les libellés entre « » sont ceux de l’application. Le modérateur lit la consigne **telle quelle**, sans nommer les
boutons ni les écrans.

## Préparation (la veille, en préproduction)

Pour chaque participant, préparer avec son compte de test :

| Rôle | Dossiers à préparer | Étape |
| --- | --- | --- |
| ST | A — DAO retourné par le SM avec le commentaire « Le CPS ne mentionne pas les pénalités de retard. » | Élaboration (révision non traitée) |
| ST | B — marché en réception, prestations livrées | Réception |
| ST | C — dossier de paiement rejeté par le TP avec le motif « RIB illisible » | Liquidation |
| SM | D — DAO soumis par le ST, il manque l’avis d’appel d’offres | Validation SM |
| SM | E — DAO dont le SB a émis une réserve sur l’estimation | Prêt pour publication |
| CE | F — DAO transmis par le SM, lot 2 sans budget détaillé | Validation CE |
| SB | G — DAO validé par le CE, estimation du lot 2 supérieure de 12 % à l’enveloppe | Validation estimation SB |
| SOR | H — dossier de paiement sans ordre de paiement signé | En examen SOR |
| TP | I — dossier de paiement complet | En examen TP |

Remettre les dossiers dans leur état initial entre deux participants (script de réinitialisation de la base de test,
ou un jeu de dossiers par participant : A01…A05).

## Déroulé d’une séance (45 min)

| Min | Étape |
| --- | --- |
| 0–5 | Accueil, consentement, « on teste l’application, pas vous », penser à voix haute |
| 5–8 | Questions de contexte : ancienneté, fréquence d’utilisation de SIGAO, ce qui est le plus pénible aujourd’hui |
| 8–35 | Tâches du rôle (ci-dessous). Après chaque tâche : SEQ (1–7) et question de confiance |
| 35–40 | Questionnaire SUS |
| 40–45 | « Si vous pouviez changer une seule chose ? » Remerciements |

Définitions communes de réussite :
- **Réussie** : bon résultat, sans aide, sans erreur qui modifie le dossier.
- **Réussie avec difficulté** : bon résultat après une erreur rattrapée, une hésitation de plus d’une minute, ou une
  question au modérateur.
- **Échec** : mauvais résultat, abandon, ou blocage de plus de 3 minutes.

Pendant chaque tâche, l’observateur note : par où la personne commence (tableau de bord « Mes tâches », liste des
appels d’offres, notification), ce qu’elle lit dans l’onglet « Actions Contextuelles », les hésitations, les messages
d’erreur vus et s’ils sont compris.

---

## ST — Service Technique

**T1. Corriger un dossier retourné** (dossier A)
> « Le Service Marché vous a renvoyé un de vos dossiers. Retrouvez-le, faites ce qui est demandé et renvoyez-le-lui. »

Réussie si : le dossier A est retrouvé, le commentaire du SM est lu à voix haute ou mentionné, la correction est faite
(ajout d’une phrase sur les pénalités dans la description suffit), et le DAO repart en « Validation SM ».
À observer : trouve-t-il le dossier par « Mes tâches » (badge « Retourné ») ? Lit-il le commentaire avant d’agir ?

**T2. Perdre et retrouver sa saisie** (dossier A, après T1, ou nouveau DAO)
> Le modérateur demande de commencer un nouveau DAO, de remplir le titre et un lot, puis de **fermer l’onglet**.
> « Rouvrez la création d’un DAO. »

Réussie si : la personne choisit « Restaurer le brouillon » et retrouve sa saisie.
À observer : comprend-elle le bandeau « Brouillon non envoyé retrouvé » ? Sait-elle que les fichiers ne sont pas gardés ?

**T3. Réception avec réserves** (dossier B)
> « Les prestations ont été livrées mais deux équipements sont défectueux. Enregistrez la réception en le signalant. »

Réussie si : la réception est enregistrée avec le statut « Réception avec réserves » (ou « Non validé » selon le choix
proposé) et un commentaire qui décrit les deux équipements.

**T4. Corriger un dossier de paiement rejeté** (dossier C)
> « Un paiement a été refusé. Faites le nécessaire pour qu’il reparte. »

Réussie si : le motif « RIB illisible » est lu et « Soumettre les Corrections » est utilisé.

## SM — Service Marché

**T1. Retourner un DAO incomplet au ST** (dossier D)
> « Un DAO attend votre validation. Vérifiez-le ; s’il manque quelque chose, renvoyez-le au Service Technique en
> expliquant quoi. »

Réussie si : l’absence de l’avis d’appel d’offres est remarquée (onglet « Détails de l’Appel d’Offres »), le dossier est
renvoyé avec « Retourner au ST » puis « Confirmer le Retour », avec un commentaire qui nomme la pièce manquante.
À observer : le commentaire est-il compris comme obligatoire ? La personne vérifie-t-elle que le dossier a changé d’étape ?

**T2. Publier malgré une réserve du SB** (dossier E)
> « Un appel d’offres est prêt à être publié. Faites ce qui convient. »

Réussie si : la réserve du SB est **vue et mentionnée** avant de publier ; la décision (publier ou non) est prise en
connaissance de cause et, si publication, la justification est saisie.
Échec si : publication sans avoir vu la réserve.

## CE — Contrôleur d’État

**T1. Demander des révisions** (dossier F)
> « Un dossier attend votre avis. Le lot 2 n’a pas de budget détaillé : faites en sorte que ce soit corrigé. »

Réussie si : « Demander des Révisions » est utilisé avec un commentaire sur le lot 2 ; le dossier repart au SM.
À observer : le bouton désactivé tant que le commentaire est vide est-il compris ?

## SB — Service Budget

**T1. Émettre une réserve sur l’estimation** (dossier G)
> « Vous trouvez l’estimation du lot 2 trop élevée par rapport à l’enveloppe. Enregistrez votre avis. »

Réussie si : une réserve est émise (« Émettre une réserve sur l’estimation ? ») avec un commentaire chiffré, et la
personne comprend que le dossier **part quand même** au SM (l’avis du SB est consultatif).
Question complémentaire : « Que va-t-il se passer pour ce dossier maintenant ? » — noter la réponse mot pour mot.

## SOR — Service Ordonnateur

**T1. Rejeter un dossier de paiement** (dossier H)
> « Un dossier de paiement vous attend. Il manque l’ordre de paiement signé. Renvoyez-le pour correction. »

Réussie si : le rejet est confirmé (« Confirmer le rejet ? ») avec un motif qui nomme la pièce manquante.

## TP — Trésorier Payeur

**T1. Valider un paiement** (dossier I), puis **T2. Rejeter** (le modérateur remet le dossier en examen TP)
> T1 : « Un paiement vous attend. S’il est complet, validez-le. »
> T2 : « Même dossier, mais cette fois le RIB est illisible. Renvoyez-le. »

Réussie si : T1 confirmé par « Confirmer le paiement ? » ; T2 rejet avec motif.
À observer : la différence entre valider et rejeter est-elle claire avant de cliquer (couleurs, libellés, confirmation) ?

---

## Questions après chaque tâche

1. **SEQ** — « Globalement, cette tâche était : 1 très difficile … 7 très facile. »
2. **Confiance** — « Êtes-vous sûr(e) que votre décision a bien été enregistrée ? Comment le savez-vous ? »
3. Si difficulté : « À quel moment avez-vous hésité ? Qu’est-ce qui vous aurait aidé ? »
