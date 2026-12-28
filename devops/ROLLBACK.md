# Runbook de Déploiement & Rollback — SenFish (Gate G5)

Ce document décrit la procédure opérationnelle de mise en production, de sauvegarde et de retour arrière (**rollback N-1**) pour la plateforme **SenFish**.

> **Gouvernance Factory** : Aucun agent IA ne fusionne sur `main` ni ne déclenche un déploiement en production sans validation humaine explicite (**Gate G5**).

---

## 1. Prérequis & Vérifications avant déploiement (Pre-flight)

1. La PR est validée par **Gate G4** (revue sécurité/QA) et **Gate G5** (GO humain).
2. La CI GitHub Actions (`.github/workflows/ci.yml`) est **verte** sur le commit cible (`backend` build/test/audit + `frontend` build/audit).
3. Le fichier `.env` sur l'hôte de déploiement est présent, permissions `chmod 600 .env`, et contient des secrets aléatoires valides (`JWT_SECRET` ≥ 32 car., `IOT_MASTER_KEY` 64 hex ou ≥ 32 car., `POSTGRES_PASSWORD`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`).
4. Aucune donnée de démonstration activée : `ENABLE_DEMO_SEED=false`.

---

## 2. Sauvegarde obligatoire avant mise à jour (`pg_dump`)

Toujours exécuter une sauvegarde logique horodatée avant tout déploiement :

```bash
BACKUP_DIR=./backups
TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
mkdir -p "$BACKUP_DIR"

# Sauvegarde PostgreSQL + PostGIS (format custom compressé)
docker compose exec -T postgres sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner' \
  > "$BACKUP_DIR/senfish_pre_deploy_${TIMESTAMP}.dump"

# Vérifier l'intégrité de l'archive
ls -lh "$BACKUP_DIR/senfish_pre_deploy_${TIMESTAMP}.dump"
docker compose exec -T postgres pg_restore --list < \
  "$BACKUP_DIR/senfish_pre_deploy_${TIMESTAMP}.dump" > /dev/null
echo "Sauvegarde validée : $BACKUP_DIR/senfish_pre_deploy_${TIMESTAMP}.dump"
```

---

## 3. Tagging N-1 & Déploiement

Conserver explicitement les images **N-1** avant de construire/déployer la version **N** :

```bash
export PREV_VERSION="v1.0.0"   # Version actuellement en production (N-1)
export NEW_VERSION="v1.1.0"    # Nouvelle version cible (N)

# 1. Récupérer la release validée
git fetch origin --tags
git checkout "$NEW_VERSION"

# 2. Tag de sécurité des images actuellement déployées
docker tag "senfish-backend:${PREV_VERSION}"  "senfish-backend:rollback"  || true
docker tag "senfish-frontend:${PREV_VERSION}" "senfish-frontend:rollback" || true

# 3. Construire et démarrer la nouvelle version
SENFISH_VERSION="$NEW_VERSION" docker compose build --pull
SENFISH_VERSION="$NEW_VERSION" docker compose up -d

# 4. Vérifier les sondes de santé
docker compose ps
curl -sf http://127.0.0.1:${FRONTEND_PORT:-8080}/healthz
curl -sf http://127.0.0.1:${FRONTEND_PORT:-8080}/api/health | cat
```

---

## 4. Critères de déclenchement d'un Rollback

Déclencher immédiatement la procédure de rollback si l'un des événements suivants survient dans les 15 minutes post-déploiement :

- `/api/health` retourne HTTP `503` ou ne répond plus pendant > 60 secondes.
- Taux d'erreurs HTTP `5xx` > 2 % ou échec des flux SSE `/api/events/stream`.
- Échec d'authentification IoT HMAC légitime (régression passerelle `/api/iot/*`).
- Anomalie sur les registres immuables (`telemetry_positions`, `traceability_events`, `cold_chain_readings`, `audit_logs`).

---

## 5. Procédure de Rollback rapide (< 5 minutes)

### 5.1 Rollback applicatif Docker (sans migration destructive)

```bash
export PREV_VERSION="v1.0.0"

# Revenir immédiatement sur les images N-1
SENFISH_VERSION="$PREV_VERSION" docker compose up -d --no-build backend frontend

# Vérification
docker compose ps
curl -sf http://127.0.0.1:${FRONTEND_PORT:-8080}/api/health
```

### 5.2 Rollback base de données (uniquement si schéma incompatible)

> ⚠️ **Attention** : La restauration écrase les écritures post-sauvegarde. À valider avec le Tech Lead / PO avant exécution.

```bash
BACKUP_FILE="./backups/senfish_pre_deploy_YYYYMMDDTHHMMSSZ.dump"

# 1. Arrêter les écritures applicatives
docker compose stop backend frontend

# 2. Restaurer le dump PostgreSQL/PostGIS validé
docker compose exec -T postgres sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < "$BACKUP_FILE"

# 3. Redémarrer la version N-1
SENFISH_VERSION="$PREV_VERSION" docker compose up -d --no-build backend frontend
curl -sf http://127.0.0.1:${FRONTEND_PORT:-8080}/api/health
```

### 5.3 Rollback Git (historique propre)

Ne jamais utiliser `git push --force` sur `main`. Pour annuler une release déjà fusionnée :

```bash
git checkout main
git pull origin main
git revert -m 1 <SHA_DU_MERGE_DEFAUT>
# Ouvrir une PR de revert et faire valider G4/G5 avant merge.
```

---

## 6. Post-Mortem

Après tout rollback :
1. Capturer les journaux : `docker compose logs --since 30m > ./backups/incident_$(date -u +%Y%m%dT%H%M%SZ).log`.
2. Vérifier l'intégrité des journaux d'audit via `GET /api/audit-logs` (rôle `ADMIN`).
3. Documenter la cause racine, l'impact et l'action préventive dans un ticket de correction (`fix/*`) avec test de non-régression TDD.
