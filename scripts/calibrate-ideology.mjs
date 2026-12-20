import fs from 'node:fs';
import vm from 'node:vm';
import {gzipSync} from 'node:zlib';

const IDEOLOGY_POPULATION_2028 = {
    activist_left:               0.069,
    mainstream_liberal:          0.109,
    outsider_leftist:            0.119,
    pragmatic_moderate:          0.178,
    unaligned_center:            0.089,
    compassionate_conservative:  0.109,
    populist_right:              0.119,
    religious_right:             0.119,
    america_first_conservative:  0.089
};

const root = new URL('../', import.meta.url);
const demographicFile = new URL('counties/demographics.v2.json', root);
const payload = JSON.parse(fs.readFileSync(demographicFile, 'utf8'));
const historical = vm.runInNewContext(
    fs.readFileSync(new URL('js/countyFactionsData.js', root), 'utf8') + '\nCOUNTY_FACTIONS_DATA'
);
const ids = Object.keys(IDEOLOGY_POPULATION_2028);
const targets = Object.values(IDEOLOGY_POPULATION_2028);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const centered = (value, typical, spread) => clamp(((value ?? typical) - typical) / spread, -2, 2);

function countyPrior(county, history) {
    const {v, ig, context = {}} = county;
    const twoParty = (v.D || 0) + (v.R || 0);
    const lean = twoParty ? clamp(((v.D || 0) - (v.R || 0)) / twoParty, -0.85, 0.85) : 0;
    const rural = (ig.rural ?? 25) / 100;
    const education = centered(ig.college, 30, 20);
    const income = centered(context.medianIncome, 70000, 45000);
    const faith = centered(ig.evangelical, 22, 24);
    const secular = centered(ig.secular, 42, 27);
    const union = centered(ig.union, 7, 8);
    const manufacturing = centered(context.industryShares?.manufacturing, 10, 14);
    const progressiveHistory = (history?.progShare ?? 0.40) - 0.40;
    const magaHistory = (history?.magaShare ?? 0.52) - 0.52;
    const competitiveness = 1 - Math.abs(lean);
    const suburban = ig.rural > 4 && ig.rural < 40 && county.t !== 'Rural/Small Town' ? 1 : 0;

    // Each prior uses multiple local signals. The fit adjusts national prevalence
    // without flattening the relative odds implied by these county differences.
    const signals = {
        activist_left: 1.85 * lean + 0.55 * (1 - rural) + 0.23 * union + 0.22 * secular + 1.1 * progressiveHistory,
        mainstream_liberal: 1.40 * lean + 0.40 * education + 0.36 * (1 - rural) + 0.18 * income - 0.55 * progressiveHistory,
        outsider_leftist: 1.55 * lean + 0.42 * secular + 0.20 * education - 0.27 * income + 1.65 * progressiveHistory,
        pragmatic_moderate: 0.45 * lean + 0.52 * competitiveness + 0.20 * education + 0.24 * suburban - 0.70 * progressiveHistory,
        unaligned_center: 0.95 * competitiveness + 0.29 * suburban + 0.12 * secular,
        compassionate_conservative: -0.95 * lean + 0.38 * education + 0.46 * income + 0.40 * suburban - 1.10 * magaHistory,
        populist_right: -1.50 * lean + 0.65 * rural + 0.42 * manufacturing - 0.35 * education - 0.30 * income + 0.55 * magaHistory,
        religious_right: -1.15 * lean + 0.72 * faith - 0.38 * secular + 0.32 * rural,
        america_first_conservative: -1.82 * lean + 0.35 * rural + 1.45 * magaHistory - 0.13 * education
    };
    return ids.map((id, i) => targets[i] * Math.exp(signals[id]));
}

const counties = Object.values(payload.counties);
const residents = counties.reduce((n, county) => n + county.p, 0);
const priors = counties.map(county => countyPrior(county, historical[county.fips]));
const adjustments = targets.map(() => 1);

// Iterative proportional fitting enforces the resident-weighted national
// targets while keeping each county's factions on a single 100% scale.
function fitCounty(prior) {
    const adjusted = prior.map((weight, i) => weight * adjustments[i]);
    const total = adjusted.reduce((sum, weight) => sum + weight, 0);
    return adjusted.map(weight => weight / total);
}
for (let step = 0; step < 200; step++) {
    const national = targets.map(() => 0);
    for (let i = 0; i < counties.length; i++) {
        fitCounty(priors[i]).forEach((share, j) => { national[j] += share * counties[i].p / residents; });
    }
    if (national.every((share, i) => Math.abs(share - targets[i]) < 1e-12)) break;
    if (step === 199) throw new Error('County ideology fit did not converge');
    national.forEach((share, i) => { adjustments[i] *= targets[i] / share; });
}
counties.forEach((county, i) => {
    const shares = fitCounty(priors[i]);
    // Largest remainder rounding preserves exactly 100% at six decimal places.
    const scaled = shares.map(share => share * 100_000_000);
    const units = scaled.map(Math.floor);
    const remainder = 100_000_000 - units.reduce((sum, amount) => sum + amount, 0);
    const order = ids.map((_, j) => j).sort((a,b) => (scaled[b] - units[b]) - (scaled[a] - units[a]));
    order.slice(0, remainder).forEach(j => { units[j]++; });
    ids.forEach((id, j) => { county.ig[id] = units[j] / 1_000_000; });
});

payload.compositionSchema.fields.factionAlignment = {
    universe: 'resident population',
    measure: 'Nine mutually exclusive modeled faction shares. Each county sums to 100%.',
    source: '2028 scenario targets calibrated using county electoral lean, settlement patterns, education, income, employment, legacy religion and union inputs, and historical primary affinities.',
    nationalTargets: IDEOLOGY_POPULATION_2028
};
const encoded = Buffer.from(JSON.stringify(payload));
fs.writeFileSync(demographicFile, encoded);
fs.writeFileSync(new URL('counties/demographics.v2.json.gz', root), gzipSync(encoded));

