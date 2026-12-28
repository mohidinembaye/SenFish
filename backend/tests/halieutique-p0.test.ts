import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCurrentSpeedToMs } from '../src/adapters/oceanAdapter.js';
import { SENEGAL_CONSERVATION_ADVISORIES } from '../src/ml/hsiModel.js';

describe('Correctifs P0 Expertise Halieutique Sénégal', () => {
  it('convertit proprement la vitesse du courant marin km/h, nœuds et mph vers m/s', () => {
    assert.equal(normalizeCurrentSpeedToMs(3.6, 'km/h'), 1);
    assert.equal(normalizeCurrentSpeedToMs(1.8, 'kmh'), 0.5);
    assert.equal(normalizeCurrentSpeedToMs(0.45, 'm/s'), 0.45);
    assert.equal(normalizeCurrentSpeedToMs(2, 'kn'), 1.029);
    assert.equal(normalizeCurrentSpeedToMs(50, 'km/h'), 5); // borné à 5 m/s
    assert.equal(normalizeCurrentSpeedToMs(-2, 'km/h'), 0); // jamais négatif
  });

  it('documente la conservation critique du Thiof (taille minimale & repos biologique)', () => {
    const thiof = SENEGAL_CONSERVATION_ADVISORIES.THIOF;
    assert.ok(thiof, 'Le conseil Thiof doit exister');
    assert.equal(thiof.status, 'CRITIQUE');
    assert.equal(thiof.min_size_cm, 30);
    assert.deepEqual(thiof.biological_rest_months, [7, 8, 9]);
    assert.ok(thiof.warning_fr && thiof.warning_fr.includes('30 cm'));

    const dorade = SENEGAL_CONSERVATION_ADVISORIES.DORADE;
    assert.equal(dorade.status, 'STABLE');
    assert.equal(dorade.warning_fr, null);
  });
});
