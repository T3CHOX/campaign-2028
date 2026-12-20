import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const bytes = fs.readFileSync(path.join(root, 'counties/demographics.v2.json'));
const payload = JSON.parse(bytes.toString('utf8'));
const counties = Object.values(payload.counties || {});
const schema = payload.compositionSchema;

if (payload.schemaVersion !== 2) throw new Error('Unexpected demographics schema version');
if (counties.length !== 3143) throw new Error(`Expected 3143 county-equivalent records, got ${counties.length}`);
if (!schema || schema.version !== 1 || schema.unit !== 'percent') throw new Error('Missing composition schema metadata');
if (schema.fields?.union?.universe !== 'resident population') throw new Error('Union universe is not explicit');
const targets = schema.fields?.factionAlignment?.nationalTargets;
const factions = {
  activist_left: 0.069, mainstream_liberal: 0.109, outsider_leftist: 0.119,
  pragmatic_moderate: 0.178, unaligned_center: 0.089, compassionate_conservative: 0.109,
  populist_right: 0.119, religious_right: 0.119, america_first_conservative: 0.089
};
assert.deepEqual(targets, factions);
assert.ok(gunzipSync(fs.readFileSync(path.join(root, 'counties/demographics.v2.json.gz'))).equals(bytes));

const aliases = schema.legacyAliases;
const checks = [
  ['progressive', 'activist_left'],
  ['maga', 'america_first_conservative'],
  ['libertarian', 'unaligned_center'],
  ['centrist', 'pragmatic_moderate']
];
for (const county of counties) {
  const shares = Object.keys(factions).map(id => county.ig[id]);
  assert.ok(shares.every(value => Number.isFinite(value) && value > 0 && value < 100), county.fips);
  assert.ok(Math.abs(shares.reduce((sum, value) => sum + value, 0) - 100) < 1e-7, county.fips);
  for (const [legacy, faction] of checks) {
    if (aliases[legacy] !== faction) throw new Error(`Alias mismatch for ${legacy}`);
    if (!Number.isFinite(Number(county.ig?.[faction]))) throw new Error(`Missing faction value for ${county.fips}/${faction}`);
  }
}

const population = counties.reduce((sum, county) => sum + county.p, 0);
for (const [id, nationalShare] of Object.entries(factions)) {
  const actual = counties.reduce((sum, county) => sum + county.p * county.ig[id] / 100, 0) / population;
  assert.ok(Math.abs(actual - nationalShare) < 1e-8, id);
}
const { '55079': milwaukee, '55133': waukesha, '55103': richland, '55025': dane } = payload.counties;
assert.ok(milwaukee.ig.activist_left > waukesha.ig.activist_left + 5);
assert.ok(waukesha.ig.compassionate_conservative > milwaukee.ig.compassionate_conservative + 10);
assert.ok(richland.ig.populist_right > dane.ig.populist_right + 15);

console.log(`Demographic schema checks passed for ${counties.length} county-equivalent records.`);
