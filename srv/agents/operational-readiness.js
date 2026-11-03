/**
 * ④ OPERATIONAL READINESS AGENT – "put a rupee value on fairness"
 *
 *   extract HR data + ERP project data → cross-domain join → financial analysis
 *   → financial logic → C-suite dashboard
 *
 * For every project waiting on a role it answers:
 *   • COST OF BIAS – if traditional filters (degree, top-tier college, no gaps)
 *     would have rejected every qualified candidate, the role stays open for
 *     `extraDaysIfFiltered` more days. Cost = days × value/day × blocked share.
 *   • HIRE NOW vs WAIT – hire the best skills-qualified candidate now and train
 *     them (ramp-up from Agent 2's pathway at reduced productivity) vs waiting.
 *   • POOL WIDENED – qualified candidates found that the old filters would cut.
 *
 * Pedigree is read server-side for the "what would the old filters do"
 * simulation only; leaders see aggregates and aliases, never identities.
 */
const NS = 'sap.lings.matching'

const hasDegree = (c) => !!c.highestDegree && !/class|12th|10th|none|high\s*school/i.test(c.highestDegree)

function traditionalFilter(c, s) {
  const reasons = []
  if (s.traditionalRequiresDegree && !hasDegree(c)) reasons.push('no degree')
  if (s.traditionalTopTierOnly && !new RegExp(`\\b(?:${s.topTierPattern})\\b`, 'i').test(c.college || '')) reasons.push('not a top-tier college')
  if ((c.careerGapMonths || 0) > s.traditionalMaxGapMonths) reasons.push(`career gap > ${s.traditionalMaxGapMonths} months`)
  return reasons
}

async function readiness(settings) {
  const s = settings
  const projects = await SELECT.from(`${NS}.Projects`)
  const rows = []
  for (const p of projects) {
    const job = await SELECT.one.from(`${NS}.Jobs`).where({ ID: p.job_ID })
    const apps = await SELECT.from(`${NS}.Applications`).where({ job_ID: p.job_ID }).orderBy('matchScore desc')
    // one row per person (keep their best application)
    const seen = new Set()
    const pool = []
    for (const a of apps) {
      if (seen.has(a.candidate_ID)) continue
      seen.add(a.candidate_ID)
      const c = await SELECT.one.from(`${NS}.Candidates`).where({ ID: a.candidate_ID })
      pool.push({ app: a, cand: c, filteredBy: traditionalFilter(c, s) })
    }
    const qualified = pool.filter((x) => x.app.matchScore >= s.shortlistThreshold)
    const keptByOld = qualified.filter((x) => x.filteredBy.length === 0)
    const best = qualified[0]
    const daily = p.valuePerDay * Number(p.blockedShare)

    const costOfBias = qualified.length && !keptByOld.length ? Math.round(s.extraDaysIfFiltered * daily) : 0

    // hire-now ramp-up: hours still to learn on Agent 2's plan
    let rampDays = 0
    if (best) {
      const steps = await SELECT.from(`${NS}.PathwaySteps`).where({ application_ID: best.app.ID, status: 'PLANNED' })
      const hours = steps.reduce((a, x) => a + x.hours, 0)
      rampDays = Math.ceil(hours / (best.cand.hoursPerWeek || 6)) * 7
    }
    const hireNowCost = best ? Math.round(rampDays * daily * (1 - s.rampUpProductivity)) : null
    const waitCost = Math.round(s.extraDaysIfFiltered * daily)

    const filterReasons = [...new Set(qualified.flatMap((x) => x.filteredBy))]
    rows.push({
      project: p.name,
      sponsor: p.sponsor,
      role: job.title,
      valuePerDay: p.valuePerDay,
      blockedShare: Number(p.blockedShare),
      applicants: pool.length,
      qualifiedBlind: qualified.length,
      qualifiedTraditional: keptByOld.length,
      poolWidenedBy: qualified.length - keptByOld.length,
      bestCandidate: best ? best.app.alias : '—',
      bestScore: best ? best.app.matchScore : 0,
      costOfBias,
      hireNowCost,
      waitCost,
      saving: best ? waitCost - hireNowCost : 0,
      rampDays,
      risk: !qualified.length ? 'HIGH' : !keptByOld.length ? 'AVOIDED' : 'LOW',
      insight: !qualified.length
        ? `No skills-qualified applicant yet – project at risk. Share Agent 2 pathways with near-miss candidates.`
        : !keptByOld.length
          ? `Old filters (${filterReasons.join(', ')}) would have rejected all ${qualified.length} qualified candidate(s). Skills-first screening avoids ~${s.extraDaysIfFiltered} days of delay.`
          : `${keptByOld.length} of ${qualified.length} qualified candidates would also pass the old filters.`
    })
  }
  const totals = {
    costOfBiasAvoided: rows.reduce((a, r) => a + r.costOfBias, 0),
    poolWidenedBy: rows.reduce((a, r) => a + r.poolWidenedBy, 0),
    rolesAtRisk: rows.filter((r) => r.risk === 'HIGH').length,
    hireNowSaving: rows.reduce((a, r) => a + Math.max(0, r.saving), 0)
  }
  return { rows, totals }
}

module.exports = { readiness, traditionalFilter, hasDegree }
