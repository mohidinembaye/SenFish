# Audit de Direction Artistique & UX — SenFish

> **Rédigé par** : `design-director-agent` (Directeur Artistique & Lead UX Senior)
> **Cible** : Frontend actuel (`frontend/src/`) — revue sans modification de code
> **Ambition** : Faire de SenFish une **grande application nationale sénégalaise de la mer** — lumineuse, chaleureuse, immédiatement compréhensible par un pêcheur, un mareyeur, un inspecteur, un commandant de marine ou un citoyen, sans jamais ressembler à une console d'ingénieur backend.

---

## 1. Verdict Exécutif

Le socle fonctionnel et la palette extraite de la pirogue sénégalaise (`#0A6EA8` céruléen, `#0D7A43` émeraude, `#D99B0C` safran, `#C42B2B` vermillon, `#F5F7FB` brume claire) sont **très justes**. En revanche, la présentation actuelle souffre de **trois défauts majeurs** :

1. **Les 4 vraies photos sénégalaises sont étouffées** : écrasées dans des bandeaux trop étroits (`h-24`, `h-32`, `h-36`), réduites à une vignette illisible dans la barre de navigation (`h-8 w-12`), ou noyées sous des voiles sombres opaques (`rgba(23,28,34,0.84)`, `rgba(8,76,117,0.88)`). Les bleus du ciel atlantique, les jaunes/verts/rouges peints de la pirogue et les éclats d'écume disparaissent.
2. **Le jargon développeur envahit toute l'interface** : un utilisateur final lit en permanence `HMAC-SHA256`, `append-only`, `PUT/PATCH/DELETE → 405`, `magic bytes`, `UUIDv4`, `whitelist`, `SRID 4326 · PostGIS GIST`, `config_thresholds`, `audit_logs`, `RBAC`, `Holt-Winters`, `SSE`, `Dark Vessel`, `Spoofing`, ainsi que des codes techniques bruts en majuscules (`AUTORITE_MARITIME`, `INSPECTEUR_HALIEUTIQUE`, `EN_CHAMBRE_FROIDE`, `CONFIRMEE_INFRACTION`, `BREACHED`, `COLD_CHAIN_PROBE`, `FAUSSE_ALERTE`, etc.) et même les codes hexadécimaux CSS dans le pied de page.
3. **La mer est trop absente émotionnellement** : l'interface empile des boîtes rectangulaires bordées de gris (`border-[#CFD6E3]`) avec trop d'informations simultanées. Les vagues atlantiques animées n'apparaissent qu'en micro-ornement de `h-16` / `h-24` sous une pirogue vectorielle.

---

## 2. Diagnostic & Mise en Valeur des 4 Vraies Photos Sénégalaises

### Inventaire technique et potentiel artistique réel

| Fichier | Dimensions réelles | Poids | Contenu & lumière | Point fort éditorial |
| :--- | :--- | :--- | :--- | :--- |
| `/images/gaal.webp` | **900 × 600 px** (ratio 3:2) | 83 Ko | Proue de pirogue `gaal` peinte (rouge vermillon, jaune safran, vert émeraude, bleu céruléen), drapeaux au vent, ciel doux d'horizon | **Image signature** de la marque SenFish. Les couleurs racontent tout le Sénégal maritime en un regard. |
| `/images/GALLPERS.jpg` | **1280 × 858 px** (ratio 3:2) | 148 Ko | Vue aérienne spectaculaire d'une pirogue débordant de poissons dans une écume turquoise/émeraude entourée de pêcheurs | **Plus haute résolution du lot.** Effet "wow" immédiat, sensation de mouvement, de collectivité et d'abondance. |
| `/images/GALFL.jpeg` | **679 × 451 px** (ratio 3:2) | 54 Ko | Scène héroïque en pleine mer : équipage tirant le filet par-dessus bord, gerbe d'écume blanche, ciel bleu atlantique limpide | **Énergie pure.** Montre le courage et le savoir-faire des pêcheurs artisanaux en action. |
| `/images/GAA.jpg` | **300 × 200 px** (ratio 3:2) | 23 Ko | Débarquement authentique sur le quai : tapis de poissons frais argentés, porteur avec caisse, pirogues au fond | **⚠️ Alerte résolution** : 300 px de large seulement ! Superbe sujet, mais **flou/pixellisé** dès qu'elle est étirée en bannière pleine largeur. |

### Erreurs actuelles constatées dans `frontend/src/`

| Fichier & ligne | Code actuel | Problème visuel |
| :--- | :--- | :--- |
| `App.tsx:359-363` | `<img src="/images/gaal.webp" className="hidden xl:block h-8 w-12 ..." />` | Une photo iconique de 900×600 réduite à un timbre-poste de **48×32 px** dans le header. Supprimer cette miniature inutile : le logo SVG suffit dans la barre de navigation. |
| `MaritimeMapView.tsx:474-491` | `h-24` + `linear-gradient(180deg, rgba(8,76,117,0.12) 0%, rgba(23,28,34,0.78) 100%)` | La **meilleure photo HD du projet** (`GALLPERS.jpg`, 1280×858) est écrasée dans un bandeau de **96 px de haut** assombri à 78 %. L'écume et la pirogue vue du ciel sont méconnaissables. |
| `SosIuuView.tsx:96-109` | `h-32 sm:h-36` + `linear-gradient(90deg, rgba(23,28,34,0.84) 0%, rgba(8,76,117,0.62) 55%, ...)` | `GALFL.jpeg` est recoupée à l'extrême (ratio écrasé ~8:1 au lieu de 3:2) et recouverte d'un mur noir-bleu opaque à **84 %**. On ne voit presque plus les pêcheurs ni le ciel. |
| `TraceabilityView.tsx:136-149` | `h-32 sm:h-36` + `linear-gradient(90deg, rgba(8,76,117,0.88) 0%, rgba(13,122,67,0.58) 60%, ...)` | **Double erreur** : `GAA.jpg` (300×200 px) est étirée sur **1400 px** (grossièrement floue) **ET** masquée sous un voile bleu/vert à **88 %**. |
| `FishingMarketView.tsx:66-79` | `h-44 sm:h-48` + `linear-gradient(90deg, rgba(8,76,117,0.88) 0%, rgba(10,110,168,0.58) 55%, ...)` | `GALFL.jpeg` est étouffée par un dégradé bleu-nuit à **88 %** sur la gauche, effaçant la lumière atlantique du cliché. |
| `PublicQrView.tsx:45-58` | `h-48 sm:h-56` + `linear-gradient(180deg, rgba(8,76,117,0.35) 0%, rgba(23,28,34,0.80) 100%)` | `gaal.webp` est assombrie à **80 %** en bas, exactement là où brillent les peintures safran, émeraude et vermillon de la coque. |
| `AuthAdminView.tsx:157-170` | `linear-gradient(180deg, rgba(8,76,117,0.45) 0%, rgba(23,28,34,0.78) 100%)` | Le texte repose directement sur le plus beau visuel de la page sous un voile gris-noir qui éteint toute la vivacité de `gaal.webp`. |

### Règle d'or de direction artistique pour les photos

> **Ne JAMAIS poser un bloc de texte dense sur toute la largeur d'une photo avec un voile noir opaque.**
> Privilégier la **mise en page éditoriale claire (split / carte)** : la photo respire à **100 % de sa luminosité** (voile nul ou ≤ 12 % en bordure basse uniquement pour une discrète légende), et le texte est posé sur une **surface blanche/brume `#FFFFFF` / `#F5F7FB`** à côté ou dessous.

### Plan de cadrage idéal photo par photo

| Photo | Rôle recommandé | Cadrage / Dimensions | Traitement lumineux |
| :--- | :--- | :--- | :--- |
| **`gaal.webp`** (900×600) | **Visuel Héro principal** : Accueil / Connexion (`AuthAdminView`) & Passeport Produit (`PublicQrView`) | **Plein cadre split** (`aspect-[3/2]` ou `min-h-[380px] lg:min-h-[460px]`), `object-cover object-center`. Dans `PublicQrView`, photo **pure en haut** (`h-64 sm:h-72`), titre posé dans la carte blanche juste en dessous sur la courbe de vague ! | **Aucun voile noir.** Juste un très léger vignettage naturel (`0% → 15%` max en pied de photo). Couleurs 100 % éclatantes. |
| **`GALLPERS.jpg`** (1280×858) | **Signature de la Carte Maritime** (`MaritimeMapView`) et/ou bandeau éditorial large **Marchés & Zones** (`FishingMarketView`) | **Carte éditoriale généreuse** : dans `MaritimeMapView`, soit un bandeau d'ouverture split lumineux (`lg:grid-cols-12` : texte blanc/épuré à gauche + photo `aspect-[3/2]` à droite sans voile), soit une carte latérale d'au moins **`h-52` / `aspect-[3/2]`** au lieu de `h-24`. | **Zéro voile sombre.** Légende sur un fin cartouche blanc givré (`bg-white/90 backdrop-blur-sm text-[#084C75]`) posé discrètement dans un coin. |
| **`GALFL.jpeg`** (679×451) | **En-tête éditorial** de `SosIuuView` (courage en mer) & `FishingMarketView` (sorties de pêche) | **Layout split lumineux** : colonne texte claire sur `#FFFFFF` à gauche (7 cols) + photo `GALFL.jpeg` pure `object-cover object-[center_30%]` à droite (5 cols, `min-h-[220px] sm:min-h-[260px]`). | **Aucun voile sur les visages ni l'écume.** La gerbe d'eau et le bleu atlantique claquent en plein soleil. |
| **`GAA.jpg`** (300×200) | **Vignette authentique uniquement** (`TraceabilityView` & `PublicQrView`) — **jamais en bannière large !** | Conteneur strictement plafonné à **`max-w-[280px]`** (`w-40 h-28` à `w-64 h-44`, ratio `3:2`, `rounded-xl overflow-hidden shadow-sm`). Pour l'en-tête large de `TraceabilityView`, utiliser **`GALLPERS.jpg`** (HD 1280×858) en split lumineux ! | **Zéro filtre, zéro voile**, accompagnée d'un texte chaleureux sur le débarquement artisanal. *(Recommandation : remplacer plus tard `GAA.jpg` par une version HD ≥ 1200 px).* |

---

## 3. Purge Complète du Jargon Technique & Reformulations Humaines

### 3.1 `App.tsx` — Navigation, statut et pied de page

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L355 | `Cockpit Maritime · Sénégal` | `La mer du Sénégal, en direct` |
| L359-363 | Miniature `gaal.webp` (`h-8 w-12`) | **Supprimer** (laisser respirer le logo) |
| L335-342 | `SOS & INN` / `QR Public` / `Zones & Prix` / `Flotte & Admin` | `Secours & Protection` / `Vérifier un lot` / `Zones & Marchés` / `Mon espace` *(courts, clairs, sans sigle)* |
| L399 | `title={sseConnected ? 'Flux SSE connecté' : ...}` | `title={sseConnected ? 'Actualisation en direct active' : 'Aperçu avec exemples réalistes'}` |
| L401 | `API Live` / `Mode démo` | `En direct` / `Mode aperçu` |
| L407 | `{user.role}` (affiche `ADMIN`, `AUTORITE_MARITIME`, `INSPECTEUR_HALIEUTIQUE`, etc.) | Libellé humain (`Administrateur`, `Autorité maritime`, `Inspecteur`, `Pêcheur`, `Visiteur`) |
| L505-510 | `Palette officielle #0A6EA8 · #0D7A43 · #6E4B00 · #C42B2B` | **Supprimer totalement.** Remplacer par : `© SenFish — Pour une pêche sénégalaise sûre, durable et transparente.` |

### 3.2 `MaritimeMapView.tsx` — Carte du littoral

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L72 | `© OpenStreetMap contributors · SenFish PostGIS` | `© OpenStreetMap · SenFish Sénégal` |
| L126 | `${zone.name} (AMP)` | `${zone.name} — Zone protégée` |
| L237 | `Flux temps réel SSE` | `Alertes en direct` |
| L242 | `{iuuFlagCount} suspect INN` | `{iuuFlagCount} navire à vérifier` |
| L255 | `Centre SOS & INN` | `Ouvrir les alertes` |
| L281 | `5 AMP` | `5 zones protégées` |
| L283 | `+ Bande côtière artisanale 6 NM` | `Plus la bande côtière réservée aux pirogues` |
| L327 | `5 AMP` (case à cocher) | `Zones protégées` |
| L336 | `Bande 6 NM` | `Bande artisanale` |
| L374 / L377 | `SOS actif` / `Suspect INN` | `Détresse en mer` / `À contrôler` |
| L380 | `SRID 4326 · PostGIS GIST` | **Supprimer totalement** (ou remplacer par `Côtes du Sénégal`) |
| L411 / L532 | `{vessel.status_flag \|\| 'OK'}` (`OK`, `WARNING`, `IUU`, `SOS`) | `En route` / `Vigilance` / `À contrôler` / `Détresse` |
| L457 | `Aire Marine Protégée` / `Zone Réglementaire` | Parfait — garder tel quel ! |
| L465 | `{selectedZone.prohibited_vessel_types.join(', ')}` (`CHALUTIER`, `PIROGUE`) | `Interdit aux : Chalutiers` / `Pirogues` (casse naturelle) |
| L520 | `{v.registration_number} · {v.vessel_type}` | `{v.registration_number} · Pirogue` ou `Chalutier` |

### 3.3 `SosIuuView.tsx` — Secours & Protection des eaux

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L31-37 | `Intrusion AMP`, `Chalutier en bande 6 NM`, `Dark Vessel (balise coupée)`, `Usurpation GPS (Spoofing)`, `Transbordement / Stationnement` | `Entrée en zone protégée`, `Chalutier trop près des côtes`, `Balise éteinte en mer`, `Position incohérente`, `Transfert suspect en mer` |
| L40-52 | Enums bruts affichés : `OUVERTE`, `ACQUITTEE`, `SECOURS_EN_COURS`, `RESOLUE`, `FAUSSE_ALERTE`, `DETECTEE`, `EN_ENQUETE`, `CONFIRMEE_INFRACTION` | `Nouvelle alerte`, `Prise en charge`, `Secours en route`, `Équipage secouru`, `Fausse alerte`, `Signalement`, `Contrôle en cours`, `Infraction confirmée` |
| L69 | `classer l'alerte ${alert.id} en FAUSSE_ALERTE.` | `Merci d'indiquer la raison avant de classer ce signalement comme fausse alerte.` |
| L115 | `Centre de Sécurité SOS & Pêche INN` | `Secours en Mer & Protection des Eaux` |
| L118 | `(...machines à états serveur strictes).` | `Suivez les appels à l'aide et veillez au respect des zones de pêche sénégalaises.` |
| L123 | `Lecture seule ({role}) — Les transitions exigent AUTORITE_MARITIME ou ADMIN.` | `Mode consultation — Seules les autorités maritimes peuvent mettre à jour une intervention.` |
| L155 | `OUVERTE → ACQUITTEE → SECOURS_EN_COURS → RESOLUE \| FAUSSE_ALERTE` | **Supprimer.** Un utilisateur n'a pas à lire une machine à états en majuscules. Remplacer par `Suivi coordonné des interventions`. |
| L279 | `Enquêtes Pêche INN` | `Signalements de pêche interdite` |
| L343 | `{k}: {String(v)}` (clés techniques brutes de `evidence`) | Formater avec des libellés français (`Durée`, `Vitesse`, `Zone`, `Distance`, `Signal`) |

### 3.4 `TraceabilityView.tsx` — Traçabilité & Fraîcheur

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L64-71 | `EN_CHAMBRE_FROIDE`, `EN_TRANSPORT`, `EN_VENTE`, `NON_CONFORME`, `DEBARQUE` | Toujours utiliser les libellés humains (`Capture`, `Débarqué`, `Transport`, `Chambre froide`, `En vente`, `Non conforme`) — ne jamais afficher la clé brute. |
| L119 | `Rejeté : seuls JPEG, PNG, WebP ou PDF sont autorisés (whitelist serveur + magic bytes).` | `Format non accepté : choisissez une photo (JPG, PNG, WebP) ou un document PDF.` |
| L126 | `prêt pour MinIO (UUIDv4).` | `Document prêt à être enregistré en toute sécurité.` |
| L158 | `Registres immuables append-only (rejet HTTP 405 sur PUT/PATCH/DELETE) & contrôle thermique temps réel.` | `Chaque étape est enregistrée définitivement pour garantir la fraîcheur et l'origine de votre poisson.` |
| L204 | `Chaîne du froid : {selectedLot.cold_chain_status}` (`CONFORME` / `BREACHED`) | `Fraîcheur respectée` / `Alerte température` |
| L207 | `{selectedLot.preservation_mode}` (`FRAIS` / `SURGELE`) | `Poisson frais (max +4 °C)` / `Surgelé (max -18 °C)` |
| L360 | `Append-only` | `Historique certifié` |
| L388 | `Déclarer une nouvelle capture & justificatifs (MinIO)` | `Déclarer une nouvelle prise` |
| L392 | `Rôle requis : PECHEUR ou ADMIN` | `Réservé aux pêcheurs et administrateurs` |
| L447 | `Créer le lot SNF` | `Enregistrer le lot` |
| L460 | `Photo / certificat sanitaire (JPEG/PNG/WebP/PDF ≤ 5 Mo)` | `Ajouter une photo ou un certificat (max 5 Mo)` |

### 3.5 `PublicQrView.tsx` — Passeport public consommateur

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L37 | `Vérification publique · Zéro donnée personnelle` | `Origine vérifiée · Accès libre` |
| L66 | `{lot.preservation_mode}` | `Frais` / `Surgelé` |
| L86 | `Origine vérifiée hors AMP` | `Pêché en zone autorisée` |
| L109 | `Chaîne du froid : {lot.cold_chain_status}` | `Chaîne du froid : Respectée` / `Alerte détectée` |
| L150 | `Parcours certifié (immuable)` | `De la mer jusqu'à vous` |
| L156 | `{evt.to_status}` (enum brut en majuscules !) | Utiliser la table de traduction (`Capture`, `Débarqué`, `Transport`, `Chambre froide`, `En vente`). |

### 3.6 `FishingMarketView.tsx` — Zones favorables & Prix

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L84 | `Zones Favorables (HSI) & Prix des 7 Débarcadères` | `Meilleures Zones de Pêche & Prix du Jour` |
| L122 | `Indice d'Habitat de Pêche (HSI 0–100)` | `Où trouver du poisson aujourd'hui` (avec badge `Score {score}/100`) |
| L125 | `SST opt. ... · Chl-a ... mg/m³` | `Eau idéale {sst}°C · Mer riche en nutriments` |
| L194-200 | `Mer : {zone.sea_safety_status}` (`FAVORABLE`, `VIGILANCE`) + `{zone.data_source}` | `Mer : Favorable` / `Prudence` / `Déconseillée` + source discrète (`Météo marine`) |
| L247 | `Prévision de prix Holt-Winters (bande de confiance)` | `Évolution attendue des prix` (sous-titre doux : `Fourchette estimée`) |

### 3.7 `AuthAdminView.tsx` — Accueil, Flotte & Administration

| Ligne | Texte actuel (à bannir) | Reformulation française élégante & humaine |
| :--- | :--- | :--- |
| L111 | `(rôle forcé côté serveur : PECHEUR)` | `Bienvenue ! Votre compte pêcheur est prêt.` |
| L179-181 | `HMAC-SHA256 IoT` / `PostGIS 5 AMP` / `Registres 405` | `Secours en mer` / `5 zones protégées` / `Origine garantie` |
| L294 | `Tester la vue par rôle RBAC (Session : {user.role})` | `Changer de profil pour découvrir SenFish` |
| L302-308 | Boutons `ADMIN`, `AUTORITE_MARITIME`, `INSPECTEUR_HALIEUTIQUE`, `PECHEUR`, `VISITEUR` | `Administrateur`, `Autorité maritime`, `Inspecteur`, `Pêcheur`, `Visiteur` |
| L335 / L349 | `PIROGUE / CHALUTIER` | `Pirogues & Chalutiers` (badges `Pirogue`, `Chalutier`) |
| L416 | `Balises IoT HMAC-SHA256` / `Anti-rejeu ±300s` | `Balises embarquées` / `Connexion sécurisée` |
| L423 / L438 | `Secret HMAC affiché UNE SEULE FOIS` / `Masquer définitivement` | `Code d'activation unique (à noter maintenant)` / `C'est noté, masquer le code` |
| L449 / L457 | `{d.device_type}` (`GPS_AIS`, `COLD_CHAIN_PROBE`, `SOS_BEACON`) / `ACTIVE` / `REVOKED` | `Suivi position`, `Sonde fraîcheur`, `Bouton détresse` / `Active` / `Désactivée` |
| L526 | `Provisionner & générer secret HMAC` | `Activer une nouvelle balise` |
| L537 | `Seuils métier configurables (config_thresholds)` | `Réglages de sécurité et de fraîcheur` |
| L549 | `{th.key}` (clé technique brute en snake_case) | Afficher un titre français lisible + `{th.description}` |
| L592 | `Journal d'audit immuable (audit_logs)` | `Historique des actions` |
| L596 | `PUT/PATCH/DELETE → 405` | `Protégé contre toute modification` |
| L610-625 | Colonnes `HTTP`, `{log.http_path}`, `{log.http_method} {log.status_code}`, `{log.action}`, `{log.actor_role}` | Colonnes simples : `Action` (libellé français), `Profil` (français), `Résultat` (`Validé` / `Refusé`), `Heure`. |

---

## 4. Direction Artistique : « Mer, Sénégal & Pêche dans Toute sa Splendeur »

### Principes directeurs (Clarté Apple/Airbnb × Âme Atlantique Sénégalaise)

1. **Air, lumière et respirations**
   - Surfaces **blanches pures (`#FFFFFF`)** posées sur un fond **brume marine très claire (`#F5F7FB`)**.
   - Remplacer les bordures grises dures (`border-[#CFD6E3]`) par des **séparations douces (`border-[#E4E9F2]`)** et des **ombres océanes subtiles (`shadow-[0_4px_24px_rgba(8,76,117,0.06)]`)**.
   - Coins généreusement arrondis (`rounded-2xl` pour les cartes héro et éditoriales, `rounded-xl` pour les cartes de données, `rounded-full` pour les pastilles et filtres).
2. **Hiérarchie typographique éditoriale**
   - Titres `Space Grotesk` plus amples, moins compressés (`tracking-[-0.02em]`), beaucoup plus d'air autour des titres de page.
   - Chiffres tabulaires propres (`tabular-nums`) dans les indicateurs clés, mais **plus de `font-mono` sur les labels humains**. Réserver la monospace uniquement aux vrais codes courts (`SNF-20261226-A4F9`, `SN-DK-402`).
3. **Palette officielle `gaal.webp` dosée avec élégance**
   - **75 %** : Blanc `#FFFFFF` + Brume `#F5F7FB` (clarté solaire).
   - **15 %** : Bleu céruléen `#0A6EA8` & Océan profond `#084C75` (confiance, mer, navigation).
   - **10 %** : Touches franches issues de la pirogue — Émeraude `#0D7A43` (zones protégées, fraîcheur, validation), Safran `#D99B0C` (mises en avant, chaleur sénégalaise), Vermillon `#C42B2B` (uniquement alertes détresse & dépassements).

### Placement idéal des vagues atlantiques animées multi-couches

Les vagues doivent devenir une **signature poétique et mémorable** de SenFish, sans jamais gêner la lecture :

1. **En bas de chaque héro photographique (transition organique mer → page)** : une vague SVG multi-couches douce (3 strates décalées en `#0A6EA8/20`, `#0D7A43/12`, puis `#F5F7FB` plein) qui **relie naturellement** les photos lumineuses au fond brume de la page, animées avec une dérive horizontale lente (18s, 26s, 34s) respectant `prefers-reduced-motion`.
2. **Grand séparateur de pied de page (toutes les pages)** : un horizon marin continu (`AtlanticWaves`, hauteur `64px–88px`) sur toute la largeur au-dessus du pied de page sobre, donnant l'impression que toute l'application flotte doucement sur l'Atlantique.
3. **Sur le Passeport Produit (`PublicQrView`)** : vague d'écume claire juste sous la photo plein cadre `gaal.webp` avant le titre du poisson — un rendu carte postale nationale digne d'un produit grand public primé.
4. **Conservation du ruban `GaalRibbon`** : le garder ultra-fin (`3px`) sous le header sticky comme clin d'œil discret aux bandes peintes des pirogues de Kayar et Saint-Louis.

### Ce qu'il faut alléger / supprimer

- **Supprimer** la miniature `gaal.webp` `h-8 w-12` dans la barre de navigation.
- **Supprimer** les codes techniques hexadécimaux du footer.
- **Supprimer** le texte de machine à états (`OUVERTE → ACQUITTEE → ...`) dans `SosIuuView`.
- **Supprimer** `SRID 4326 · PostGIS GIST` de la carte Leaflet.
- **Supprimer** la colonne `HTTP` brute et les chemins `/api/...` du tableau d'historique visible pour un humain (garder ces infos côté serveur/logs techniques uniquement).
- **Supprimer** les doubles bordures agressives : un seul conteneur blanc lumineux par bloc suffit.

---

## 5. Checklist de Validation Finale pour `motion-ui-craft-agent`

- [ ] **Zéro jargon visible** dans le DOM rendu : aucune occurrence de `RM-`, `HTTP 405`, `PUT/PATCH/DELETE`, `append-only`, `magic bytes`, `UUIDv4`, `HMAC`, `whitelist`, `PostGIS`, `SRID`, `GIST`, `RBAC`, `Holt-Winters`, `config_thresholds`, `audit_logs`, `Dark Vessel`, `Spoofing`.
- [ ] **Zéro enum brut en majuscules** affiché à l'utilisateur (`AUTORITE_MARITIME`, `INSPECTEUR_HALIEUTIQUE`, `EN_CHAMBRE_FROIDE`, `CONFIRMEE_INFRACTION`, `FAUSSE_ALERTE`, `SECOURS_EN_COURS`, `BREACHED`, `COLD_CHAIN_PROBE`, `GPS_AIS`, `SOS_BEACON`, `OK`, `WARNING`, `IUU`).
- [ ] **Les 4 photos sénégalaises éclatent en pleine lumière** : aucun voile noir ≥ 0.25 sur la zone principale d'une image ; `gaal.webp`, `GALLPERS.jpg`, `GALFL.jpeg` ont un cadrage généreux fidèle au ratio 3:2 ; `GAA.jpg` (300×200) n'est jamais étirée au-delà de `max-w-[280px]`.
- [ ] **Vagues atlantiques animées multi-couches** présentes et fluides (`prefers-reduced-motion` respecté).
- [ ] **Contraste WCAG ≥ 4.5:1** vérifié sur tous les textes, badges et boutons.
- [ ] **Navigation épurée** sur une seule ligne desktop et fluide sur mobile, avec `npm --prefix frontend run build` vert.
