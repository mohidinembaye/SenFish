export interface OceanConditions {
  sst_c: number;
  chlorophyll_mg_m3: number;
  current_speed_ms: number;
  current_dir_deg: number;
  wave_height_m: number;
  wave_period_s: number;
  data_source: 'live' | 'cache' | 'fallback';
  observed_at: string;
}

export interface IOceanConditionProvider {
  getConditions(lat: number, lon: number): Promise<OceanConditions>;
}

/**
 * Fallback climatologique déterministe pour la ZEE sénégalaise (RM-13).
 * Aucun appel réseau bloquant en CI / mode dégradé.
 */
export class DeterministicOceanAdapter implements IOceanConditionProvider {
  public async getConditions(lat: number, lon: number): Promise<OceanConditions> {
    const month = new Date().getUTCMonth() + 1;
    const isUpwelling = month >= 11 || month <= 5;
    const latFactor = Math.max(0, Math.min(1, (lat - 12.3) / 4.0));
    const sst = isUpwelling ? 20.5 - latFactor * 2.5 : 27.5 - latFactor * 1.5;
    const chl = isUpwelling ? 2.6 - (1 - latFactor) * 0.9 : 0.8 + latFactor * 0.4;
    const wave = 1.2 + Math.abs(Math.sin(lon * 2.3)) * 0.4; // 1.2..1.6m (SAFE par défaut)
    return {
      sst_c: Number(sst.toFixed(2)),
      chlorophyll_mg_m3: Number(chl.toFixed(2)),
      current_speed_ms: isUpwelling ? 0.45 : 0.25,
      current_dir_deg: isUpwelling ? 195 : 15,
      wave_height_m: Number(wave.toFixed(2)),
      wave_period_s: 10.5,
      data_source: 'fallback',
      observed_at: new Date().toISOString(),
    };
  }
}
