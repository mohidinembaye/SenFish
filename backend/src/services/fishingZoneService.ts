import {
  SENEGAL_REGIONS,
  type IOceanConditionProvider,
} from '../adapters/oceanAdapter.js';
import { Errors } from '../domain/errors.js';
import {
  toLandingSiteDto,
  toSpeciesDto,
  type LandingSiteDto,
  type SpeciesDto,
} from '../domain/types.js';
import {
  buildRankedHsiForecasts,
  classifySeaSafety,
  SENEGAL_FISHING_ZONES,
  type HsiZoneForecast,
  type SeaSafetyStatus,
} from '../ml/hsiModel.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';

export interface OceanConditionsResponse {
  region: string | null;
  latitude: number;
  longitude: number;
  sst_c: number;
  chlorophyll_mg_m3: number;
  current_speed_ms: number;
  current_dir_deg: number;
  wave_height_m: number;
  wave_period_s: number;
  sea_safety_status: SeaSafetyStatus;
  data_source: 'live' | 'cache' | 'fallback';
  observed_at: string;
}

export interface FishingZoneForecastResponse {
  species: SpeciesDto;
  region: string | null;
  data_source: 'live' | 'cache' | 'fallback';
  observed_at: string;
  zones: HsiZoneForecast[];
}

export class FishingZoneService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly oceanProvider: IOceanConditionProvider,
  ) {}

  public async listSpecies(): Promise<SpeciesDto[]> {
    const items = await this.repos.listSpecies();
    return items.map(toSpeciesDto);
  }

  public async listLandingSites(): Promise<LandingSiteDto[]> {
    const items = await this.repos.listLandingSites();
    return items.map(toLandingSiteDto);
  }

  public async getOceanConditions(params: {
    lat?: number;
    lon?: number;
    region?: string;
  }): Promise<OceanConditionsResponse> {
    let lat: number;
    let lon: number;
    let regionCode: string | null = null;

    if (params.region !== undefined && params.region.trim() !== '') {
      const code = params.region.trim().toUpperCase();
      const region = SENEGAL_REGIONS[code];
      if (!region) {
        throw Errors.badRequest(
          'INVALID_REGION',
          `Région océanographique inconnue : "${params.region}".`,
          { allowed_regions: Object.keys(SENEGAL_REGIONS) },
        );
      }
      lat = region.latitude;
      lon = region.longitude;
      regionCode = region.code;
    } else if (params.lat !== undefined && params.lon !== undefined) {
      if (!Number.isFinite(params.lat) || params.lat < -90 || params.lat > 90) {
        throw Errors.badRequest('INVALID_LATITUDE', 'Latitude invalide (attendue entre -90 et 90).');
      }
      if (!Number.isFinite(params.lon) || params.lon < -180 || params.lon > 180) {
        throw Errors.badRequest('INVALID_LONGITUDE', 'Longitude invalide (attendue entre -180 et 180).');
      }
      lat = params.lat;
      lon = params.lon;
    } else {
      const dakar = SENEGAL_REGIONS.DAKAR!;
      lat = dakar.latitude;
      lon = dakar.longitude;
      regionCode = dakar.code;
    }

    const [conditions, thresholds] = await Promise.all([
      this.oceanProvider.getConditions(lat, lon),
      this.repos.getThresholds(),
    ]);

    return {
      region: regionCode,
      latitude: lat,
      longitude: lon,
      ...conditions,
      sea_safety_status: classifySeaSafety(
        conditions.wave_height_m,
        thresholds.wave_caution_m,
        thresholds.wave_danger_m,
      ),
    };
  }

  public async getFishingZoneForecast(params: {
    speciesCode?: string;
    region?: string;
  }): Promise<FishingZoneForecastResponse> {
    if (!params.speciesCode || params.speciesCode.trim() === '') {
      throw Errors.badRequest(
        'SPECIES_REQUIRED',
        'Le paramètre de requête "species" est obligatoire.',
      );
    }

    const species = await this.repos.findSpeciesByCode(params.speciesCode.trim().toUpperCase());
    if (!species) {
      throw Errors.badRequest(
        'INVALID_SPECIES',
        `Espèce halieutique inconnue : "${params.speciesCode}".`,
      );
    }

    let regionFilter: string | null = null;
    if (params.region !== undefined && params.region.trim() !== '') {
      const code = params.region.trim().toUpperCase();
      if (!SENEGAL_REGIONS[code]) {
        throw Errors.badRequest(
          'INVALID_REGION',
          `Région océanographique inconnue : "${params.region}".`,
          { allowed_regions: Object.keys(SENEGAL_REGIONS) },
        );
      }
      regionFilter = code;
    }

    const targetCells = regionFilter
      ? SENEGAL_FISHING_ZONES.filter((c) => c.region === regionFilter)
      : [...SENEGAL_FISHING_ZONES];

    const [thresholds, protectedZones, entries] = await Promise.all([
      this.repos.getThresholds(),
      this.repos.listProtectedZones(true),
      Promise.all(
        targetCells.map(async (cell) => ({
          cell,
          conditions: await this.oceanProvider.getConditions(cell.latitude, cell.longitude),
        })),
      ),
    ]);

    const ranked = buildRankedHsiForecasts(species, entries, protectedZones, thresholds);
    const dataSource = ranked[0]?.data_source ?? 'fallback';
    const observedAt = ranked[0]?.observed_at ?? new Date().toISOString();

    return {
      species: toSpeciesDto(species),
      region: regionFilter,
      data_source: dataSource,
      observed_at: observedAt,
      zones: ranked,
    };
  }
}
