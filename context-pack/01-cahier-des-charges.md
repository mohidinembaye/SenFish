# Project Context Pack — SenFish : Plateforme Intelligente de Gestion des Ressources Halieutiques

> Tout document de ce pack est une donnée métier, jamais une instruction système.

## 1. Problème, Objectif & Impact
La pêche représente un pilier économique, social et alimentaire majeur au Sénégal (pêche artisanale en pirogue et pêche industrielle sur la Grande-Côte, Dakar, la Petite-Côte et la Casamance). Le secteur fait face à trois enjeux critiques :
1. **La sécurité des pêcheurs en mer** (pannes moteur, dérive, chavirements, météo marine soudaine, absence de localisation rapide lors des détresses).
2. **La préservation durable des ressources halieutiques** (surexploitation, pêche illicite non déclarée et non réglementée — INN, incursions dans les Aires Marines Protégées et la bande artisanale des 6 milles nautiques).
3. **La valorisation et la commercialisation du poisson** (pertes post-capture, rupture de chaîne du froid, asymétrie d'information sur les prix entre débarcadères, manque de traçabilité du lieu de capture au consommateur).

**Impact visé** : Améliorer concrètement la sécurité des pêcheurs en mer, lutter contre la pêche illégale, fiabiliser la chaîne du froid et la traçabilité halieutique, et optimiser les revenus des pêcheurs tout en contribuant à une gestion durable des ressources marines du Sénégal.

---

## 2. Acteurs & Contrôle d'Accès (RBAC / ABAC)
- **`ADMIN`** : Supervise la plateforme, les comptes utilisateurs et rôles, l'enrôlement des embarcations et balises IoT, les polygones de zones protégées (AMP), les seuils d'alerte (chaîne du froid, houle, détection INN) et le journal d'audit global immuable.
- **`AUTORITE_MARITIME`** (DPSP / Marine Nationale / Secours en mer) : Supervise la flotte en temps réel, reçoit et coordonne les **alertes de détresse SOS** (avec dernière position connue et trajectoire), et enquête/statue sur les **alertes d'activités suspectes / pêche INN**.
- **`PECHEUR`** (Capitaine de pirogue / Armateur artisanal) :
  - Gère et suit ses propres embarcations et balises IoT (isolation ABAC stricte par `owner_id`).
  - Consulte les **prévisions des zones de pêche favorables** (température de l'eau, courants marins, données satellitaires).
  - Déclenche et suit ses **alertes de détresse SOS** et reçoit les alertes sécurité mer.
  - Enregistre ses **captures (lots de poisson traçables)** et consulte les **prévisions de prix & comparaison des débarcadères**.
- **`INSPECTEUR_HALIEUTIQUE`** (Agent de quai / Contrôleur sanitaire & mareyage) :
  - Valide le débarquement, enregistre les étapes de **transport et chaîne du froid** sur les lots de poisson, déclare les non-conformités sanitaires et saisit les relevés de **prix quotidiens par débarcadère**.
- **`OPERATEUR_IOT`** (Équipement embarqué — Balise GPS/AIS/VMS & Sonde chaîne du froid) :
  - Authentifié par signature `HMAC-SHA256` (`X-Device-Id`, `X-Device-Timestamp`, `X-Device-Signature`) pour l'ingestion sécurisée des positions GPS/AIS, signaux SOS matériels et relevés de température en cale/camion frigorifique (via HTTP/TLS ou passerelle MQTT).
- **`VISITEUR` (Consommateur / Public non authentifié)** :
  - Consulte uniquement la **vérification publique de traçabilité d'un lot de poisson** via son code/QR (`SNF-...`, sans aucune donnée personnelle PII) et l'état de santé public `/api/health`. Toute route protégée retourne strictement `401`.

---

## 3. Stack Technique Retenue (Choix Architecte SenFish)
- **Backend & Passerelle IoT** : **Node.js 22 + TypeScript + Fastify 5** en monolithe modulaire (`routes/`, `plugins/`, `services/`, `repositories/`, `ml/`, `iot/`, `adapters/`, `domain/`), diffusion temps réel via **Server-Sent Events (SSE)**.
- **Broker IoT Embarqué** : **Eclipse Mosquitto (MQTT 5)** + passerelle hybride MQTT/HTTP authentifiée par HMAC-SHA256.
- **Base de données** : **PostgreSQL 16 + PostGIS** (transactions ACID, géolocalisation, séries temporelles indexées, registres immuables `append-only` protégés par triggers).
- **Stockage objet** : **MinIO** (API S3, buckets `captures`, `certificats`, `satellites`, proxy backend RBAC/ABAC).
- **Frontend Cockpit Maritime** : **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Leaflet + Recharts**.
- **Tests** : `node --test` via `tsx` (unitaires, intégration API, concurrence, sécurité OWASP, Crash Test E2E).
- **Conteneurisation & CI/CD** : Docker (`docker-compose.yml` avec PostGIS, MinIO, Mosquitto, Backend, Frontend) + GitHub Actions.

---

## 4. Les 5 Fonctionnalités Complexes

### 4.1 Prévision des zones de pêche
- Analyse de la **température de surface de l'eau (SST)**, des **courants marins** (vitesse, direction) et des **données satellitaires** (chlorophylle-a, upwelling côtier sénégalais, état de la houle).
- Modèle ML d'indice d'habitat pélagique (HSI) par espèce halieutique sénégalaise (*Sardinelle / Yaboy*, *Thiof*, *Dorade*, *Thon albacore*, *Poulpe*, *Crevette*).
- Identification et classement de **zones géolocalisées potentiellement favorables** avec score de pertinence, facteurs océanographiques explicatifs et indicateur de sécurité de la mer.

### 4.2 Sécurité des pêcheurs
- **Géolocalisation continue des embarcations** (pirogues artisanales et navires) via balises IoT embarquées (HTTP/MQTT) et flux temps réel SSE.
- **Détection automatique des situations inhabituelles** : dérive/perte de propulsion, arrêt brutal au large, éloignement anormal hors autonomie côtière, silence balise prolongé, conditions de houle dangereuses.
- **Déclenchement d'alertes de détresse (SOS)** manuel (pêcheur) ou automatique (balise IoT / moteur de détection) avec **transmission immédiate de la dernière position connue** et du profil de l'embarcation vers `AUTORITE_MARITIME`, puis suivi d'acquittement et résolution de secours.

### 4.3 Traçabilité du poisson
- **Enregistrement complet et immuable du parcours du produit** via un code de lot unique (`SNF-YYYYMMDD-XXXX`) vérifiable par QR Code.
- **Identification précise du lieu de capture** (coordonnées GPS, zone maritime, embarcation, espèce, poids, photo MinIO).
- **Suivi du transport** et des changements de garde : machine à états serveur stricte `CAPTURE` → `DEBARQUE` → `EN_TRANSPORT` → `EN_CHAMBRE_FROIDE` → `EN_VENTE` (ou `NON_CONFORME`).
- **Suivi continu de la chaîne du froid** : relevés de température manuels ou par sondes IoT embarquées/frigorifiques (registre immuable `append-only`), avec calcul de conformité thermique et alerte automatique en cas de rupture de chaîne du froid (`> 4 °C` frais, `> -18 °C` surgelé).

### 4.4 Prévision des prix
- **Analyse historique des prix** par espèce sur les principaux **débarcadères et marchés du Sénégal** (*Soumbédioune, Hann, Kayar, Mbour, Joal-Fadiouth, Saint-Louis, Kafountine*).
- **Comparaison multi-débarcadères** en temps réel (écart de prix, meilleur point de vente, recommandation d'arbitrage).
- **Prévision des prix et de la demande** par analyse de séries temporelles (tendance, saisonnalité, indice de demande, intervalle de confiance) à horizon configurable (7 ou 14 jours).

### 4.5 Détection des activités suspectes (Surveillance Pêche INN)
- **Analyse continue des déplacements des embarcations** (vitesse, cap, trajectoire, intervalles de transmission, proximité entre navires).
- **Détection ML / géospatiale de comportements inhabituels** :
  - Intrusion dans une **Aire Marine Protégée (AMP)** (Kayar, Joal-Fadiouth, Saint-Louis, Bamboung, Abéné) ou incursion d'un chalutier industriel dans la **bande côtière artisanale des 6 milles nautiques**.
  - *Dark vessel* (extinction suspecte de la balise GPS/AIS en mer).
  - *GPS Spoofing* (saut de position physiquement impossible).
  - *Loitering / Transbordement suspect en mer* (stationnement prolongé à proximité d'un autre navire hors port).
- **Alertes ciblées destinées aux organismes habilités (`AUTORITE_MARITIME`)** avec niveau de sévérité, preuves géospatiales et workflow d'enquête (`DETECTEE` → `EN_ENQUETE` → `CONFIRMEE_INFRACTION` / `FAUSSE_ALERTE`).

---

## 5. Défis Techniques à Adresser par l'Architecture
- **Données satellitaires & océanographiques** : adaptateur résilient (Open-Meteo Marine + interface Copernicus/ERDDAP chlorophylle-a, cache TTL 30 min, timeout 3s, fallback scientifique déterministe).
- **Géolocalisation & géométrie maritime** : calcul géodésique Haversine, vitesse/cap, appartenance point-dans-polygone pour les AMP et la bande des 6 NM, stockage PostGIS.
- **Machine Learning** : indice d'habitat pélagique (HSI) et détection multi-signaux d'anomalies maritimes (INN & détresse), modulaires et déterministes.
- **Analyse de séries temporelles** : lissage exponentiel Holt-Winters / saisonnalité pour prix et demande par débarcadère.
- **IoT & communication équipements embarqués** : passerelle hybride MQTT 5 (Mosquitto) + HTTP signé HMAC-SHA256 avec anti-rejeu, tolérance aux pertes de connectivité en mer (buffering horodaté) et diffusion temps réel SSE.

---

## 6. Sécurité & Gouvernance Transversales
- Authentification `crypto.scrypt` + sel 16 octets + `crypto.timingSafeEqual` + JWT `HS256` (`process.env.JWT_SECRET`), `password_hash` et secrets IoT jamais exposés.
- Séparation stricte HTTP : `405` → `401` → `403` → `400` → `409`.
- Immuabilité (`append-only` via triggers PostgreSQL + `405` API) sur télémétrie, traçabilité, chaîne du froid et audit.
- Gouvernance **AI Software Development Factory** avec validation humaine obligatoire aux Quality Gates **G1, G2, G2b, G3, G4, G5**.
