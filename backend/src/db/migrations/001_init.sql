-- =============================================================================
-- SenFish — Migration Initiale 001_init.sql (PostgreSQL 16 + PostGIS)
-- =============================================================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- -----------------------------------------------------------------------------
-- 1. Fonction Trigger d'Immuabilité stricte (RM-09 : append-only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_immutable_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION
        '% is append-only: % operation is forbidden (RM-09)',
        TG_TABLE_NAME,
        TG_OP
        USING ERRCODE = '55000';
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Utilisateurs & Gouvernance RBAC (RM-02, RM-03)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    full_name       VARCHAR(160) NOT NULL CHECK (length(trim(full_name)) >= 2),
    phone           VARCHAR(40),
    role            VARCHAR(32)  NOT NULL CHECK (
                        role IN ('ADMIN', 'AUTORITE_MARITIME', 'PECHEUR', 'INSPECTEUR_HALIEUTIQUE')
                    ),
    password_hash   TEXT         NOT NULL CHECK (password_hash LIKE 'scrypt$%'),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users (role, is_active);

-- -----------------------------------------------------------------------------
-- 3. Référentiels Halieutiques du Sénégal (6 espèces, 7 débarcadères, seuils Q06)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS species_reference (
    code                VARCHAR(32)  PRIMARY KEY,
    common_name_fr      VARCHAR(120) NOT NULL,
    local_name_wolof    VARCHAR(120) NOT NULL,
    scientific_name     VARCHAR(160) NOT NULL,
    sst_min_c           NUMERIC(4,1) NOT NULL,
    sst_opt_c           NUMERIC(4,1) NOT NULL,
    sst_max_c           NUMERIC(4,1) NOT NULL,
    chl_opt_mg_m3       NUMERIC(5,2) NOT NULL CHECK (chl_opt_mg_m3 > 0),
    max_current_ms      NUMERIC(4,2) NOT NULL CHECK (max_current_ms > 0),
    depth_zone          VARCHAR(32)  NOT NULL CHECK (depth_zone IN ('COTIER', 'PLATEAU', 'PELAGIQUE_LARGE')),
    base_price_fcfa     INTEGER      NOT NULL CHECK (base_price_fcfa > 0),
    CONSTRAINT chk_species_sst_order CHECK (sst_min_c < sst_opt_c AND sst_opt_c < sst_max_c)
);

CREATE TABLE IF NOT EXISTS landing_sites (
    code        VARCHAR(32)  PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    region      VARCHAR(80)  NOT NULL,
    latitude    DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude   DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    location    GEOGRAPHY(Point, 4326) NOT NULL,
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_landing_sites_gist ON landing_sites USING GIST (location);

CREATE TABLE IF NOT EXISTS config_thresholds (
    key             VARCHAR(64)   PRIMARY KEY,
    value_numeric   NUMERIC(10,3) NOT NULL,
    unit            VARCHAR(24)   NOT NULL,
    min_allowed     NUMERIC(10,3) NOT NULL,
    max_allowed     NUMERIC(10,3) NOT NULL,
    description     TEXT          NOT NULL,
    updated_by      UUID          REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_threshold_bounds CHECK (
        min_allowed <= max_allowed
        AND value_numeric >= min_allowed
        AND value_numeric <= max_allowed
    )
);

-- -----------------------------------------------------------------------------
-- 4. Flotte Halieutique & Balises IoT (RM-03, RM-05)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vessels (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id            UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    registration_number VARCHAR(64)  NOT NULL UNIQUE CHECK (length(trim(registration_number)) >= 3),
    name                VARCHAR(120) NOT NULL CHECK (length(trim(name)) >= 2),
    vessel_type         VARCHAR(24)  NOT NULL CHECK (vessel_type IN ('PIROGUE', 'CHALUTIER')),
    home_port_code      VARCHAR(32)  NOT NULL REFERENCES landing_sites(code),
    length_m            NUMERIC(5,2) NOT NULL CHECK (length_m > 0 AND length_m <= 150),
    crew_capacity       INTEGER      NOT NULL CHECK (crew_capacity >= 1 AND crew_capacity <= 200),
    max_range_nm        NUMERIC(6,2) NOT NULL DEFAULT 15.0 CHECK (max_range_nm > 0 AND max_range_nm <= 500),
    is_active           BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vessels_owner ON vessels (owner_id);
CREATE INDEX IF NOT EXISTS idx_vessels_type ON vessels (vessel_type);

CREATE TABLE IF NOT EXISTS iot_devices (
    id                  UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id           VARCHAR(64)  NOT NULL UNIQUE CHECK (device_id ~ '^[A-Za-z0-9_-]{4,64}$'),
    owner_id            UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    vessel_id           UUID         REFERENCES vessels(id) ON DELETE SET NULL,
    device_type         VARCHAR(24)  NOT NULL CHECK (device_type IN ('GPS_AIS_BEACON', 'COLD_CHAIN_PROBE')),
    label               VARCHAR(120) NOT NULL,
    secret_ciphertext   TEXT         NOT NULL,
    secret_iv           TEXT         NOT NULL,
    secret_auth_tag     TEXT         NOT NULL,
    device_secret_hash  CHAR(64)     NOT NULL,
    status              VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
    last_seen_at        TIMESTAMPTZ,
    revoked_at          TIMESTAMPTZ,
    revoked_by          UUID         REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_beacon_has_vessel CHECK (
        device_type <> 'GPS_AIS_BEACON' OR vessel_id IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_iot_devices_owner  ON iot_devices (owner_id);
CREATE INDEX IF NOT EXISTS idx_iot_devices_vessel ON iot_devices (vessel_id);
CREATE INDEX IF NOT EXISTS idx_iot_devices_status ON iot_devices (status);

-- -----------------------------------------------------------------------------
-- 5. Zones Protégées PostGIS : 5 AMP Sénégal & Bande 6 NM (RM-10)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS protected_zones (
    id                      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    code                    VARCHAR(64)  NOT NULL UNIQUE,
    name                    VARCHAR(160) NOT NULL,
    zone_type               VARCHAR(24)  NOT NULL CHECK (zone_type IN ('AMP', 'BAND_6NM')),
    geom                    GEOMETRY(MultiPolygon, 4326) NOT NULL CHECK (ST_IsValid(geom)),
    prohibited_vessel_types TEXT[]       NOT NULL DEFAULT ARRAY['PIROGUE', 'CHALUTIER'],
    description             TEXT         NOT NULL DEFAULT '',
    is_active               BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by              UUID         REFERENCES users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_protected_zones_gist   ON protected_zones USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_protected_zones_active ON protected_zones (zone_type, is_active);

-- -----------------------------------------------------------------------------
-- 6. [APPEND-ONLY #1] Télémétrie GPS/AIS Immuable (RM-05, RM-09)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS telemetry_positions (
    id                UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id         VARCHAR(64)      NOT NULL REFERENCES iot_devices(device_id) ON DELETE RESTRICT,
    vessel_id         UUID             NOT NULL REFERENCES vessels(id) ON DELETE RESTRICT,
    position          GEOGRAPHY(Point, 4326) NOT NULL,
    latitude          DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude         DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    speed_knots       NUMERIC(6,2)     NOT NULL CHECK (speed_knots >= 0 AND speed_knots <= 200),
    heading_deg       NUMERIC(5,2)     NOT NULL CHECK (heading_deg >= 0 AND heading_deg <= 360),
    battery_pct       NUMERIC(5,2)     CHECK (battery_pct IS NULL OR (battery_pct >= 0 AND battery_pct <= 100)),
    recorded_at       TIMESTAMPTZ      NOT NULL,
    received_at       TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    is_buffered       BOOLEAN          NOT NULL DEFAULT FALSE,
    source_transport  VARCHAR(8)       NOT NULL CHECK (source_transport IN ('HTTP', 'MQTT')),
    hmac_timestamp    BIGINT           NOT NULL,
    created_at        TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_gist            ON telemetry_positions USING GIST (position);
CREATE INDEX IF NOT EXISTS idx_telemetry_vessel_recorded ON telemetry_positions (vessel_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_device_recorded ON telemetry_positions (device_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_received        ON telemetry_positions (received_at DESC);

DROP TRIGGER IF EXISTS trg_immutable_telemetry_positions ON telemetry_positions;
CREATE TRIGGER trg_immutable_telemetry_positions
    BEFORE UPDATE OR DELETE ON telemetry_positions
    FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_immutable_truncate_telemetry_positions ON telemetry_positions;
CREATE TRIGGER trg_immutable_truncate_telemetry_positions
    BEFORE TRUNCATE ON telemetry_positions
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_immutable_mutation();

-- -----------------------------------------------------------------------------
-- 7. Sécurité Maritime : Alertes SOS & Situations Inhabituelles (RM-11)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sos_alerts (
    id                      UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    vessel_id               UUID             NOT NULL REFERENCES vessels(id) ON DELETE RESTRICT,
    triggered_by_user_id    UUID             REFERENCES users(id) ON DELETE SET NULL,
    triggered_by_device_id  VARCHAR(64)      REFERENCES iot_devices(device_id) ON DELETE SET NULL,
    trigger_source          VARCHAR(24)      NOT NULL CHECK (
                                trigger_source IN ('MANUAL_APP', 'IOT_HARDWARE', 'AUTO_ANOMALY')
                            ),
    status                  VARCHAR(24)      NOT NULL DEFAULT 'OUVERTE' CHECK (
                                status IN ('OUVERTE', 'ACQUITTEE', 'SECOURS_EN_COURS', 'RESOLUE', 'FAUSSE_ALERTE')
                            ),
    position                GEOGRAPHY(Point, 4326),
    latitude                DOUBLE PRECISION CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    longitude               DOUBLE PRECISION CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    position_source         VARCHAR(24)      NOT NULL CHECK (
                                position_source IN ('PAYLOAD_GPS', 'LAST_KNOWN_TELEMETRY', 'UNKNOWN')
                            ),
    last_known_at           TIMESTAMPTZ,
    recent_trajectory       JSONB            NOT NULL DEFAULT '[]'::jsonb,
    message                 TEXT             NOT NULL DEFAULT '',
    resolution_note         TEXT,
    acknowledged_by         UUID             REFERENCES users(id) ON DELETE SET NULL,
    acknowledged_at         TIMESTAMPTZ,
    resolved_by             UUID             REFERENCES users(id) ON DELETE SET NULL,
    resolved_at             TIMESTAMPTZ,
    created_at              TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sos_vessel_status ON sos_alerts (vessel_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_status_time   ON sos_alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sos_gist          ON sos_alerts USING GIST (position);

CREATE TABLE IF NOT EXISTS safety_anomalies (
    id              UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    vessel_id       UUID             NOT NULL REFERENCES vessels(id) ON DELETE RESTRICT,
    anomaly_type    VARCHAR(32)      NOT NULL CHECK (
                        anomaly_type IN (
                            'DERIVE', 'ARRET_BRUTAL', 'HORS_AUTONOMIE', 'SILENCE_BALISE', 'HOULE_DANGEREUSE'
                        )
                    ),
    severity        VARCHAR(16)      NOT NULL CHECK (severity IN ('WARNING', 'CRITICAL')),
    position        GEOGRAPHY(Point, 4326),
    latitude        DOUBLE PRECISION CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    metrics         JSONB            NOT NULL DEFAULT '{}'::jsonb,
    explanation     TEXT             NOT NULL,
    is_active       BOOLEAN          NOT NULL DEFAULT TRUE,
    detected_at     TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    resolved_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_safety_anomalies_vessel ON safety_anomalies (vessel_id, is_active, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_safety_anomalies_type   ON safety_anomalies (anomaly_type, detected_at DESC);

-- -----------------------------------------------------------------------------
-- 8. Surveillance Pêche INN / Activités Suspectes (RM-10)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS iuu_alerts (
    id                  UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    vessel_id           UUID             NOT NULL REFERENCES vessels(id) ON DELETE RESTRICT,
    zone_id             UUID             REFERENCES protected_zones(id) ON DELETE SET NULL,
    alert_type          VARCHAR(32)      NOT NULL CHECK (
                            alert_type IN (
                                'INTRUSION_AMP',
                                'CHALUTIER_ZONE_6NM',
                                'DARK_VESSEL',
                                'GPS_SPOOFING',
                                'LOITERING_TRANSBORDEMENT'
                            )
                        ),
    severity            VARCHAR(16)      NOT NULL CHECK (severity IN ('MEDIUM', 'HIGH', 'CRITICAL')),
    suspicion_score     INTEGER          NOT NULL CHECK (suspicion_score BETWEEN 0 AND 100),
    status              VARCHAR(24)      NOT NULL DEFAULT 'DETECTEE' CHECK (
                            status IN ('DETECTEE', 'EN_ENQUETE', 'CONFIRMEE_INFRACTION', 'FAUSSE_ALERTE')
                        ),
    position            GEOGRAPHY(Point, 4326),
    latitude            DOUBLE PRECISION CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    longitude           DOUBLE PRECISION CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    evidence            JSONB            NOT NULL DEFAULT '{}'::jsonb,
    investigation_note  TEXT,
    investigated_by     UUID             REFERENCES users(id) ON DELETE SET NULL,
    detected_at         TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    closed_at           TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_iuu_status_time ON iuu_alerts (status, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_iuu_vessel_type ON iuu_alerts (vessel_id, alert_type, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_iuu_gist        ON iuu_alerts USING GIST (position);

-- -----------------------------------------------------------------------------
-- 9. Stockage Médias MinIO (RM-06)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS media_assets (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket      VARCHAR(24)  NOT NULL CHECK (bucket IN ('captures', 'certificats', 'satellites')),
    object_key  VARCHAR(128) NOT NULL UNIQUE,
    mime_type   VARCHAR(64)  NOT NULL CHECK (
                    mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
                ),
    size_bytes  INTEGER      NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    sha256_hex  CHAR(64)     NOT NULL,
    uploaded_by UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_pdf_only_in_certificats CHECK (
        mime_type <> 'application/pdf' OR bucket = 'certificats'
    )
);

CREATE INDEX IF NOT EXISTS idx_media_uploaded_by ON media_assets (uploaded_by, created_at DESC);

-- -----------------------------------------------------------------------------
-- 10. Traçabilité Halieutique & Chaîne du Froid (RM-07, RM-08, RM-09)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fish_lots (
    id                   UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_code             VARCHAR(24)      NOT NULL UNIQUE CHECK (lot_code ~ '^SNF-[0-9]{8}-[A-Z0-9]{4}$'),
    vessel_id            UUID             NOT NULL REFERENCES vessels(id) ON DELETE RESTRICT,
    owner_id             UUID             NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    species_code         VARCHAR(32)      NOT NULL REFERENCES species_reference(code),
    weight_kg            NUMERIC(10,2)    NOT NULL CHECK (weight_kg > 0 AND weight_kg <= 50000),
    preservation_mode    VARCHAR(16)      NOT NULL CHECK (preservation_mode IN ('FRAIS', 'SURGELE')),
    capture_position     GEOGRAPHY(Point, 4326) NOT NULL,
    capture_lat          DOUBLE PRECISION NOT NULL CHECK (capture_lat BETWEEN -90 AND 90),
    capture_lon          DOUBLE PRECISION NOT NULL CHECK (capture_lon BETWEEN -180 AND 180),
    capture_zone_label   VARCHAR(120)     NOT NULL,
    captured_at          TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    current_status       VARCHAR(24)      NOT NULL DEFAULT 'CAPTURE' CHECK (
                             current_status IN (
                                 'CAPTURE', 'DEBARQUE', 'EN_TRANSPORT',
                                 'EN_CHAMBRE_FROIDE', 'EN_VENTE', 'NON_CONFORME'
                             )
                         ),
    cold_chain_status    VARCHAR(16)      NOT NULL DEFAULT 'CONFORME' CHECK (
                             cold_chain_status IN ('CONFORME', 'BREACHED')
                         ),
    photo_media_id       UUID             REFERENCES media_assets(id) ON DELETE SET NULL,
    certificate_media_id UUID             REFERENCES media_assets(id) ON DELETE SET NULL,
    landing_site_code    VARCHAR(32)      REFERENCES landing_sites(code),
    version              INTEGER          NOT NULL DEFAULT 1,
    created_at           TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fish_lots_owner   ON fish_lots (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fish_lots_status  ON fish_lots (current_status, cold_chain_status);
CREATE INDEX IF NOT EXISTS idx_fish_lots_gist    ON fish_lots USING GIST (capture_position);

-- [APPEND-ONLY #2] Journal immuable des transitions de traçabilité (RM-07, RM-09)
CREATE TABLE IF NOT EXISTS traceability_events (
    id              UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id          UUID             NOT NULL REFERENCES fish_lots(id) ON DELETE RESTRICT,
    lot_code        VARCHAR(24)      NOT NULL,
    from_status     VARCHAR(24)      CHECK (
                        from_status IS NULL OR from_status IN (
                            'CAPTURE', 'DEBARQUE', 'EN_TRANSPORT',
                            'EN_CHAMBRE_FROIDE', 'EN_VENTE', 'NON_CONFORME'
                        )
                    ),
    to_status       VARCHAR(24)      NOT NULL CHECK (
                        to_status IN (
                            'CAPTURE', 'DEBARQUE', 'EN_TRANSPORT',
                            'EN_CHAMBRE_FROIDE', 'EN_VENTE', 'NON_CONFORME'
                        )
                    ),
    actor_id        UUID             NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    actor_role      VARCHAR(32)      NOT NULL,
    location_label  VARCHAR(160)     NOT NULL DEFAULT '',
    position        GEOGRAPHY(Point, 4326),
    notes           TEXT             NOT NULL DEFAULT '',
    occurred_at     TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trace_events_lot_time  ON traceability_events (lot_id, occurred_at ASC);
CREATE INDEX IF NOT EXISTS idx_trace_events_code_time ON traceability_events (lot_code, occurred_at ASC);

DROP TRIGGER IF EXISTS trg_immutable_traceability_events ON traceability_events;
CREATE TRIGGER trg_immutable_traceability_events
    BEFORE UPDATE OR DELETE ON traceability_events
    FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_immutable_truncate_traceability_events ON traceability_events;
CREATE TRIGGER trg_immutable_truncate_traceability_events
    BEFORE TRUNCATE ON traceability_events
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_immutable_mutation();

-- [APPEND-ONLY #3] Relevés thermiques immuables chaîne du froid (RM-08, RM-09)
CREATE TABLE IF NOT EXISTS cold_chain_readings (
    id                  UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id              UUID          NOT NULL REFERENCES fish_lots(id) ON DELETE RESTRICT,
    lot_code            VARCHAR(24)   NOT NULL,
    device_id           VARCHAR(64)   REFERENCES iot_devices(device_id) ON DELETE RESTRICT,
    recorded_by_user_id UUID          REFERENCES users(id) ON DELETE RESTRICT,
    source_type         VARCHAR(24)   NOT NULL CHECK (
                            source_type IN ('IOT_HTTP', 'IOT_MQTT', 'MANUAL_INSPECTOR')
                        ),
    temperature_c       NUMERIC(5,2)  NOT NULL CHECK (temperature_c >= -60.0 AND temperature_c <= 80.0),
    threshold_c         NUMERIC(5,2)  NOT NULL,
    is_breach           BOOLEAN       NOT NULL,
    is_buffered         BOOLEAN       NOT NULL DEFAULT FALSE,
    location_label      VARCHAR(160)  NOT NULL DEFAULT '',
    recorded_at         TIMESTAMPTZ   NOT NULL,
    received_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_cold_chain_actor CHECK (
        device_id IS NOT NULL OR recorded_by_user_id IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_cold_chain_lot_time  ON cold_chain_readings (lot_id, recorded_at ASC);
CREATE INDEX IF NOT EXISTS idx_cold_chain_code_brch ON cold_chain_readings (lot_code, is_breach);

DROP TRIGGER IF EXISTS trg_immutable_cold_chain_readings ON cold_chain_readings;
CREATE TRIGGER trg_immutable_cold_chain_readings
    BEFORE UPDATE OR DELETE ON cold_chain_readings
    FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_immutable_truncate_cold_chain_readings ON cold_chain_readings;
CREATE TRIGGER trg_immutable_truncate_cold_chain_readings
    BEFORE TRUNCATE ON cold_chain_readings
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_immutable_mutation();

-- -----------------------------------------------------------------------------
-- 11. Marché Halieutique & Cache Océanographique (RM-12, RM-13)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS market_prices (
    id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    species_code      VARCHAR(32)   NOT NULL REFERENCES species_reference(code),
    landing_site_code VARCHAR(32)   NOT NULL REFERENCES landing_sites(code),
    price_fcfa_kg     INTEGER       NOT NULL CHECK (price_fcfa_kg > 0 AND price_fcfa_kg <= 100000),
    volume_kg         NUMERIC(10,2) CHECK (volume_kg IS NULL OR volume_kg > 0),
    demand_signal     NUMERIC(5,2)  CHECK (demand_signal IS NULL OR (demand_signal >= 0 AND demand_signal <= 100)),
    observed_date     DATE          NOT NULL,
    recorded_by       UUID          NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_market_prices_series
    ON market_prices (species_code, landing_site_code, observed_date DESC);

CREATE TABLE IF NOT EXISTS ocean_conditions_cache (
    cell_key            VARCHAR(64)      PRIMARY KEY,
    latitude            DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude           DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    sst_c               NUMERIC(5,2)     NOT NULL,
    chlorophyll_mg_m3   NUMERIC(6,3)     NOT NULL CHECK (chlorophyll_mg_m3 >= 0),
    current_speed_ms    NUMERIC(5,3)     NOT NULL CHECK (current_speed_ms >= 0),
    current_dir_deg     NUMERIC(5,2)     NOT NULL CHECK (current_dir_deg >= 0 AND current_dir_deg <= 360),
    wave_height_m       NUMERIC(5,2)     NOT NULL CHECK (wave_height_m >= 0),
    wave_period_s       NUMERIC(5,2)     NOT NULL CHECK (wave_period_s >= 0),
    data_source         VARCHAR(16)      NOT NULL CHECK (data_source IN ('live', 'fallback')),
    observed_at         TIMESTAMPTZ      NOT NULL,
    expires_at          TIMESTAMPTZ      NOT NULL,
    created_at          TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ocean_cache_expires ON ocean_conditions_cache (expires_at);

-- -----------------------------------------------------------------------------
-- 12. [APPEND-ONLY #4] Journal d'Audit Global Immuable (RM-03, RM-09)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id    UUID,
    actor_role  VARCHAR(32)  NOT NULL CHECK (
                    actor_role IN (
                        'ADMIN', 'AUTORITE_MARITIME', 'PECHEUR',
                        'INSPECTEUR_HALIEUTIQUE', 'OPERATEUR_IOT', 'VISITEUR', 'SYSTEM'
                    )
                ),
    action      VARCHAR(80)  NOT NULL,
    entity_type VARCHAR(64)  NOT NULL,
    entity_id   VARCHAR(128) NOT NULL DEFAULT '',
    http_method VARCHAR(10),
    http_path   VARCHAR(255),
    status_code INTEGER,
    ip_address  VARCHAR(64),
    metadata    JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor   ON audit_logs (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity  ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action  ON audit_logs (action, created_at DESC);

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_immutable_truncate_audit_logs ON audit_logs;
CREATE TRIGGER trg_immutable_truncate_audit_logs
    BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_immutable_mutation();

-- =============================================================================
-- 13. Référentiel Réglementaire Idempotent Sénégal (Gate G1 Q02, Q06)
-- =============================================================================

-- 13.1 Six espèces halieutiques sénégalaises
INSERT INTO species_reference
    (code, common_name_fr, local_name_wolof, scientific_name, sst_min_c, sst_opt_c, sst_max_c, chl_opt_mg_m3, max_current_ms, depth_zone, base_price_fcfa)
VALUES
    ('SARDINELLE',    'Sardinelle ronde', 'Yaboy',         'Sardinella aurita',        17.0, 21.0, 26.0, 2.50, 0.80, 'COTIER',          800),
    ('THIOF',         'Mérou blanc',      'Thiof',         'Epinephelus aeneus',       18.0, 22.5, 27.5, 1.40, 0.60, 'PLATEAU',        5500),
    ('DORADE',        'Dorade rose',      'Pageot/Dorade', 'Pagellus bellottii',       18.5, 23.0, 28.0, 1.60, 0.65, 'PLATEAU',        3200),
    ('THON_ALBACORE', 'Thon albacore',    'Thon',          'Thunnus albacares',        21.0, 25.5, 29.5, 0.90, 1.20, 'PELAGIQUE_LARGE',4200),
    ('POULPE',        'Poulpe commun',    'Yeur',          'Octopus vulgaris',         17.5, 21.5, 26.5, 1.80, 0.50, 'COTIER',         3800),
    ('CREVETTE',      'Crevette côtière', 'Sipa-sipa',     'Penaeus notialis',         20.0, 24.5, 29.0, 2.10, 0.45, 'COTIER',         6500)
ON CONFLICT (code) DO NOTHING;

-- 13.2 Sept débarcadères officiels du Sénégal
INSERT INTO landing_sites (code, name, region, latitude, longitude, location)
VALUES
    ('SOUMBEDIOUNE',  'Soumbédioune',  'Dakar',       14.6775, -17.4545, ST_SetSRID(ST_MakePoint(-17.4545, 14.6775), 4326)::geography),
    ('HANN',          'Hann',          'Dakar',       14.7210, -17.4250, ST_SetSRID(ST_MakePoint(-17.4250, 14.7210), 4326)::geography),
    ('KAYAR',         'Kayar',         'Thiès',       14.9189, -17.1197, ST_SetSRID(ST_MakePoint(-17.1197, 14.9189), 4326)::geography),
    ('MBOUR',         'Mbour',         'Thiès',       14.4167, -16.9667, ST_SetSRID(ST_MakePoint(-16.9667, 14.4167), 4326)::geography),
    ('JOAL_FADIOUTH', 'Joal-Fadiouth', 'Thiès',       14.1667, -16.8333, ST_SetSRID(ST_MakePoint(-16.8333, 14.1667), 4326)::geography),
    ('SAINT_LOUIS',   'Saint-Louis',   'Saint-Louis', 16.0179, -16.4896, ST_SetSRID(ST_MakePoint(-16.4896, 16.0179), 4326)::geography),
    ('KAFOUNTINE',    'Kafountine',    'Ziguinchor',  12.9333, -16.7500, ST_SetSRID(ST_MakePoint(-16.7500, 12.9333), 4326)::geography)
ON CONFLICT (code) DO NOTHING;

-- 13.3 Seuils métier administrables par défaut (Gate G1 Q06)
INSERT INTO config_thresholds (key, value_numeric, unit, min_allowed, max_allowed, description)
VALUES
    ('cold_chain_fresh_max_c',     4.000, 'C',    0.000,  10.000, 'Température maximale conforme pour un lot FRAIS'),
    ('cold_chain_frozen_max_c',  -18.000, 'C',  -30.000, -10.000, 'Température maximale conforme pour un lot SURGELE'),
    ('wave_caution_m',             2.000, 'm',    0.800,   4.000, 'Seuil de vigilance houle marine'),
    ('wave_danger_m',              2.500, 'm',    1.000,   6.000, 'Seuil critique houle dangereuse (alerte sécurité mer)'),
    ('beacon_silence_safety_min', 30.000, 'min',  5.000, 240.000, 'Durée de silence balise en mer déclenchant SILENCE_BALISE'),
    ('dark_vessel_silence_min',   45.000, 'min', 10.000, 360.000, 'Durée de silence balise suspecte déclenchant DARK_VESSEL INN'),
    ('drift_max_knots',            1.500, 'kt',   0.200,   5.000, 'Vitesse maximale caractérisant une dérive en mer'),
    ('drift_min_duration_min',    20.000, 'min',  5.000, 180.000, 'Durée minimale de dérive avant alerte DERIVE'),
    ('sudden_stop_drop_pct',      80.000, '%',   50.000,  99.000, 'Chute de vitesse minimale (%) pour ARRET_BRUTAL'),
    ('sudden_stop_min_min',       15.000, 'min',  5.000, 120.000, 'Maintien minimal sous 1 kt au large pour ARRET_BRUTAL'),
    ('spoofing_max_knots',        45.000, 'kt',  20.000, 100.000, 'Vitesse géodésique physiquement impossible (GPS_SPOOFING)'),
    ('loitering_max_knots',        2.000, 'kt',   0.200,   5.000, 'Vitesse maximale de stationnement suspect'),
    ('loitering_min_duration_min',30.000, 'min',  5.000, 240.000, 'Durée minimale de stationnement rapproché hors port'),
    ('loitering_max_distance_m', 500.000, 'm',   50.000,3000.000, 'Distance inter-navires maximale pour transbordement suspect'),
    ('artisanal_band_nm',          6.000, 'NM',   3.000,  12.000, 'Largeur réglementaire de la bande côtière artisanale')
ON CONFLICT (key) DO NOTHING;

-- 13.4 Polygones PostGIS : 5 AMP du Sénégal + Bande Côtière Artisanale 6 NM
INSERT INTO protected_zones (code, name, zone_type, geom, prohibited_vessel_types, description)
VALUES
    (
        'AMP_SAINT_LOUIS',
        'Aire Marine Protégée de Saint-Louis',
        'AMP',
        ST_GeomFromText('MULTIPOLYGON(((-16.62 15.80, -16.51 15.80, -16.51 15.98, -16.62 15.98, -16.62 15.80)))', 4326),
        ARRAY['PIROGUE', 'CHALUTIER'],
        'AMP côtière au large de la Langue de Barbarie (Saint-Louis)'
    ),
    (
        'AMP_KAYAR',
        'Aire Marine Protégée de Kayar',
        'AMP',
        ST_GeomFromText('MULTIPOLYGON(((-17.24 14.88, -17.13 14.88, -17.13 15.00, -17.24 15.00, -17.24 14.88)))', 4326),
        ARRAY['PIROGUE', 'CHALUTIER'],
        'AMP de la fosse de Kayar — zone de frai et nurserie'
    ),
    (
        'AMP_JOAL_FADIOUTH',
        'Aire Marine Protégée de Joal-Fadiouth',
        'AMP',
        ST_GeomFromText('MULTIPOLYGON(((-16.95 14.08, -16.82 14.08, -16.82 14.22, -16.95 14.22, -16.95 14.08)))', 4326),
        ARRAY['PIROGUE', 'CHALUTIER'],
        'AMP de Joal-Fadiouth — herbiers marins et mangroves'
    ),
    (
        'AMP_BAMBOUNG',
        'Aire Marine Protégée de Bamboung',
        'AMP',
        ST_GeomFromText('MULTIPOLYGON(((-16.62 13.78, -16.50 13.78, -16.50 13.88, -16.62 13.88, -16.62 13.78)))', 4326),
        ARRAY['PIROGUE', 'CHALUTIER'],
        'AMP communautaire du bolong de Bamboung (Sine-Saloum)'
    ),
    (
        'AMP_ABENE',
        'Aire Marine Protégée d''Abéné',
        'AMP',
        ST_GeomFromText('MULTIPOLYGON(((-16.88 12.96, -16.74 12.96, -16.74 13.08, -16.88 13.08, -16.88 12.96)))', 4326),
        ARRAY['PIROGUE', 'CHALUTIER'],
        'AMP d''Abéné en Basse-Casamance'
    ),
    (
        'BANDE_6NM',
        'Bande Côtière Artisanale des 6 Milles Nautiques',
        'BAND_6NM',
        ST_GeomFromText(
            'MULTIPOLYGON(((-16.48 16.05, -16.58 15.50, -17.10 14.92, -17.46 14.72, -17.44 14.65, -17.08 14.48, -16.96 14.40, -16.83 14.16, -16.72 13.70, -16.74 13.00, -16.74 12.35, -16.85 12.35, -16.85 13.00, -16.83 13.70, -16.94 14.16, -17.07 14.40, -17.19 14.48, -17.55 14.65, -17.57 14.72, -17.21 14.92, -16.69 15.50, -16.59 16.05, -16.48 16.05)))',
            4326
        ),
        ARRAY['CHALUTIER'],
        'Zone côtière réservée exclusivement à la pêche artisanale (interdite aux chalutiers industriels)'
    )
ON CONFLICT (code) DO NOTHING;

COMMIT;
