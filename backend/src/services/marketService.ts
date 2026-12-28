import { Errors } from '../domain/errors.js';
import {
  toMarketPriceDto,
  toSpeciesDto,
  type AuthenticatedUser,
  type MarketPriceDto,
  type SpeciesDto,
} from '../domain/types.js';
import {
  forecastPricesHoltWinters,
  type PriceForecastResult,
} from '../ml/priceForecaster.js';
import type { IRepositoryRegistry } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';

export interface MarketComparisonItem {
  landing_site_code: string;
  landing_site_name: string;
  region: string;
  latest_price_fcfa_kg: number | null;
  observed_date: string | null;
  volume_kg: number | null;
  delta_fcfa: number | null;
  delta_pct: number | null;
  has_data: boolean;
}

export interface MarketCompareResponse {
  species: SpeciesDto;
  national_avg_fcfa: number | null;
  sites_with_data: number;
  recommended_site: {
    landing_site_code: string;
    landing_site_name: string;
    region: string;
    price_fcfa_kg: number;
  } | null;
  sites: MarketComparisonItem[];
}

export interface MarketForecastResponse extends PriceForecastResult {
  species: SpeciesDto;
  landing_site: {
    code: string;
    name: string;
    region: string;
  };
}

export interface AuditRequestMeta {
  method: string;
  path: string;
  ip: string | null;
}

export class MarketService {
  constructor(
    private readonly repos: IRepositoryRegistry,
    private readonly auditService: AuditService,
  ) {}

  public async recordPrice(
    actor: AuthenticatedUser,
    input: {
      species_code: string;
      landing_site_code: string;
      price_fcfa_kg: number;
      volume_kg?: number | null;
      demand_signal?: number | null;
      observed_date: string;
    },
    ctx: AuditRequestMeta,
  ): Promise<MarketPriceDto> {
    const species = await this.repos.findSpeciesByCode(input.species_code);
    if (!species) {
      throw Errors.badRequest(
        'INVALID_SPECIES',
        `Espèce halieutique inconnue : "${input.species_code}".`,
      );
    }

    const site = await this.repos.findLandingSiteByCode(input.landing_site_code);
    if (!site) {
      throw Errors.badRequest(
        'INVALID_LANDING_SITE',
        `Débarcadère inconnu : "${input.landing_site_code}".`,
      );
    }

    const created = await this.repos.createMarketPrice({
      speciesCode: species.code,
      landingSiteCode: site.code,
      priceFcfaKg: input.price_fcfa_kg,
      volumeKg: input.volume_kg ?? null,
      demandSignal: input.demand_signal ?? null,
      observedDate: input.observed_date,
      recordedBy: actor.id,
    });

    await this.auditService.record({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'MARKET_PRICE_RECORDED',
      entityType: 'market_price',
      entityId: created.id,
      httpMethod: ctx.method,
      httpPath: ctx.path,
      statusCode: 201,
      ipAddress: ctx.ip,
      metadata: {
        species_code: species.code,
        landing_site_code: site.code,
        price_fcfa_kg: created.priceFcfaKg,
        observed_date: created.observedDate,
      },
    });

    return toMarketPriceDto(created);
  }

  public async comparePrices(speciesCode?: string): Promise<MarketCompareResponse> {
    if (!speciesCode || speciesCode.trim() === '') {
      throw Errors.badRequest('SPECIES_REQUIRED', 'Le paramètre "species" est obligatoire.');
    }
    const species = await this.repos.findSpeciesByCode(speciesCode.trim().toUpperCase());
    if (!species) {
      throw Errors.badRequest('INVALID_SPECIES', `Espèce halieutique inconnue : "${speciesCode}".`);
    }

    const [sites, allPrices] = await Promise.all([
      this.repos.listLandingSites(),
      this.repos.listMarketPrices({ speciesCode: species.code }),
    ]);

    const latestBySite = new Map<string, (typeof allPrices)[number]>();
    for (const p of allPrices) {
      // allPrices est déjà trié par observed_date ASC, created_at ASC
      latestBySite.set(p.landingSiteCode, p);
    }

    const activePrices = sites
      .map((s) => latestBySite.get(s.code))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    const nationalAvg =
      activePrices.length > 0
        ? Math.round(activePrices.reduce((sum, p) => sum + p.priceFcfaKg, 0) / activePrices.length)
        : null;

    let bestSite: MarketCompareResponse['recommended_site'] = null;

    const comparisonSites: MarketComparisonItem[] = sites.map((site) => {
      const latest = latestBySite.get(site.code);
      if (!latest || nationalAvg === null) {
        return {
          landing_site_code: site.code,
          landing_site_name: site.name,
          region: site.region,
          latest_price_fcfa_kg: latest?.priceFcfaKg ?? null,
          observed_date: latest?.observedDate ?? null,
          volume_kg: latest?.volumeKg ?? null,
          delta_fcfa: null,
          delta_pct: null,
          has_data: Boolean(latest),
        };
      }

      const deltaFcfa = latest.priceFcfaKg - nationalAvg;
      const deltaPct = nationalAvg > 0 ? Number(((deltaFcfa / nationalAvg) * 100).toFixed(2)) : 0;

      if (!bestSite || latest.priceFcfaKg > bestSite.price_fcfa_kg) {
        bestSite = {
          landing_site_code: site.code,
          landing_site_name: site.name,
          region: site.region,
          price_fcfa_kg: latest.priceFcfaKg,
        };
      }

      return {
        landing_site_code: site.code,
        landing_site_name: site.name,
        region: site.region,
        latest_price_fcfa_kg: latest.priceFcfaKg,
        observed_date: latest.observedDate,
        volume_kg: latest.volumeKg,
        delta_fcfa: deltaFcfa,
        delta_pct: deltaPct,
        has_data: true,
      };
    });

    return {
      species: toSpeciesDto(species),
      national_avg_fcfa: nationalAvg,
      sites_with_data: activePrices.length,
      recommended_site: bestSite,
      sites: comparisonSites,
    };
  }

  public async forecastPrices(params: {
    speciesCode?: string;
    landingSiteCode?: string;
    horizonRaw?: string;
  }): Promise<MarketForecastResponse> {
    if (!params.speciesCode || params.speciesCode.trim() === '') {
      throw Errors.badRequest('SPECIES_REQUIRED', 'Le paramètre "species" est obligatoire.');
    }
    if (!params.landingSiteCode || params.landingSiteCode.trim() === '') {
      throw Errors.badRequest(
        'LANDING_SITE_REQUIRED',
        'Le paramètre "landing_site" est obligatoire.',
      );
    }

    const horizonNum = params.horizonRaw === undefined ? 7 : Number(params.horizonRaw);
    if (horizonNum !== 7 && horizonNum !== 14) {
      throw Errors.badRequest(
        'INVALID_HORIZON',
        'Le paramètre "horizon" doit valoir strictement 7 ou 14 jours.',
      );
    }

    const species = await this.repos.findSpeciesByCode(params.speciesCode.trim().toUpperCase());
    if (!species) {
      throw Errors.badRequest(
        'INVALID_SPECIES',
        `Espèce halieutique inconnue : "${params.speciesCode}".`,
      );
    }

    const site = await this.repos.findLandingSiteByCode(params.landingSiteCode.trim().toUpperCase());
    if (!site) {
      throw Errors.badRequest(
        'INVALID_LANDING_SITE',
        `Débarcadère inconnu : "${params.landingSiteCode}".`,
      );
    }

    const history = await this.repos.listMarketPrices({
      speciesCode: species.code,
      landingSiteCode: site.code,
    });

    const forecast = forecastPricesHoltWinters(
      history.map((p) => ({
        observed_date: p.observedDate,
        price_fcfa_kg: p.priceFcfaKg,
        volume_kg: p.volumeKg,
        demand_signal: p.demandSignal,
      })),
      horizonNum,
      species.basePriceFcfa,
    );

    return {
      species: toSpeciesDto(species),
      landing_site: {
        code: site.code,
        name: site.name,
        region: site.region,
      },
      ...forecast,
    };
  }
}
