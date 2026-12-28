# SenFish — Plateforme Intelligente de Pêche Artisanale & Surveillance Maritime (Sénégal)

**SenFish** est une plateforme full-stack sécurisée dédiée à la filière halieutique sénégalaise. Elle combine **passerelle IoT embarquée (HMAC-SHA256 / MQTT 5)**, **suivi temps réel SSE**, **prévision scientifique des zones de pêche (HSI)**, **détection d'anomalies sécurité / pêche INN**, **traçabilité immuable avec chaîne du froid** et **prévision des prix du marché**.

> Projet conçu et livré selon la méthodologie **AI Software Development Factory** avec Quality Gates humaines (**G1 → G5**).

---

## 1. Problème adressé

La pêche artisanale et côtière au Sénégal fait face à 5 défis majeurs :
1. **Sécurité en mer** : absence de suivi continu des pirogues et de détection précoce des détresses (SOS, silence radio, chavirement, dérive, zone dangereuse).
2. **Pêche INN (Illégale, Non déclarée, Non réglementée)** : incursions dans les **5 Aires Marines Protégées (AMP)** et la bande côtière des **6 milles nautiques (6 NM)** réservée à la pêche artisanale.
3. **Rentabilité & carburant** : sorties en mer coûteuses sans aide scientifique pour localiser les zones à fort potentiel halieutique.
4. **Traçabilité & pertes post-capture** : ruptures de chaîne du froid et manque de preuve vérifiable de l'origine sanitaire (export & consommateurs).
5. **Asymétrie d'information sur les prix** : écarts importants entre quais de débarquement sans comparaison ni projection fiable.

---

## 2. Les 5 fonctionnalités complexes

1. **Passerelle IoT Embarquée & Télémétrie Temps Réel**
   - Authentification cryptographique `HMAC-SHA256` en temps constant (`crypto.timingSafeEqual`) + fenêtre anti-rejeu temporelle (300 s) + cache anti-rejeu (600 s).
   - Ingestion GPS/AIS, alertes SOS embarquées et relevés thermiques chaîne du froid via HTTP et broker **Eclipse Mosquitto (MQTT 5)**, diffusés en **Server-Sent Events (SSE)** avec filtrage RBAC/ABAC strict côté serveur.
2. **Sécurité Maritime & Détection SOS / Anomalies**
   - Détection déterministe des anomalies en mer (vitesse anormale, immobilisation/dérive, silence radio, conditions météo critiques, entrée zone restreinte) et workflow de gestion des alertes SOS jusqu'à résolution.
3. **Surveillance Pêche INN & Aires Marines Protégées (PostGIS)**
   - Analyse temps réel des trajectoires vis-à-vis des 5 AMP du Sénégal et de la bande côtière des 6 NM ; alertes INN horodatées et qualifiables par les inspecteurs / garde-côtes.
4. **Traçabilité Immuable, Chaîne du Froid & Médias MinIO**
   - Cycle de vie strict des lots de capture (`events` append-only), détection automatique de rupture de chaîne du froid, QR code public **sans PII**, et stockage sécurisé de photos/certificats dans **MinIO** (whitelist MIME + vérification des *magic bytes*, limite 5 Mo, proxy backend `nosniff`).
5. **Intelligence Océanographique (HSI) & Marché Halieutique**
   - Calcul d'indice d'habitat de pêche (**Habitat Suitability Index**) à partir des données océanographiques (Open-Meteo Marine / Chlorophylle-a avec fallback climatologique déterministe pour la ZEE sénégalaise).
   - Comparaison inter-sites et prévision des prix par espèce et quai de débarquement.

---

## 3. Stack technologique

| Couche | Technologies |
| --- | --- |
| **Backend API & IoT** | Node.js 22, TypeScript, Fastify 5 (monolithe modulaire strict), Zod 4, `pg` |
| **Temps réel & IoT** | Server-Sent Events (SSE), Eclipse Mosquitto 2 (MQTT 5) |
| **Base de données** | PostgreSQL 16 + PostGIS 3.5 (transactions ACID, index temporels, triggers `append-only`) |
| **Stockage objet** | MinIO (S3-compatible) — buckets privés `captures`, `certificats`, `satellites` |
| **Frontend Cockpit** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Leaflet, Recharts, Lucide |
| **Conteneurisation & CI** | Docker multi-stage non-root, Nginx unprivileged, Docker Compose durci, GitHub Actions |

---

## 4. Architecture

```mermaid
flowchart LR
    subgraph Mer["En mer / Capteurs IoT"]
        Balise["Balise GPS/AIS / SOS / Sonde Froid"]
    end

    subgraph Edge["Frontend & Proxy"]
        Web["Cockpit Web (React 19 + Nginx non-root :8080)"]
    end

    subgraph Core["Backend SenFish (Fastify 5 :3000)"]
        API["Routes REST + SSE + RBAC/ABAC"]
        IoT["Passerelle IoT HMAC-SHA256"]
        ML["Services Métier & ML (HSI / Anomalies / Prix)"]
    end

    subgraph Data["Données & Infrastructure"]
        PG[("PostgreSQL 16 + PostGIS")]
        MinIO[("MinIO S3 (captures, certificats, satellites)")]
        MQTT["Mosquitto MQTT 5 (:1883)"]
    end

    Balise -->|"HTTPS / MQTT 5 (HMAC)"| MQTT
    Balise -->|"POST /api/iot/*"| IoT
    MQTT --> IoT
    Web <-->|"/api/* & SSE /api/events/stream"| API
    API --> ML
    IoT --> ML
    ML --> PG
    API --> PG
    API --> MinIO
```

---

## 5. Règles métier & sécurité (`RM-01` à `RM-14`)

| Code | Règle |
| --- | --- |
| **RM-01** | Configuration *fail-fast* (`JWT_SECRET` ≥ 32 car., `IOT_MASTER_KEY` obligatoire en prod, `ENABLE_DEMO_SEED` désactivé par défaut). |
| **RM-02** | Aucune fuite de secret, `password_hash`, `device_secret_hash` ni PII sur les routes publiques (QR code traçabilité). |
| **RM-03** | RBAC/ABAC strict côté serveur et ordre de précédence HTTP : `405 → 401 → 403 → 400 → 409`. |
| **RM-04** | Prévention de l'escalade de privilèges : l'inscription force le rôle `PECHEUR` côté serveur. |
| **RM-05** | Authentification IoT `HMAC-SHA256` en temps constant avec fenêtre anti-rejeu temporelle et révocation des balises. |
| **RM-06** | Validation stricte des médias MinIO (MIME + *magic bytes*, taille ≤ 5 Mo, nommage UUID, proxy backend `X-Content-Type-Options: nosniff`). |
| **RM-07** | Machine à états stricte des transitions de traçabilité des lots et projection publique sans PII. |
| **RM-08** | Contrôle serveur de la chaîne du froid et détection automatique des excursions thermiques. |
| **RM-09** | Immuabilité `append-only` sur `telemetry_positions`, `traceability_events`, `cold_chain_readings`, `audit_logs` (`405` + triggers PostgreSQL). |
| **RM-10** | Détection temps réel des 4 signaux de pêche INN autour des 5 AMP du Sénégal et de la bande côtière 6 NM. |
| **RM-11** | Détection déterministe des 5 anomalies de sécurité en mer et gestion du cycle de vie des alertes SOS. |
| **RM-12** | Modèles scientifiques déterministes côté serveur (indice HSI, détection d'anomalies, analyse et prévision des prix). |
| **RM-13** | Adaptateur océanographique résilient (Open-Meteo Marine / Chlorophylle-a) avec fallback climatologique hors-ligne déterministe. |
| **RM-14** | Gouvernance Git, CI/CD automatisée, conteneurs durcis et validation humaine obligatoire à chaque Gate (G1 → G5). |

---

## 6. Galerie — Flotte & Pêche Artisanale Sénégalaise

| | |
| :---: | :---: |
| ![Pirogue sénégalaise](frontend/public/images/gaal.webp) | ![Flotte de pêche artisanale](frontend/public/images/GALLPERS.jpg) |
| ![Débarquement et activité maritime](frontend/public/images/GALFL.jpeg) | ![Embarcations côtières Sénégal](frontend/public/images/GAA.jpg) |

---

## 7. Variables d'environnement

Copier `.env.example` vers `.env` (jamais commité) et remplacer chaque valeur par un secret fort :

| Variable | Obligatoire | Description |
| --- | :---: | --- |
| `SENFISH_VERSION` | Non (`local`) | Tag des images Docker (`backend`/`frontend`) utilisé pour le versioning et rollback N-1 |
| `FRONTEND_PORT` | Non (`8080`) | Port HTTP exposé sur l'hôte par le conteneur `frontend` |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | Oui | Identifiants PostgreSQL 16 + PostGIS |
| `DATABASE_URL` | Local / Prod | URI de connexion PostgreSQL (assemblée automatiquement en Docker Compose) |
| `DB_MODE` | Non (`memory`) | `postgres` (production / Compose) ou `memory` (tests unitaires CI) |
| `JWT_SECRET` | Oui | Secret de signature JWT HS256 (≥ 32 caractères) |
| `JWT_EXPIRES_IN` | Non (`8h`) | Durée de validité des jetons JWT |
| `IOT_MASTER_KEY` | Oui (prod) | Clé maîtresse IoT (64 caractères hexadécimaux ou ≥ 32 caractères) |
| `CORS_ORIGINS` | Non | Origines CORS autorisées séparées par des virgules |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | Oui | Identifiants MinIO (S3) |
| `MINIO_ENDPOINT` / `MINIO_PORT` / `MINIO_USE_SSL` / `MINIO_REGION` | Non | Paramètres réseau du service MinIO |
| `MQTT_BROKER_URL` | Non | URL du broker Eclipse Mosquitto MQTT 5 |
| `OCEAN_OFFLINE_MODE` | Non (`true`) | Active le mode climatologique déterministe sans dépendance réseau |
| `OPEN_METEO_MARINE_URL` / `CHLOROPHYLL_API_URL` / `CHLOROPHYLL_API_KEY` | Non | Endpoints océanographiques externes |
| `ENABLE_DEMO_SEED` / `DEMO_DEFAULT_PASSWORD` | Non (`false`) | Seed de démonstration (laisser `false` en production) |

---

## 8. Lancement rapide

### 8.1 Avec Docker Compose (stack complète durcie)

```bash
cp .env.example .env
# Éditer .env avec des secrets forts générés via openssl rand

docker compose up -d --build
docker compose ps

# Vérifications
curl -sf http://localhost:8080/healthz
curl -sf http://localhost:8080/api/health
```

L'orchestration inclut :
- **Durcissement** : `cap_drop: [ALL]`, `no-new-privileges: true`, utilisateurs non-root (`node`, `nginx`, `mosquitto`), variables `${VAR:?required}`.
- **Services** : `postgres` (PostGIS 16-3.5), `minio`, `minio-init` (crée `captures`, `certificats`, `satellites` en privé), `mosquitto` (MQTT 5), `backend` (exécute la migration `001_init.sql` puis démarre Fastify), `frontend` (Nginx unprivileged sur port `8080`).

Pour la mise en production et le rollback N-1, consulter [`devops/ROLLBACK.md`](devops/ROLLBACK.md).

### 8.2 En développement local (Node.js 22)

```bash
# Backend (mode mémoire rapide)
npm --prefix backend ci
JWT_SECRET="$(openssl rand -base64 32)" DB_MODE=memory OCEAN_OFFLINE_MODE=true npm --prefix backend run dev

# Tests & typecheck backend
npm --prefix backend run typecheck
npm --prefix backend test

# Frontend (port 5173 avec proxy /api vers :3000)
npm --prefix frontend ci
npm --prefix frontend run dev
```

---

## 9. Endpoints API

| Domaine | Méthode | Endpoint | Accès |
| --- | :---: | --- | --- |
| **Santé** | `GET` | `/api/health` | Public |
| **Auth** | `POST` | `/api/auth/register` | Public (rôle forcé `PECHEUR`) |
| **Auth** | `POST` | `/api/auth/login` | Public |
| **Auth** | `GET` | `/api/auth/me` | Authentifié |
| **Navires** | `POST` / `GET` | `/api/vessels` | Authentifié (RBAC/ABAC) |
| **Navires** | `GET` / `PATCH` | `/api/vessels/:id` | Authentifié (RBAC/ABAC) |
| **Navires** | `GET` | `/api/vessels/:id/telemetry` | Authentifié (append-only) |
| **IoT** | `POST` / `GET` | `/api/iot/devices` | Authentifié |
| **IoT** | `GET` | `/api/iot/devices/:id` | Authentifié |
| **IoT** | `POST` | `/api/iot/devices/:id/revoke` | Authentifié |
| **IoT** | `POST` | `/api/iot/telemetry` | Signature `HMAC-SHA256` |
| **IoT** | `POST` | `/api/iot/sos` | Signature `HMAC-SHA256` |
| **IoT** | `POST` | `/api/iot/cold-chain` | Signature `HMAC-SHA256` |
| **Temps réel** | `GET` | `/api/events/stream` | SSE Authentifié |
| **Sécurité** | `GET` | `/api/safety/anomalies` | Authentifié |
| **Sécurité** | `POST` | `/api/safety/evaluate-silence` | Authentifié |
| **SOS** | `POST` / `GET` | `/api/sos` | Authentifié |
| **SOS** | `GET` / `PATCH` | `/api/sos/:id`, `/api/sos/:id/status` | Authentifié |
| **Zones AMP** | `GET` / `POST` / `PATCH` | `/api/zones/protected`, `/api/zones/protected/:id` | Authentifié |
| **Pêche INN** | `GET` / `PATCH` | `/api/iuu/alerts`, `/api/iuu/alerts/:id`, `/api/iuu/alerts/:id/status` | Authentifié |
| **Médias** | `POST` / `GET` | `/api/media/upload`, `/api/media/:id` | Authentifié (MinIO proxy) |
| **Médias** | `GET` | `/api/public/media/:lotCode/photo` | Public (sans PII, `nosniff`) |
| **Traçabilité** | `POST` / `GET` | `/api/lots`, `/api/lots/:lotCode` | Authentifié |
| **Traçabilité** | `POST` / `GET` | `/api/lots/:lotCode/transitions`, `/api/lots/:lotCode/events` | Authentifié |
| **Chaîne du froid** | `POST` / `GET` | `/api/lots/:lotCode/cold-chain` | Authentifié |
| **Traçabilité** | `GET` | `/api/public/traceability/:lotCode` | Public (QR sans PII) |
| **Zones de pêche** | `GET` | `/api/reference/species`, `/api/reference/landing-sites` | Authentifié |
| **Zones de pêche** | `GET` | `/api/fishing-zones/ocean-conditions`, `/api/fishing-zones/forecast` | Authentifié |
| **Marché** | `POST` / `GET` | `/api/market/prices`, `/api/market/prices/compare`, `/api/market/prices/forecast` | Authentifié (`POST`: Inspecteur/Admin) |
| **Audit** | `GET` | `/api/audit-logs` | `ADMIN` uniquement |
| **Administration** | `GET` / `PATCH` | `/api/admin/users`, `/api/admin/users/:id/role`, `/api/admin/users/:id/status` | `ADMIN` uniquement |
| **Administration** | `GET` / `PUT` | `/api/admin/thresholds`, `/api/admin/thresholds/:key` | `ADMIN` uniquement |

> Les registres `append-only` (`telemetry_positions`, `traceability_events`, `cold_chain_readings`, `audit_logs`) rejettent toute requête `PUT`/`PATCH`/`DELETE` avec `405 Method Not Allowed`.

---

## 10. Gouvernance Factory (`G1 → G5`)

| Gate | Périmètre | Validation |
| :---: | --- | --- |
| **G1** | Cadrage métier, `RM-01`..`RM-14`, contraintes OWASP/IoT | Humaine explicite |
| **G2** | Architecture modulaire, schéma PostgreSQL/PostGIS & contrats API | Humaine explicite |
| **G2b** | Maquettes UX/UI du Cockpit Maritime (Stitch) | Humaine explicite |
| **G3** | Implémentation TDD (Lots 1 à 4 + Frontend) | Humaine explicite |
| **G4** | Qualification QA, tests positifs/négatifs, revue sécurité OWASP | Humaine explicite |
| **G5** | Conteneurs durcis, CI verte, Runbook Rollback, mise en production | Humaine explicite |

Aucun agent IA n'est autorisé à commiter directement sur `main`, à fusionner une PR ou à déployer en production sans validation humaine.
