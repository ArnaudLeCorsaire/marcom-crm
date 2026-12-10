# Dictionnaire de données Konex — v1 (à valider)

Ce document est la référence de la base Konex et de la master file. Il fixe les noms de colonnes, ce qu'elles contiennent, d'où vient l'information et qui peut la corriger. Le code de Konex et de « Importer et contrôler » le suit.

---

## 1. Principes

1. **Une seule source fait foi par information.** Quand deux sources se contredisent, la règle de ce document tranche, jamais l'ordre d'import.
2. **Identifiants permanents.** Chaque contact, entreprise, événement et CMO a un identifiant attribué une fois pour toutes. Il ne change jamais, même si le nom ou l'e-mail changent.
3. **Calculé n'est pas saisi.** Une colonne calculée (Pilot CMO d'un contact, code RMPM d'un contact…) n'est jamais tapée à la main : elle est recalculée à chaque export.
4. **Listes fermées** pour toutes les colonnes à choix (statuts, motifs, oui/non…). Pas de texte libre là où une liste existe.
5. **En-têtes en anglais, en majuscules, courts.** L'explication vit dans ce document, pas dans l'en-tête.

---

## 2. Identifiants

| Identifiant | Format | Exemple |
|---|---|---|
| CONTACT ID | `C-` + 6 chiffres | C-000123 |
| COMPANY ID | `CO-` + 5 chiffres | CO-00042 |
| EVENT ID | `EV-` + 4 chiffres | EV-0007 |
| CMO ID | `CMO-` + 3 chiffres | CMO-012 |

- **Attribution** : à la première apparition dans un fichier admis ou à la création dans Konex.
- **Jamais réattribué, jamais recalculé.** Un numéro utilisé ne sert plus à personne d'autre.
- **Fusion de deux fiches** : l'identifiant le plus ancien est gardé ; l'autre est redirigé vers lui (un export ou une liste qui le contient retrouve la bonne fiche).
- **Circuit fermé** : toute liste d'invités exportée de Konex contient le CONTACT ID. Au retour, le rapprochement se fait par cet identifiant, sans deviner.

---

## 3. Code des fichiers sources : `OWNER_EVENT_DATE`

Chaque fichier admis dans la base reçoit un code unique, utilisé partout à la place du nom du fichier.

- **OWNER** : équipe ou personne propriétaire du fichier, choisie dans une liste gérée par MarCom (ex. `MarCom`, `CIBBelgium`).
- **EVENT** : nom court de l'événement, sans espace ni accent, mots collés avec majuscules (ex. `EurofinanceCopenhague`).
- **DATE** : date de l'événement, au format `AAAA-MM-JJ` (tri chronologique naturel).
- Le tiret bas `_` ne sert qu'à séparer les trois parties.
- Un fichier qui couvre plusieurs moments d'un même événement (Lunch, Cocktail…) prend le nom de l'événement principal.

Exemple : `MarCom_EurofinanceCopenhague_2024-10-02`

---

## 4. Feuilles de la master file

La master file comporte plusieurs feuilles reliées par les identifiants. Une **vue à plat** (une ligne par contact, comme aujourd'hui) reste disponible en export pour ceux qui travaillent dans Excel. Elle est générée et ne se modifie jamais à la main.

### 4.1 CONTACTS — une ligne par personne

| Colonne | Contenu | Type | Fait foi / qui corrige |
|---|---|---|---|
| CONTACT ID | Identifiant permanent | Attribué | Konex |
| FIRST NAME | Prénom, initiale en majuscule | Saisi | Dernière saisie datée (fichier admis ou Konex) |
| LAST NAME | Nom | Saisi | Idem |
| EMAIL | Adresse principale, en minuscules, format valide | Saisi | Idem |
| OTHER EMAILS | Autres adresses connues, séparées par « ; » | Saisi | Idem |
| JOB | Fonction | Saisi | Idem |
| COMPANY ID | Lien vers COMPANIES | Rattachement | MarCom |
| COMPANY | Nom de l'entreprise (repris de COMPANIES) | Calculé | — |
| PILOT CMO | Pilot CMO du contact (règle 5.1) | **Calculé** | Jamais saisi sur un contact |
| REGIONAL CASH MGT SALES | Repris du groupe RMPM de l'entreprise | Calculé | RMPM |
| RMPM CODE | Code du groupe RMPM de l'entreprise | Calculé | RMPM + rattachement |
| PHONE | Téléphone professionnel | Saisi | Konex |
| LINKEDIN | Adresse du profil | Saisi | Konex |
| VIP | Y / N | Liste | Konex |
| INTERNAL | Y / N (collaborateur BNP Paribas) | Liste | Konex |
| PRESS/PARTNER | Press / Partner / vide | Liste | Konex |
| RECORD STATUS | Active, ou Archived avec un motif : Left the company, Changed company, Do not invite, Other | Liste | Konex |
| NOTES | Notes datées et signées | Texte libre | Konex — *à arbitrer, voir § 7* |
| SOURCES | Codes `OWNER_EVENT_DATE` des fichiers où la personne apparaît | Calculé | — |

### 4.2 COMPANIES — une ligne par entreprise

| Colonne | Contenu | Type |
|---|---|---|
| COMPANY ID | Identifiant permanent | Attribué |
| COMPANY NAME | Nom retenu | Saisi (MarCom) |
| ALIASES | Variantes rencontrées dans les fichiers (« Coca-Cola », « Coca Cola SA »…) | Calculé |
| EMAIL DOMAINS | Domaines des contacts (ex. `puma.com`) | Calculé |
| RMPM CODE | Groupe RMPM auquel l'entreprise est rattachée | Rattachement (MarCom) |
| LINK CONFIDENCE | Certain / Probable / To check / Outside RMPM | Rattachement |
| LINK SOURCE | RMPM code in file / Email domain / Name + country / Manual | Rattachement |
| PILOT CMO OVERRIDE | CMO fixé dans Konex, **uniquement** si l'entreprise est hors RMPM, avec auteur et date | Saisi (tracé) |
| SECTOR, WEBSITE, ADDRESS | Informations complémentaires | Saisi |

### 4.3 RMPM — le référentiel, en lecture seule

Importé tel quel, **une seule fois** (plus de copie du référentiel dans les fichiers d'événements).

RMPM CODE · GROUP NAME · TOP 1000/500 · STRATEGIC CLIENT · CORE 75 · GSC · GNPC · CASH MGT SECTOR · CLIENT COVERAGE · COVERAGE PILOT COUNTRY · CM PILOT COUNTRY · PILOT CMO · REGIONAL CASH MGT SALES · RCMS · RCMS POLE

Un écart constaté n'est jamais corrigé dans Konex : il est signalé aux propriétaires du référentiel.

### 4.4 EVENTS — une ligne par événement

| Colonne | Contenu |
|---|---|
| EVENT ID | Identifiant permanent |
| EVENT NAME | Nom de l'événement |
| DATE | Date de début, `AAAA-MM-JJ` |
| END DATE | Date de fin éventuelle |
| VENUE | Lieu |
| EVENT TYPE | Liste fermée (Conférence, Petit-déjeuner, Dîner…) |
| PARENT EVENT | EVENT ID de l'événement principal (pour un Lunch, un Cocktail…) |
| SOURCE | Code `OWNER_EVENT_DATE` |

Ces informations ne sont plus recopiées sur chaque ligne de contact.

### 4.5 PARTICIPATIONS — une ligne par contact et par événement

| Colonne | Contenu |
|---|---|
| CONTACT ID | Lien vers CONTACTS |
| EVENT ID | Lien vers EVENTS |
| STATUS | Liste fermée : Present · Absent · Registered · Declined · Invited (no answer) · Not invited |
| INVITED BY | CMO indiqué dans le fichier de l'événement. **Ne définit jamais le Pilot CMO.** |
| CMO ENTITY | Entité du CMO qui a invité |
| CONTACT ORIGIN | Origine du contact pour cet événement |
| CANCELLATION REASON | Motif d'annulation |
| SOURCE | Code `OWNER_EVENT_DATE` |

**Champs propres à certains événements** : INTERNAL TEAM LABEL, ENTITY, REGION, FOLLOWED COMPANIES (REFERENCE). Ils ne viennent que des feuilles de certains événements : ils sont rattachés à la participation de l'événement d'où ils viennent, et non à la fiche du contact.

### 4.6 CMOS — une ligne par CMO

CMO ID · CMO NAME · FIRST NAME · LAST NAME · EMAIL · ENTITY · REGION · RECORD STATUS

La liste complète des commerciaux, quand elle sera disponible, sera la référence de cette feuille. Chaque nom de CMO du RMPM et des fichiers est rapproché d'un CMO ID (« DUPUIS Laurent » et « Laurent Dupuis » = un seul CMO).

### 4.7 LISTS et DICTIONARY

- **LISTS** : les valeurs autorisées de chaque colonne à choix.
- **DICTIONARY** : ce document, résumé colonne par colonne.

### 4.8 Listes importées (Konex)

Une liste importée garde : son nom, son type (personnes ou entreprises), ses lignes, les colonnes reprises sur les fiches et l'historique de ses mises à jour (date, auteur, fichier, ajouts, retraits, changements). Chaque ligne d'une liste de personnes pointe vers un CONTACT ID ; une ligne sans correspondance crée une fiche. Une ligne d'une liste d'entreprises pointe vers un code RMPM ou un nom d'entreprise. Les colonnes reprises sont des informations ajoutées : elles ne remplacent jamais une valeur saisie sur la fiche.

---

## 5. Règles

### 5.1 Pilot CMO d'un contact

1. **Pilot CMO du groupe RMPM** auquel son entreprise est rattachée.
2. Si l'entreprise est **hors RMPM** : le CMO fixé dans Konex au niveau de l'entreprise (PILOT CMO OVERRIDE, tracé).
3. Sinon : vide.

Les CMO notés dans les fichiers d'événements deviennent **INVITED BY** (qui a invité, pour cet événement) et ne font jamais office de Pilot CMO.

Exemple : Marc Michel travaille chez Puma, Puma relève du groupe RMPM dont le Pilot CMO est Paul Bacon : le PILOT CMO de Marc Michel est Paul Bacon.

### 5.2 Rattachement d'une entreprise à un groupe RMPM

Le RMPM décrit des groupes, pas toutes leurs filiales. Le rattachement filiale → groupe est donc construit dans Konex et conservé pour toujours dans COMPANIES.

Signaux, du plus fiable au moins fiable :

1. Code RMPM présent dans le fichier → **Certain**
2. Domaine e-mail déjà rattaché à un groupe (ex. un contact `@puma.com` validé) → **Certain**
3. Nom proche du nom du groupe **et** même pays → **Probable**
4. Nom seul → **To check**. Jamais suffisant pour un rattachement automatique, surtout pour les noms courants.

On traite d'abord les entreprises qui ont le plus de contacts. Une entreprise sans groupe après vérification est marquée **Outside RMPM**.

### 5.3 Admission d'un fichier dans la base

Un fichier entre dans la base s'il remplit tous les critères suivants :

- toutes les valeurs de statut sont reconnues (ou converties) ;
- la date et le lieu de l'événement sont connus ;
- au moins **80 %** des lignes sont identifiables (e-mail valide, ou prénom + nom + entreprise) ;
- il a reçu son code `OWNER_EVENT_DATE`.

Sinon, il est mis en **QUARANTINE** : conservé, hors de la base, à reprendre. MarCom peut l'admettre malgré tout avec la mention **LOW RELIABILITY**, visible dans la base.

### 5.4 Reconstruction de la base

1. Le référentiel RMPM.
2. La table de rattachement filiales → groupes.
3. Les événements par couches, des plus récents et importants aux plus anciens, chacun soumis aux critères d'admission.
4. Les saisies faites dans Konex (notes, téléphones, corrections, fusions, Presse / Partenaire, CMO fixés) : exportées avant la reconstruction, réattachées après, puis fixées par les identifiants permanents.

---

## 6. Ce qui disparaît de l'ancienne master file

| Ancienne colonne | Devenir |
|---|---|
| Second bloc RMPM (« RMPM Code », « Strategic Client (CIB EMEA) (All: …) », « GSC (Only if Top Corp) Source: RMPM »…) | Supprimé : copie figée du référentiel, remplacée par la feuille RMPM |
| ID client (rang dans la liste) | Remplacé par CONTACT ID |
| E1, E2… (rang chronologique) | Remplacés par EVENT ID |
| Événement, Date, Lieu, Type, Événement principal (× chaque événement) | Passent dans EVENTS |
| CMO E1, Internal CMO Entity E1… | Deviennent INVITED BY et CMO ENTITY dans PARTICIPATIONS |
| Nb de présences | Calculé dans Konex, plus stocké |
| Fichiers sources (noms de fichiers) | Remplacé par SOURCES (codes `OWNER_EVENT_DATE`) |
| Internal Team Label et autres colonnes propres à certaines feuilles d'événements | Champs « par événement » : rattachés à la participation de l'événement d'où ils viennent (réglage par défaut d'un champ ajouté dans « Importer et contrôler ») |
| Entité, Région, Entreprises suivies (référentiel) sur les lignes des collaborateurs (CMO, RCMS) | Annuaire interne : INTERNAL ENTITY, INTERNAL REGION, FOLLOWED COMPANIES (RMPM), puis feuille CMOS |

---

## 7. État de mise en œuvre

| Élément | État |
|---|---|
| Identifiants permanents (CONTACT ID, COMPANY ID ; EVENT ID et CMO ID dans l'outil) | ✅ En place, exportés dans la master file, lus par Konex |
| Code `OWNER_EVENT_DATE` des fichiers, colonne SOURCES | ✅ En place (OWNER choisi par fichier dans l'écran Fichiers sources) |
| Critères d'admission, QUARANTINE, LOW RELIABILITY | ✅ En place ; les fichiers importés avant restent admis jusqu'à « Appliquer les critères » |
| Règle CMO : PILOT CMO calculé depuis RMPM, CMO des fichiers = INVITED BY | ✅ En place ; l'écart « CMO des fichiers ≠ référentiel » n'est plus un contrôle |
| En-têtes anglais de la master file actuelle (une feuille) | ✅ En place ; Konex lit les deux langues |
| Listes importées (Top Corporate, coder…) : rattachement, fiches créées, colonnes ajoutées, mise à jour par comparaison | ✅ En place dans Konex (Gestion des listes) ; partagées avec l'équipe, pas encore dans la master file |
| PILOT CMO OVERRIDE (entreprises hors RMPM) | À venir |
| Table filiales → groupes (domaines, alias, niveau de confiance) | À venir |
| Master file en plusieurs feuilles (CONTACTS, COMPANIES, EVENTS, PARTICIPATIONS…) | À venir |

---

## 8. Points à soumettre au privacy assessment

- **NOTES** : texte libre sur des personnes, aujourd'hui inclus dans les exports. À conserver, à restreindre ou à retirer des exports ?
- **SOURCES** et **OTHER EMAILS** : utiles au contrôle, à limiter aux administrateurs ?
- **Visibilité selon le rôle** : qui voit les téléphones, les notes, les statuts de fiche ?
- **Exports** : traçabilité (qui exporte quoi, quand) et mention de confidentialité.
- **Durée de conservation** des fiches archivées et des fichiers sources.
