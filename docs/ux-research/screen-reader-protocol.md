# Passage lecteur d’écran : NVDA + Brave

Un membre de l’équipe (pas l’auteur des écrans testés) parcourt les mêmes tâches que les participants **au clavier et
à l’oreille seulement**, écran éteint ou masqué (NVDA : `Insert + S` jusqu’à « mode écran voilé », ou rideau d’écran
avec `Insert + Ctrl + Échap`). Durée : une demi-journée par passage.

Ce passage complète les contrôles automatiques (axe dans Storybook, l’e2e et Lighthouse), qui ne voient pas tout :
ordre de lecture, annonces des changements, sens des libellés, pièges au clavier.

## Installation

| Élément | Réglage |
| --- | --- |
| Windows 10/11 | poste standard de l’agence |
| **NVDA** | dernière version stable depuis nvaccess.org ; voix française ; « Lire la ponctuation : quelques » |
| **Brave** | dernière version stable ; boucliers Brave **désactivés pour l’environnement de test** (ils peuvent bloquer des scripts de l’application) ; zoom 100 % |
| Application | préproduction, comptes de test des rôles ST, SM, CE, SB (SOR et TP n’ont pas de tâche dans l’application) |
| Contre-test | refaire les points en échec avec **NVDA + Firefox** : un défaut présent dans les deux navigateurs vient de l’application, pas de Brave |

Brave est basé sur Chromium : NVDA y lit les pages en **mode navigation** comme dans Chrome. Si une page reste muette,
vérifier d’abord `Insert + Espace` (bascule navigation / formulaire) avant de noter un défaut.

## Commandes NVDA utilisées

| Touche | Action |
| --- | --- |
| `H` / `Maj + H` | titre suivant / précédent ; `1`… `3` pour un niveau |
| `D` | repère suivant (bannière, navigation, principal, région) |
| `Insert + F7` | liste des liens, titres, champs, boutons, repères |
| `Tab` / `Maj + Tab` | élément interactif suivant / précédent |
| `F` / `B` / `T` / `E` | champ / bouton / tableau / champ de saisie suivant |
| `Ctrl + Alt + flèches` | se déplacer dans un tableau (en-têtes annoncés ?) |
| `Insert + Espace` | mode navigation / mode formulaire |
| `Insert + Tab` | relire l’élément qui a le focus |

## Parcours et résultats attendus

Pour chaque ligne : **OK**, **défaut** (avec ce qui a été entendu, mot pour mot) ou **non testé**. Le critère WCAG 2.1
sert à classer le défaut.

### 1. Connexion et en-tête (toutes pages)

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 1.1 | Ouvrir `/login`, `Tab` | « Email, modifiable », puis « Mot de passe, protégé » ; le bouton « Se connecter » | 1.3.1, 4.1.2 |
| 1.2 | Envoyer le formulaire vide | l’erreur est annoncée sans déplacer la souris | 3.3.1, 4.1.3 |
| 1.3 | Première touche `Tab` après connexion | « Aller au contenu principal, lien » ; Entrée amène le focus dans le contenu | 2.4.1 |
| 1.4 | `D` | repères bannière, « Navigation principale », principal | 1.3.1 |
| 1.5 | Liens de navigation | le lien de la page courante annonce « page actuelle » ; aucun lien muet entre 768 et 1024 px | 2.4.4, 4.1.2 |

### 2. « Mes tâches » (tableau de bord)

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 2.1 | `H` | un seul titre de niveau 1 « Mes tâches », puis la section du tableau en niveau 2 | 1.3.1, 2.4.6 |
| 2.2 | `T` puis `Ctrl + Alt + flèches` | légende du tableau annoncée ; en-têtes de colonne et de ligne (référence du dossier) lus à chaque cellule | 1.3.1 |
| 2.3 | Bouton de tri d’une colonne | « Trier par … », puis l’état « croissant / décroissant » annoncé | 4.1.2 |
| 2.4 | Ligne d’un dossier retourné | « Retourné » est lu en texte (pas seulement une couleur) | 1.4.1 |

### 3. Page d’un DAO

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 3.1 | `H` | « h1 » = nom du dossier ; les titres des cartes d’action suivent dans l’ordre | 1.3.1 |
| 3.2 | Fil d’Ariane | « Fil d’Ariane, navigation » ; dernier élément « page actuelle » | 2.4.8 |
| 3.3 | Onglet « Action » | l’étape et ce qui est attendu de l’agent sont lus avant les boutons | 1.3.2 |
| 3.4 | Liste des onglets | « Action, onglet, sélectionné, 1 sur N » (Action, Documents, Dossier, Échéancier, Acteurs, Historique selon le rôle) ; flèches pour changer d’onglet | 4.1.2 |

### 4. Retourner un dossier (SM → ST)

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 4.1 | « Retourner au ST » | la boîte de dialogue s’ouvre, son titre est annoncé, le focus est dedans | 2.4.3, 4.1.2 |
| 4.2 | `Tab` dans la boîte | le focus ne sort pas de la boîte ; `Échap` la ferme et rend le focus au bouton | 2.1.2, 2.4.3 |
| 4.3 | Confirmer sans commentaire | l’erreur « Un commentaire est obligatoire… » est lue, le focus va sur le champ | 3.3.1, 3.3.3 |
| 4.4 | Le champ commentaire | son libellé, « obligatoire » et l’aide sont lus ensemble | 3.3.2 |
| 4.5 | Confirmer | le message de succès est annoncé (toast) **et** l’étape affichée change | 4.1.3 |

### 5. Enregistrer une réserve (SB)

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 5.1 | Ouvrir « Émettre une réserve sur l’estimation ? » | titre et description lus ; on comprend que le dossier part au SM | 3.3.2 |
| 5.2 | Bouton de confirmation désactivé sans commentaire | l’état « indisponible » est annoncé **et** la raison est trouvable (texte d’aide) | 3.3.2, 4.1.2 |
| 5.3 | Valider | succès annoncé ; côté SM, la réserve est lue sur l’étape de publication | 4.1.3 |

### 6. Formulaire « Créer un DAO » et brouillons

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 6.1 | `F` sur chaque champ | libellé + « obligatoire » ; aucun champ seulement décrit par son exemple | 1.3.1, 3.3.2 |
| 6.2 | « Soumettre pour Validation » formulaire vide | le récapitulatif « N champs à corriger » est lu ; chaque lien amène au champ ; chaque champ annonce son erreur | 3.3.1 |
| 6.3 | Saisir puis fermer l’onglet, rouvrir | le bandeau « Brouillon non envoyé retrouvé » est lu ; ses deux boutons sont clairs | 3.3.4 |
| 6.4 | Sélecteur de date | utilisable au clavier, date lue en clair | 2.1.1 |

### 7. Expiration de session

| # | Action | Attendu | WCAG |
| --- | --- | --- | --- |
| 7.1 | Session à 5 minutes de la fin (compte de test à jeton court) | l’alerte « Votre session expire à … » prend le focus et est lue | 2.2.1, 4.1.3 |
| 7.2 | Laisser expirer | page de connexion avec « Votre session a expiré » lu ; après connexion, retour sur la même page | 3.2.5 |

## Relevé des défauts

Une ligne par défaut, dans le même tableau que les séances (`results-log.csv`, colonne `source` = `nvda-brave`) :
page, étape, ce qui a été **entendu** (mot pour mot), ce qui était attendu, critère WCAG, gravité (bloquant / majeur /
mineur), reproduit sous Firefox (oui / non).
