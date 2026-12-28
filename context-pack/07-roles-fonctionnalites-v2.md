# SenFish — Rôles et fonctionnalités (version corrigée)

Plateforme intelligente de gestion des ressources halieutiques du Sénégal.

Cette version intègre les décisions prises pour lever les points à clarifier (voir la section « Décisions » en fin de document).

| Code | Fonctionnalité |
|---|---|
| 4.1 | Prévision des zones de pêche |
| 4.2 | Sécurité des pêcheurs (SOS) |
| 4.3 | Traçabilité du poisson et chaîne du froid |
| 4.4 | Prévision des prix |
| 4.5 | Détection des activités suspectes (pêche INN) |

---

## 1. ADMIN

Supervise la plateforme. Ne traite pas les alertes métier (SOS, INN) : séparation des tâches.

### Gestion de la plateforme
- Créer les comptes `AUTORITE_MARITIME` et `INSPECTEUR_HALIEUTIQUE`
- Valider les inscriptions des pêcheurs (statut `EN_ATTENTE` → `ACTIF`)
- Affecter chaque inspecteur à un ou plusieurs débarcadères
- Enrôler les embarcations et les balises IoT (une balise = un `device_id` + un secret)
- Consulter le journal d'audit global (immuable, lecture seule)

### Par fonctionnalité
- **4.1 Zones de pêche** : configurer les seuils de houle
- **4.2 Sécurité** : configurer les seuils d'alerte
- **4.3 Traçabilité** : configurer les seuils de la chaîne du froid (`> 4 °C` frais, `> -18 °C` surgelé)
- **4.4 Prix** : configurer l'horizon de prévision (7 ou 14 jours) et la liste des débarcadères
- **4.5 Pêche INN** : gérer les polygones des zones protégées (AMP) et les seuils de détection

---

## 2. AUTORITE_MARITIME

DPSP, Marine Nationale, secours en mer. Compte créé par l'ADMIN.

### Par fonctionnalité
- **4.1 Zones de pêche** : consulter l'indicateur de sécurité de la mer (lecture seule)
- **4.2 Sécurité**
  - Superviser la flotte en temps réel (toutes les embarcations)
  - Recevoir les alertes SOS avec dernière position connue, trajectoire et profil de l'embarcation
  - Coordonner les secours : acquittement, puis résolution
  - Clôturer un SOS en `FAUSSE_ALERTE`
- **4.3 Traçabilité** : **lecture seule** des lots, pour croiser un lot et sa zone de capture lors d'une enquête
- **4.4 Prix** : aucun
- **4.5 Pêche INN**
  - Recevoir les alertes ciblées avec sévérité et preuves géospatiales
  - Enquêter et statuer : `DETECTEE` → `EN_ENQUETE` → `CONFIRMEE_INFRACTION` ou `FAUSSE_ALERTE`

---

## 3. PECHEUR

Capitaine de pirogue ou armateur artisanal. Inscription libre, activée après validation par l'ADMIN.

Les droits ne dépendent plus d'un simple `owner_id` : ils dépendent de l'**appartenance à l'embarcation** et de la **fonction** tenue sur elle (`ARMATEUR` ou `CAPITAINE`).

### Par fonction sur une embarcation
- **ARMATEUR** : voit ses embarcations et leurs balises, gère l'équipage (ajouter ou retirer un capitaine), consulte les lots et les SOS de ses embarcations
- **CAPITAINE** : déclenche et annule les SOS, enregistre les captures, consulte les zones de pêche, pour les embarcations où il est rattaché

### Par fonctionnalité
- **4.1 Zones de pêche**
  - Consulter les zones favorables par espèce (Sardinelle, Thiof, Dorade, Thon albacore, Poulpe, Crevette)
  - Voir le score de pertinence, les facteurs océanographiques et l'indicateur de sécurité de la mer
- **4.2 Sécurité**
  - Suivre ses embarcations et ses balises
  - Déclencher un SOS manuel
  - **Annuler un SOS manuel** qu'il a lui-même déclenché (motif obligatoire, l'autorité en est notifiée)
  - Recevoir les alertes sécurité mer
- **4.3 Traçabilité** : enregistrer ses captures sous forme de lots (`CAPTURE`) avec lieu, espèce, poids et photo
- **4.4 Prix**
  - Consulter les prévisions de prix (7 ou 14 jours)
  - Comparer les débarcadères et voir le meilleur point de vente
- **4.5 Pêche INN** : aucun accès

---

## 4. INSPECTEUR_HALIEUTIQUE

Agent de quai, contrôleur sanitaire et de mareyage. Compte créé par l'ADMIN. **Limité aux débarcadères qui lui sont affectés.**

### Par fonctionnalité
- **4.1 Zones de pêche** : aucun
- **4.2 Sécurité** : aucun
- **4.3 Traçabilité** (uniquement sur les lots de ses débarcadères)
  - Valider le débarquement (`DEBARQUE`)
  - Enregistrer les étapes de transport et de chambre froide (`EN_TRANSPORT`, `EN_CHAMBRE_FROIDE`)
  - Saisir des relevés de température
  - Déclarer une non-conformité sanitaire (`NON_CONFORME`)
  - **Autoriser la mise en vente** (`EN_VENTE`) après contrôle de conformité
- **4.4 Prix** : saisir les relevés de prix quotidiens, pour ses débarcadères
- **4.5 Pêche INN** : aucun

---

## 5. OPERATEUR_IOT

Équipement embarqué : balise GPS/AIS/VMS et sonde de chaîne du froid. Ce n'est **pas un compte utilisateur** : il s'authentifie par signature `HMAC-SHA256` (`X-Device-Id`, `X-Device-Timestamp`, `X-Device-Signature`), pas par JWT. Un appareil ne peut écrire que pour son propre `device_id`.

### Par fonctionnalité
- **4.1 Zones de pêche** : aucun
- **4.2 Sécurité** : envoyer les positions GPS/AIS et les signaux SOS matériels
- **4.3 Traçabilité** : envoyer les températures de cale ou de camion frigorifique
- **4.4 Prix** : aucun
- **4.5 Pêche INN** : fournir les positions qui alimentent la détection (dark vessel, GPS spoofing, loitering, intrusion en AMP)

---

## 6. VISITEUR

Consommateur ou public non authentifié.

### Par fonctionnalité
- **4.3 Traçabilité** : vérifier un lot via son code ou son QR, avec une vue publique restreinte :
  - Affichés : espèce, poids, date de capture, **zone maritime** (pas de GPS exact), port de débarquement, étapes de transport et de froid (dates et conformité thermique OK ou non), statut du lot
  - Masqués : coordonnées GPS précises, nom du pêcheur, nom et immatriculation de la pirogue, toute donnée personnelle
- **Autre** : consulter l'état de santé public `/api/health`
- **4.1, 4.2, 4.4, 4.5** : aucun accès. Toute route protégée retourne `401`.

---

## Récapitulatif

| Rôle | 4.1 | 4.2 | 4.3 | 4.4 | 4.5 |
|---|---|---|---|---|---|
| ADMIN | Seuils | Seuils | Seuils, audit | Horizon, débarcadères | Polygones AMP, seuils |
| AUTORITE_MARITIME | Sécurité mer (lecture) | Reçoit, acquitte, résout, clôture | Lecture seule | — | Enquête et statue |
| PECHEUR | Consulte | SOS : déclenche, annule (manuel) | Enregistre ses captures | Consulte | — |
| INSPECTEUR_HALIEUTIQUE | — | — | Valide, transport, froid, EN_VENTE, NON_CONFORME | Saisit les prix | — |
| OPERATEUR_IOT | — | Positions, SOS matériel | Températures | — | Positions |
| VISITEUR | — | — | Vérification publique restreinte | — | — |

`—` = aucun accès.

---

## Décisions (points à clarifier levés)

| # | Point | Décision |
|---|---|---|
| 1 | Qui passe un lot en `EN_VENTE` ? | L'inspecteur, après contrôle de conformité. `NON_CONFORME` est un état terminal : le lot n'est plus vendable, et toute correction passe par une nouvelle inspection tracée dans l'audit. |
| 2 | Capitaine et armateur | Un seul rôle `PECHEUR`, mais une table de rattachement `embarcation_membres` (embarcation, utilisateur, fonction `ARMATEUR` ou `CAPITAINE`). L'ABAC se fait sur cette appartenance, plus sur `owner_id`. |
| 3 | Périmètre de l'inspecteur | Table `inspecteur_debarcaderes`, gérée par l'ADMIN. Un inspecteur n'agit que sur les lots débarqués dans ses débarcadères. |
| 4 | Annulation d'un faux SOS | Le pêcheur peut annuler un SOS **manuel** (motif obligatoire, autorité notifiée). Un SOS **automatique ou matériel** ne peut être clôturé que par l'autorité (`RESOLU` ou `FAUSSE_ALERTE`). Chaque changement d'état est un événement immuable. |
| 5 | Création des comptes | Pêcheur : auto-inscription, activée après validation de l'ADMIN. `AUTORITE_MARITIME` et `INSPECTEUR_HALIEUTIQUE` : créés par l'ADMIN uniquement. `OPERATEUR_IOT` : enrôlé par l'ADMIN avec un `device_id` et un secret. |
| 6 | Page publique de traçabilité | Pas de GPS exact (zone maritime seulement), pas de nom de pêcheur ni de pirogue. Code de lot avec suffixe aléatoire non énumérable, rate limiting et `404` identique pour tout code inexistant. |

### Impact sur le modèle de données
- Nouvelle table `embarcation_membres` (point 2)
- Nouvelle table `inspecteur_debarcaderes` (point 3)
- Nouveaux statuts de SOS : `ANNULE_PAR_PECHEUR`, `FAUSSE_ALERTE` (point 4)
- Nouveau statut de compte pêcheur : `EN_ATTENTE` (point 5)
- Format du code de lot : `SNF-YYYYMMDD-` + suffixe aléatoire d'au moins 8 caractères (point 6)
