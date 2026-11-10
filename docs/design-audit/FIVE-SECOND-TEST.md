# 5-second test: before / after the design-system pass

Goal: check, with 3 to 5 real users, that the "after" screens **look finished and trustworthy** and that **the main
action is found faster**. These are first-impression measures, not a usability test.

- Duration: 15 minutes per person. One moderator. In person or by video, with screen sharing.
- Participants: 3 to 5 people who use SIGAO or a comparable tool (ST, SM, CE…). Avoid anyone who worked on the redesign.
- Material: the screenshots in `docs/design-audit/out/before/` and `docs/design-audit/out/after/` (regenerate them with
  `node scripts/design-audit/screenshots.mjs --label before|after`). Use the 1280 px captures, shown full screen,
  cropped to the visible height (first 800 px).

## The 6 screens (shown in this order)

| # | Screen | File | Expected main action |
| --- | --- | --- | --- |
| 1 | ST dashboard | `dashboard-st@1280.png` | Open the first dossier waiting for action |
| 2 | Appels d’offres list | `daos@1280.png` | « Nouveau DAO » (or search / filter) |
| 3 | A DAO, CE view | `dao-ce@1280.png` | « Valider l’appel d’offres » |
| 4 | New DAO, form with errors | `dao-new-errors@1280.png` | Correct the fields listed at the top |
| 5 | Users | `users@1280.png` | « Créer un utilisateur » |
| 6 | Failed login | `login-error@1280.png` | Re-enter the password |

**Counterbalancing** (avoids the "second time is easier" effect): never show the same screen twice to the same person.
Split the screens into two groups, A = {1, 3, 5} and B = {2, 4, 6}:

| Participant | Before | After |
| --- | --- | --- |
| P1, P3, P5 | A | B |
| P2, P4 | B | A |

Each person sees 6 screens: 3 "before" and 3 "after", in alternating order (before, after, before…). Don't say which
version is which.

## Moderator script (read as written, in French)

> « Merci d’avoir accepté. Je vais vous montrer quelques écrans d’une application de gestion des appels d’offres,
> chacun pendant **5 secondes seulement**. Ce n’est pas vous qu’on évalue, c’est l’écran. Il n’y a pas de bonne
> réponse. Après chaque écran, je vous poserai trois questions courtes. Prêt ? »

For each screen:

1. « Voici l’écran. » → show it **5 seconds** (timer), then hide it (black screen).
2. Ask, in order, writing the answers down word for word:
   - **Q1.** « En un mot ou une phrase : à quoi sert cet écran ? »
   - **Q2.** « Quelle est l’action principale qu’on vous propose ici ? Où était-elle ? » (let them point at a blank
     frame of the same size if they want)
   - **Q3.** « De 1 à 5, cet écran vous paraît-il **fini et digne de confiance** ? (1 = pas du tout, 5 = tout à fait).
     Pourquoi ? »
3. No comment, no hint. Next screen.

At the end (after the 6 screens):

> « Parmi tout ce que vous avez vu, qu’est-ce qui vous a semblé le plus clair ? Le plus confus ? »

## Recording sheet (one row per screen shown)

| Participant | Screen # | Version (A/B: before/after) | Q1 purpose (verbatim) | Q1 correct? (Y/N) | Q2 action (verbatim) | Q2 correct? (Y/N) | Q2 location correct? (Y/N) | Q3 score 1–5 | Q3 why (verbatim) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | 1 | before | | | | | | | |

"Correct": the purpose matches the "Screen" column; the action matches "Expected main action" (an equivalent
counts: "valider le dossier" = « Valider l’appel d’offres »).

## Analysis (about 30 min)

For each version, compute:

- **Purpose understood**: % of Q1 correct.
- **Main action found**: % of Q2 correct, and % where the location is right too.
- **Trust**: median and mean of Q3 (1–5).
- **Recurring words** in Q3 "why": cluttered / clear / unfinished / serious / colourful / old… — count them.

With 3–5 people, read the numbers as **trends, not statistics**. A clear signal in favour of "after" means:

- main action found ≥ 2 out of 3 times on every "after" screen,
- Q3 median "after" ≥ Q3 median "before" + 1,
- no "after" screen with a recurring negative word (e.g. two people saying "pas fini").

If an "after" screen does worse than its "before", note the screen and the verbatims: it's a lead for a fix, not a
reason to roll back the system as a whole.

## Moderator checklist

- [ ] 6 PNGs prepared per version, cropped to 1280×800, numbered, with no file name visible on screen
- [ ] 5 s timer (a phone stopwatch is enough), black screen between images
- [ ] Group order (A/B) prepared per participant
- [ ] Printed or spreadsheet recording sheet
- [ ] No hint about "before / after" or about the redesign
