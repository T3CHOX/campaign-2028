# Primary model notes

The 2028 race is a scenario, not a forecast. The coefficients in this model are gameplay assumptions, not measured causal effects or verified 2028 polling.

## Historical returns

The county file is compiled from the available OpenElections-derived 2016–2024 primary returns. Those returns tell us how ballots were cast, not why: candidate strengths and weaknesses, resources, endorsements, turnout, ballot access, campaign suspension and home-state recognition are entangled. The compiler discounts home-state candidates and excludes votes recorded after suspension and contests after the race became effectively settled; it also excludes the effectively uncompetitive Democratic 2024 and Republican 2020 incumbent contests. These are imperfect heuristics, not corrections that recover a counterfactual election. Counties without matched data fall back to modeled faction baselines. The resulting county estimates are shrunk halfway toward national scenario baselines and given a smaller direct effect in candidate scoring, which reduces double counting with demographics and candidate traits. Some states and counties have limited or no competitive history in the source; no unique causal estimate is claimed for them.

The model cannot infer a historical candidate's county campaign spending or opponent-specific liabilities from aggregate vote totals. Improving that would require consistent county-level campaign activity, polling and individual-level data, and out-of-sample calibration. Raw source files must be present to regenerate the data with `node scripts/compile-factions-refined.mjs`.

## Endorsements

Relationships, ideological gates, competitive gaps, timing and effect magnitudes are scenario rules, not predictions of any real person's future endorsement. The Obama primary-neutrality rule is modeled on his approach to the 2016 and 2020 Democratic races; it is not a claim that he must remain neutral in 2028. Some organizations are modeled as waiting until June; their actual timing varies by cycle. The Planned Parenthood Action Fund can participate in a primary and is incompatible with sufficiently anti-abortion positions. The NAACP and AARP are non-endorsing organizations in this model. Trump has a large targeted effect among MAGA voters; the precise number is a gameplay parameter.

## References

- OpenElections on primary data and eligibility: https://openelections.net/docs/getting-involved/
- Obama White House on neutrality during the 2016 primary: https://obamawhitehouse.archives.gov/the-press-office/2016/03/17/press-briefing-press-secretary-josh-earnest-3172016
- Planned Parenthood Action Fund on its mission and endorsements: https://www.plannedparenthoodaction.org/about-us
- AFL-CIO's May 26, 2020 Biden endorsement: https://aflcio.org/press/releases/afl-cio-endorses-joe-biden-president
- NAACP on its non-endorsement policy: https://naacp.org/articles/naacp-statement-endorsement-comment-former-vice-president-joe-biden
- AARP on its non-endorsement policy: https://www.aarp.org/government-elections/voter-education-2026/
- Pew Research Center on candidate attention in January 2020: https://www.pewresearch.org/short-reads/2020/01/17/latino-democratic-voters-place-high-importance-on-2020-presidential-election/
