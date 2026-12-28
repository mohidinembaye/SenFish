# Avis d'Expert Halieute Senior — Audit Terrain & Métier de SenFish

> **Métadonnées**
> - **Auteur** : `fisheries-expert-agent` (Expert Halieute Senior — Pêche artisanale & industrielle sénégalaise : Grande-Côte, Dakar, Petite-Côte, Sine-Saloum, Casamance)
> - **Périmètre analysé** : `context-pack/01-cahier-des-charges.md`, `context-pack/02-backlog-po.md`, `backend/src/ml/hsiModel.ts`, `backend/src/ml/priceForecaster.ts`, `backend/src/ml/anomalyDetector.ts`, `backend/src/adapters/oceanAdapter.ts`, `backend/src/domain/geo.ts`, `backend/src/services/sosService.ts`, `backend/src/services/iuuService.ts`, `backend/src/services/lotService.ts`, `backend/src/services/marketService.ts`, `backend/src/services/safetyService.ts`, `backend/src/services/fishingZoneService.ts`, `backend/src/db/migrations/001_init.sql`, `frontend/src/data/demoData.ts`, `frontend/src/utils/labels.ts`.
> - **Nature du document** : Donnée métier critique — aucun code applicatif modifié, aucun commit Git.

---

## 1. Verdict global & Points forts réels de SenFish

**Verdict franc :** SenFish a une **base technique et de sécurité logicielle remarquable** (immuabilité `append-only`, signature HMAC-SHA256 avec anti-rejeu, isolation ABAC, séparation claire des couches, buffering hors-ligne 72 h sur la télémétrie IoT, fallback océanographique déterministe). Beaucoup de projets « agri-tech / blue-tech » africains s'effondrent sur la fiabilité technique ; ce n'est pas le cas ici.

**En revanche, sur le plan purement halieutique et terrain sénégalais, la V1 actuelle souffre encore d'un biais "architecte logiciel / normes européennes".** Elle modélise très bien un chalutier connecté ou une filière frigorifique industrielle, mais elle passe encore à côté de réalités quotidiennes critiques de la **pirogue sénégalaise**, de la **barre de Saint-Louis**, des **mareyeuses (*bana-bana*)**, des **femmes transformatrices (*kethiakh / guedj / yét*)**, du **vent/Harmattan**, et de la **surexploitation dramatique du Thiof**.

**Score de maturité métier Sénégal (actuel) : 6,2 / 10** — très prometteur, immédiatement exploitable en pilote institutionnel / démonstrateur DPSP, mais **non prêt pour une adoption terrain massive sans les correctifs P0 ci-dessous**.

### Ce qui est déjà très pertinent dans le code réel
1. **Tolérance aux zones blanches réseau (`recorded_at` bufferisé ≤ 72 h)** dans `lotService.ts` et l'ingestion télémétrique : indispensable au large de la Petite-Côte et de la Casamance où le réseau GSM/4G disparaît à quelques milles.
2. **Ancrage géographique réel** dans `001_init.sql` : les 7 grands débarcadères (*Soumbédioune, Hann, Kayar, Mbour, Joal-Fadiouth, Saint-Louis, Kafountine*) et les 5 AMP (*Saint-Louis, Kayar, Joal-Fadiouth, Bamboung, Abéné*) sont présents dès la migration initiale, ainsi que les noms locaux wolof (*Yaboy, Thiof, Yeur, Sipa-sipa*).
3. **Exclusion explicite des AMP des recommandations HSI** dans `buildRankedHsiForecasts()` (`hsiModel.ts`) : excellente éthique métier — le moteur ne recommande pas de pêcher dans une AMP même si le score biologique y est élevé.
4. **Résilience océanographique (`oceanAdapter.ts`)** : cache TTL 30 min, timeout 3 s et climatologie d'upwelling sénégalais (`month >= 11 || month <= 5` → SST plus froide, chlorophylle-a plus haute, courant vers le sud 195°).
5. **Distinction pirogue vs chalutier dans la bande des 6 NM** (`anomalyDetector.ts`) et **immuabilité des preuves** (`telemetry_positions`, `traceability_events`, `cold_chain_readings`, `audit_logs`) : très aligné avec les besoins juridiques de la DPSP.
6. **QR Code public strictement sans PII** (`getPublicTraceability` dans `lotService.ts`) : protège la vie privée des pêcheurs contre l'exposition commerciale ou fiscale abusive.

---

## 2. Audit critique des 5 piliers métier (forces & angles morts dans le code)

### 2.1 Prévision des zones de pêche (HSI & océanographie)

**Ce qui fonctionne bien :**
- Moyenne géométrique pondérée (`SST 45 %`, `Chlorophylle-a 35 %`, `Courant 20 %`) dans `computeHsiScore()` (`hsiModel.ts`) : pertinent pour éviter qu'une bonne chlorophylle ne masque une eau thermiquement défavorable.
- Distinction saisonnière upwelling (nov–mai) vs saison chaude (juin–oct) dans `computeDeterministicFallback()` (`oceanAdapter.ts`).

**Angles morts et bugs terrain critiques détectés dans le code :**
1. **BUG CRITIQUE D'UNITÉ SUR LES COURANTS (`oceanAdapter.ts`, lignes 217–222)** :
   Le commentaire du code le reconnaît lui-même : *« Open-Meteo marine peut fournir `ocean_current_velocity` en km/h selon le modèle »*, pourtant le code ne convertit pas en m/s (`÷ 3.6`). Un courant normal de `1,8 km/h` (`0,5 m/s`) est interprété comme `1,8 m/s` (`3,5 nœuds` !). Cela pénalise violemment le score HSI du *Thiof* (`max_current_ms: 0.6`), du *Poulpe* (`0.5`) et de la *Crevette* (`0.45`) dès que l'API live est active.
2. **MISMATCH DE CLÉS `sea_safety_status` (`hsiModel.ts` vs `frontend/src/utils/labels.ts`)** :
   Le backend renvoie `'SAFE' | 'CAUTION' | 'DANGER'`, tandis que le frontend définit `SEA_SAFETY_LABELS` avec `'FAVORABLE' | 'VIGILANCE' | 'DANGEREUX'`. Résultat : risque d'affichage brut ou cassé sur la sécurité en mer côté interface.
3. **Le *Thiof* (*Epinephelus aeneus*) est traité comme une cible commerciale ordinaire** (`001_init.sql` & `hsiModel.ts`) :
   Au Sénégal, le stock de *Thiof* est **gravement surexploité** (espèce classée *En danger* / effondrement documenté par le CRODT). Fournir une « recommandation de zone de pêche favorable » au *Thiof* sans alerte de conservation, sans statut de surexploitation, sans taille minimale ni période de repos biologique est **irresponsable sur le plan halieutique**.
4. **Absence d'océanographie sénégalaise fine** :
   - **Canyon / Fosse de Kayar** : réduit à un simple point `(14.95, -17.32)` sans gradient bathymétrique ni front thermique (`ΔSST`), alors que la Fosse de Kayar est un upwelling topographique abrupt qui concentre poissons pélagiques et démersaux à quelques kilomètres du rivage.
   - **Pas de thermocline ni de front thermique** (uniquement SST ponctuelle) et **pas de période/direction de houle** exploitée dans le scoring.
   - **Repos biologiques absents** du référentiel `species_reference` (cruciaux notamment pour le *Poulpe*, la *Crevette* et les petits pélagiques).
5. **Cellules AMP dans `SENEGAL_FISHING_ZONES` (`hsiModel.ts`)** :
   Inclure `SAINT_LOUIS_AMP_CELL`, `KAYAR_AMP_CELL` et `JOAL_AMP_CELL` dans la grille prédictive est contre-productif : afficher « Score HSI 88/100 — Zone interdite » dans une AMP attise le braconnage nocturne. Il faut ne renvoyer que les zones **ouvertes à la pêche** (et garder les AMP uniquement sur la couche réglementaire).
6. **Espèces clés manquantes** :
   Il manque la **sardinelle plate** (*Sardinella maderensis*, *yaboy tasse*), l'**ethmalose** (*Ethmalosa fimbriata*, *bongo* — base vitale du *kethiakh*), le **chinchard** (*Trachurus / Caranx*), la **courbine**, la **seiche** et les **gastéropodes (*Cymbium / yét*)**.

---

### 2.2 Sécurité des pêcheurs en mer

**Ce qui fonctionne bien :**
- Le SOS (`sosService.ts`) fonctionne même sans GPS embarqué dans le payload en injectant automatiquement la **dernière position connue** + les **10 derniers points de trajectoire** + la capacité d'équipage. S'il n'y a aucune position, l'alerte passe en `MAX_CRITICAL` et n'est jamais bloquée.
- Détection multi-signaux (`DERIVE`, `ARRET_BRUTAL`, `HORS_AUTONOMIE`, `SILENCE_BALISE`, `HOULE_DANGEREUSE`).

**Angles morts et risques mortels non couverts :**
1. **Alerte météo aveugle au vent, aux rafales et à la visibilité** (`anomalyDetector.ts`, `oceanAdapter.ts`) :
   La sécurité mer repose **uniquement** sur `wave_height_m >= 2,5 m`. Or au Sénégal :
   - En saison froide, la **brume sèche / Harmattan** réduit la visibilité à quelques centaines de mètres (risque de collision avec cargos/chalutiers et perte de repères).
   - En hivernage, les **grains et lignes de grains** génèrent des rafales soudaines violentes (25–35+ nœuds) qui chavirent les pirogues avant même que la houle moyenne ne dépasse `2,5 m`.
   - De plus, `computeDeterministicFallback()` génère une houle toujours entre `1,2` et `1,6 m` (`SAFE`), ce qui peut donner un **faux sentiment de sécurité** si l'API live tombe pendant une alerte météo !
2. **Zone morte `< 1 NM` autour des débarcadères = blind spot total sur la barre de Saint-Louis !**
   Dans `anomalyDetector.ts` (`if (distCoastNm > 1.0 && ...)`) et `safetyService.ts` (`if (distCoastNm <= 1.0) continue`), **aucune alerte de houle dangereuse ni de silence balise n'est émise à moins de 1 mille nautique de la côte**. Or la **barre de Saint-Louis** (embouchure du fleuve Sénégal / Langue de Barbarie) se situe justement à **< 1 NM** et c'est l'un des passages les plus meurtriers d'Afrique de l'Ouest ! Les embouchures du **Sine-Saloum** et de la **Casamance** posent un risque similaire.
3. **Seuil de houle trop haut pour une pirogue artisanale** (`001_init.sql`) :
   `wave_danger_m = 2.5 m` est acceptable pour un chalutier acier, pas pour une pirogue en bois de 8 à 12 m fortement chargée en *yaboy*. Il faut des **seuils différenciés par type d'embarcation** (`PIROGUE` : vigilance dès `1,5 m`, danger dès `2,0 m`, et dès `1,5–1,8 m` en franchissement de barre selon période de houle).
4. **Notification SOS trop centralisée** (`sosService.ts`) :
   Le flux SSE ne prévient que `AUTORITE_MARITIME`, `ADMIN` et le compte propriétaire. Dans la vraie vie au Sénégal, les premiers sauveteurs sont **les pirogues voisines en mer**, le **délégué de quai / comité local de pêche (CLPA)**, et la **famille / l'armateur** (via SMS / appel / WhatsApp).
5. **Évaluation du silence balise non automatisée** (`safetyService.ts`) :
   `evaluateSilence()` est déclenché manuellement par appel `POST /api/safety/evaluate-silence`. Sans scheduler/cron backend actif en continu, un pêcheur qui coule ou dont la balise se tait ne génère **aucune alerte automatique**.
6. **Absence de checklist départ & de SOS hors-ligne / SMS** :
   Aucune vérification de départ (gilets de sauvetage embarqués, réserve carburant, radio VHF/téléphone étanche, trousse secours, nombre réel de membres d'équipage). Et si le téléphone n'a plus de data 4G en mer, le bouton SOS HTTP échoue — il manque un **basculement SMS / coordonnées compressées** (`SOS SNF LAT LON`).

---

### 2.3 Traçabilité & Chaîne du froid

**Ce qui fonctionne bien :**
- Génération serveur infalsifiable `SNF-YYYYMMDD-XXXX`, journal `traceability_events` et `cold_chain_readings` en `append-only`, seuils différenciés `FRAIS` (`4 °C`) / `SURGELE` (`-18 °C`), proxy média `nosniff`.

**Angles morts métier sénégalais :**
1. **Un seul circuit frigorifique "industriel" modélisé** (`lotService.ts`) :
   La machine à états `CAPTURE → DEBARQUE → EN_TRANSPORT → EN_CHAMBRE_FROIDE → EN_VENTE` ignore totalement l'écosystème qui fait vivre des dizaines de milliers de femmes au Sénégal : la **transformation artisanale par les GIE de femmes transformatrices** (*kethiakh* braisé-séché, *guedj* fermenté-séché, *yét*, *tambadiang* salé-séché). Un lot de *yaboy* envoyé au séchage à Mbour ou Joal est aujourd'hui « hors modèle » !
2. **Gestion de la glace pilée absente avant débarquement** :
   La majorité des pirogues artisanales sénégalaises n'ont pas de sonde thermique IoT ni de chambre froide embarquée : elles partent avec des **caisses/glacières isothermes et des sacs/blocs de glace pilée**. Il faut suivre l'**usage/ratio de glace** dès le départ et au débarquement (indicateur de fraîcheur réaliste sans matériel cher).
3. **Unité unique en `kg` (`weight_kg`)** :
   Au quai, on achète et on débarque en **caisses, paniers, bassines, sacs ou tas** (avec un poids moyen estimé par espèce et par zone). Imposer la saisie en `kg` exacts crée une friction énorme au moment du rush du débarquement.
4. **Aucun contrôle de taille minimale marchande / espèce réglementée** lors de `createLot()` ou `DEBARQUE` :
   Le Code de la pêche maritime fixe des tailles minimales strictes (ex. *Thiof*, *Sardinelle*, *Poulpe*, *Crevette*). Le système accepte aujourd'hui un lot déclaré sans aucun contrôle ni alerte de taille moyenne / juvéniles / repos biologique.
5. **Certificat de capture UE / FAO incomplet** :
   Joindre un PDF (`certificate_media_id`) ne suffit pas pour l'export européen. Il manque les métadonnées structurées exigées : **numéro de licence / permis**, **engin de pêche (code FAO)**, **zone statistique FAO 34**, **date/heure de débarquement**, **poids net vérifié** et **référence armateur**.
6. **Goulot d'étranglement opérationnel** :
   Réserver `POST /api/lots/:lotCode/transitions` exclusivement à `INSPECTEUR_HALIEUTIQUE` / `ADMIN` ne tient pas la charge à 17h quand 200 pirogues débarquent simultanément à Mbour, Joal ou Kayar. Il faut permettre une **pré-déclaration par le pêcheur ou la mareyeuse (*bana-bana*)**, puis une **validation par lot / échantillonnage** par l'inspecteur.
7. **Incohérence mineure `DEVICE_TYPE_LABELS`** (`frontend/src/utils/labels.ts`) :
   Le frontend utilise `GPS_AIS` et `SOS_BEACON`, alors que `001_init.sql` contraint `device_type IN ('GPS_AIS_BEACON', 'COLD_CHAIN_PROBE')`.

---

### 2.4 Prévision des prix & Commercialisation

**Ce qui fonctionne bien :**
- `forecastPricesHoltWinters()` (`priceForecaster.ts`) est propre, déterministe, borné (`confidence_lower <= predicted <= confidence_upper`, zéro `NaN`), avec mode dégradé transparent si `< 7` observations.

**Angles morts économiques majeurs :**
1. **Arbitrage de marché sur le prix BRUT = conseil potentiellement ruineux** (`marketService.ts`, ligne 155) :
   `comparePrices()` recommande simplement le débarcadère au **prix brut par kg le plus élevé**. Envoyer une pirogue ou une mareyeuse de Joal vers Soumbédioune pour gagner `+250 FCFA/kg` peut lui faire **perdre de l'argent** une fois déduits le **carburant, la glace pilée, le transport isotherme, les taxes de quai et la perte de fraîcheur**. SenFish doit calculer un **revenu net estimé (`prix brut − coût logistique/glace − taxe`)** !
2. **Saisonnalité limitée à `m = 7 jours` (`priceForecaster.ts`)** :
   Au Sénégal, les prix du poisson sont dictés par deux cycles beaucoup plus forts que le jour de la semaine :
   - **Cycle océanographique** : saison froide/upwelling (abondance de *yaboy*, baisse des prix) vs saison chaude/hivernage (rareté, hausse des prix).
   - **Calendrier religieux et social** : **Korité, Tabaski, Magal de Touba, Gamou de Tivaouane**, carême et fêtes de fin d'année, où la demande et les circuits de distribution basculent violemment.
3. **Absence du rôle `MAREYEUR` (*bana-bana*) / `GIE_TRANSFORMATRICE`** :
   Ce sont pourtant **les acteurs qui font le prix au quotidien** et financent souvent le carburant/glace des pirogues (système de préfinancement). Sans eux dans le produit, SenFish n'a que la moitié de la place de marché.
4. **Prix agrégé sans qualité ni stade commercial** (`market_prices`) :
   Une ligne de prix ne distingue pas **prix au quai / prix gros / prix détail**, ni **qualité/fraîcheur** (extra *thiof* de ligne vs filet, entier vs vidé). Mélanger ces relevés dans la même série fausse le MAPE et les prévisions.

---

### 2.5 Surveillance Pêche INN & Conservation

**Ce qui fonctionne bien :**
- Bonne couverture théorique des 5 typologies (`INTRUSION_AMP`, `CHALUTIER_ZONE_6NM`, `DARK_VESSEL`, `GPS_SPOOFING`, `LOITERING_TRANSBORDEMENT`), workflow d'enquête structuré (`DETECTEE → EN_ENQUETE → CONFIRMEE_INFRACTION / FAUSSE_ALERTE`) et blocage strict de visibilité pour `PECHEUR`.

**Angles morts réglementaires et risques de faux positifs :**
1. **Confusion entre transit et action de pêche pour les chalutiers** (`anomalyDetector.ts`) :
   Un `CHALUTIER` est signalé `CRITICAL` (score 92–95) dès qu'un **unique point** tombe dans `BANDE_6NM` ou une `AMP`, quelle que soit sa vitesse. En droit maritime, le **simple transit inoffensif** à 9–11 nœuds vers un port n'est pas comparable à une **vitesse de chalutage** (2,5–4,5 nœuds) avec trajectoire en lacets/aller-retour. Sans analyse de la **cinématique (vitesse + durée + cap)**, la DPSP va trier des faux positifs.
2. **Fausses alertes massives de `LOITERING_TRANSBORDEMENT` hors des 7 ports listés** :
   `distanceToClosestLandingSiteNm()` n'exclut que les `<= 1 NM` autour des **7 sites de `landing_sites`**. Tous les autres villages de pêcheurs et mouillages actifs du Sénégal (**Yoff, Ngor, Ouakam, Rufisque, Bargny, Popenguine, Saly, Nianing, Palmarin, Djiffer, Cap Skirring, Elinkine, Lompoul**) vont générer des alertes de transbordement suspect dès que deux pirogues mouillent côte à côte !
3. **Confusion zone blanche GSM/4G vs *Dark Vessel* volontaire** (`safetyService.ts`) :
   Couper le signal en zone blanche télécom (très fréquente au large) déclenche aujourd'hui `DARK_VESSEL` (score 88) au bout de 45 min. Il faut distinguer **absence de couverture connue** (buffering attendu au retour) et **extinction suspecte en bordure d'AMP/zone de pêche par un chalutier VMS/AIS**.
4. **Absence de gestion des licences, engins prohibés et pavillons étrangers** :
   Aucune table/vérification de **licence de pêche** (numéro, validité, type d'engin autorisé, zones autorisées, pavillon), et aucun signalement d'**engins prohibés** (*filet monofilament*, mailles sous-dimensionnées, pêche électrique/explosif).
5. **Polygone `BANDE_6NM` simplifié** (`001_init.sql`) :
   Un polygone unique de ~22 sommets est trop grossier (notamment autour de la presqu'île du Cap-Vert, du delta du Saloum et de la Casamance) et ne gère pas la règle des **12 NM** applicable à certains segments industriels.
6. **Dossier de preuve DPSP à renforcer** :
   Une alerte INN stocke un instantané minimal. Pour être **recevable en contentieux administratif/judiciaire**, il faut un export scellé (hash `SHA-256`) regroupant la **trajectoire complète avant/pendant/après**, la **statut de licence du navire**, la **distance précise au polygone (mètres/NM)**, la **météo/courants** et l'identité de la balise signée HMAC.

---

## 3. Top 10 des améliorations prioritaires

| # | Priorité | Effort | Amélioration concrète | Impact terrain au Sénégal | Fichiers concernés |
| :--- | :---: | :---: | :--- | :--- | :--- |
| 1 | **P0** | Faible | **Corriger la conversion d'unité du courant (`km/h → m/s`) et aligner les clés `SEA_SAFETY_LABELS` & `DEVICE_TYPE_LABELS`.** | Empêche le sabotage silencieux du score HSI en mode live et corrige des bugs d'affichage critiques en mer. | `backend/src/adapters/oceanAdapter.ts`, `frontend/src/utils/labels.ts` |
| 2 | **P0** | Moyen | **Intégrer vent, rafales, visibilité (Harmattan) et seuils différenciés pirogue/barre de Saint-Louis (supprimer la zone morte `< 1 NM` sur les embouchures dangereuses).** | Sauve des vies directement à Saint-Louis, Djiffer, Casamance et pendant les grains d'hivernage. | `backend/src/adapters/oceanAdapter.ts`, `backend/src/ml/anomalyDetector.ts`, `backend/src/services/safetyService.ts`, `backend/src/db/migrations/001_init.sql` |
| 3 | **P0** | Moyen | **Planifier un scheduler backend automatique pour `evaluateSilence()` et ajouter la notification SOS famille / délégué de quai (CLPA) + fallback SMS hors-ligne.** | Transforme le SOS d'un outil purement administratif en vrai dispositif de secours communautaire qui marche sans 4G. | `backend/src/services/safetyService.ts`, `backend/src/services/sosService.ts`, `backend/src/server.ts`, `frontend/src/components/SosIuuView.tsx` |
| 4 | **P0** | Faible | **Garde-fou halieutique sur le *Thiof* (badge espèce surexploitée, tailles minimales, repos biologiques) et retrait des cellules AMP du classement HSI.** | Évite que SenFish ne devienne un outil d'accélération de la surpêche ou d'incitation involontaire au braconnage en AMP. | `backend/src/ml/hsiModel.ts`, `backend/src/db/migrations/001_init.sql`, `frontend/src/data/demoData.ts`, `frontend/src/components/FishingMarketView.tsx` |
| 5 | **P1** | Moyen | **Ajouter le rôle `MAREYEUR` / `GIE_TRANSFORMATRICE`, les étapes de transformation artisanale (*kethiakh/guedj/yét*), la gestion de glace pilée et les unités locales (caisses/paniers).** | Aligne la traçabilité sur le fonctionnement réel des quais sénégalais et inclut enfin les femmes transformatrices. | `backend/src/services/lotService.ts`, `backend/src/domain/types.ts`, `backend/src/db/migrations/001_init.sql`, `frontend/src/components/TraceabilityView.tsx` |
| 6 | **P1** | Faible | **Calculer un arbitrage prix NET (prix brut − coût carburant/transport/glace/taxe) et intégrer un indicateur de saisonnalité (upwelling/hivernage + fêtes religieuses).** | Évite les recommandations d'arbitrage déficitaires et améliore fortement la crédibilité des prévisions auprès des pêcheurs et mareyeuses. | `backend/src/services/marketService.ts`, `backend/src/ml/priceForecaster.ts`, `frontend/src/components/FishingMarketView.tsx` |
| 7 | **P1** | Moyen | **Distinguer transit vs action de pêche (vitesse/cap/durée) sur `CHALUTIER_ZONE_6NM` et élargir la liste des mouillages/ports secondaires pour réduire les faux positifs `LOITERING`.** | Réduit drastiquement le bruit opérationnel pour la DPSP et évite la lassitude aux alertes. | `backend/src/ml/anomalyDetector.ts`, `backend/src/services/iuuService.ts`, `backend/src/db/migrations/001_init.sql` |
| 8 | **P1** | Élevé | **Module Registre des licences, engins prohibés (*monofilament*, mailles) et export de dossier de preuve DPSP scellé `SHA-256` (trajectoire + météo + licence).** | Donne une vraie valeur probante aux alertes INN pour les inspections et contentieux maritimes. | `backend/src/services/iuuService.ts`, `backend/src/services/vesselService.ts`, `backend/src/db/migrations/001_init.sql` |
| 9 | **P2** | Moyen | **Compléter le référentiel espèces (sardinelle plate, ethmalose/*bongo*, chinchard, seiche, *yét*), le front thermique (`ΔSST`) et les champs structurés de certificat de capture UE/FAO 34.** | Augmente la pertinence pour les pêcheries de transformation locale et prépare l'export certifié UE. | `backend/src/db/migrations/001_init.sql`, `backend/src/ml/hsiModel.ts`, `backend/src/services/lotService.ts` |
| 10 | **P2** | Moyen | **Checklist sécurité pré-départ (gilets, carburant, VHF, équipage) + distinction prix quai/gros/détail & qualité fraîcheur dans `market_prices`.** | Professionnalise la prévention avant la sortie et nettoie les séries temporelles de prix. | `backend/src/services/vesselService.ts`, `backend/src/services/marketService.ts`, `frontend/src/components/SosIuuView.tsx` |

---

## 4. Accessibilité & Adoption terrain au Sénégal

Un outil halieutique peut être mathématiquement brillant et **rester inutilisé au fond d'un tiroir** s'il échoue sur la plage de Kayar ou de Mbour à 6 h du matin :

1. **Langues locales & Audio d'abord (Wolof, Sérère, Pulaar)** :
   - Beaucoup de capitaines de pirogue et de femmes transformatrices lisent peu ou pas le français technique. Les alertes météo critiques, le statut de sécurité barre, le bouton SOS et les prix du jour doivent être disponibles en **Wolof** (priorité 1), puis **Sérère** et **Pulaar**, **avec synthèse vocale / messages audio courts** (pictogramme + lecture audio en un tap).
   - Bannir le jargon (« HSI », « SST », « chlorophylle-a », « MAPE », « Holt-Winters ») dans la vue `PECHEUR` : traduire en langage marin concret (*« Zone très poissonneuse à 12 km ouest de Kayar — mer agitée, prudence »*).
2. **Mode basse connectivité / PWA hors-ligne véritable** :
   - L'application doit s'installer en **PWA légère** (< 1 Mo initial), mettre en cache la **dernière carte météo/zones/prix**, permettre de **saisir une capture ou une checklist départ sans réseau** avec synchronisation différée, et proposer un **repli SMS / USSD** pour l'alerte SOS et le prix du jour.
3. **Ergonomie "mains mouillées, plein soleil, pirogue qui bouge"** :
   - **Gros boutons tactiles** (minimum `56×56 px`, espacés) pour le SOS (appui long 2 s pour éviter les faux déclenchements avec des mains glacées/humides), la déclaration de capture et la météo.
   - **Contraste ultra-élevé en plein soleil** (thème clair haute lisibilité, pas uniquement un cockpit sombre réservé aux salles de contrôle Climatisées de la DPSP).
   - **Pictogrammes d'espèces réels** (photo/silhouette claire du *Yaboy*, *Thiof*, *Dorade*, *Poulpe*) plutôt que des codes texte.
4. **Confiance & Gouvernance locale (CLPA)** :
   - Les pêcheurs artisanaux redoutent souvent qu'une appli GPS serve à les taxer ou à révéler leurs coins de pêche aux chalutiers. Il faut **communiquer clairement** et garantir techniquement (comme SenFish commence déjà très bien à le faire avec ABAC) que **les positions des pirogues restent strictement confidentielles** (visibles uniquement par le propriétaire et les secours en cas de détresse, jamais par la concurrence).
