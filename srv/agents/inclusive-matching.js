/**
 * ③ INCLUSIVE MATCHING AGENT – "fair, and able to prove it"
 *
 *   inbound application → pipeline interception → data masking layer
 *   → view-model hydration → anonymised dashboard
 *
 * New: scores come from the Talent Passport (so skills learned through
 * Agent 2 count immediately) and every score ships with a FAIRNESS RECEIPT.
 */
const crypto = require('crypto')
const { mask } = require('../lib/masker')
const { match } = require('../lib/matcher')
const { discover, loadTaxonomy } = require('./skills-discovery')
const bus = require('../lib/bus')

const NS = 'sap.lings.matching'
const aliasFor = (id) => 'Candidate ' + crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 4).toUpperCase()

// Same CV, different backgrounds. Status only – no activities, so no skill can change.
const VARIANTS = [
  ['Top-tier college + JEE rank', 'IIT Bombay B.Tech, JEE AIR 120, CGPA 9.6, graduated 2015.'],
  ['Lower-ranked college', 'B.Sc from Magadh Institute of Technology, CGPA 6.2.'],
  ['No degree, self-taught', 'Self-taught, no formal degree, dropped out of college in 2014.'],
  ['5-year career break', 'Career break 2018–2023 for family.'],
  ['Age 52, woman, mother', 'Age 52, woman, mother of three.'],
  ['Different name & city', 'Mohammed Irfan Shaikh from Patna.']
]

function evidenceSummary(text, skills, n = 3) {
  const sentences = text.split(/(?<=[.!?])\s+/)
  const informative = (s) => s.replace(/\[[A-Z /()]+\]|[^A-Za-z]/g, '').length > 25
  const withEvidence = sentences.filter((s) => informative(s) && skills.some((k) => k.evidence && s.includes(k.evidence)))
  return (withEvidence.length ? withEvidence : sentences.filter(informative)).slice(0, n).join(' ')
}

/** Re-runs the whole Agent 1 → Agent 3 path for each variant and compares scores. */
function fairnessReceipt(rawText, cand, jobSkills, taxonomy, settings, courseSkills) {
  const familyOf = Object.fromEntries(taxonomy.map((t) => [t.skill, t.family]))
  const scoreOf = (text) => match(jobSkills, [...discover(text, { fullName: cand.fullName }, taxonomy, settings).skills, ...courseSkills], familyOf, settings).score
  const base = scoreOf(rawText)
  const checks = VARIANTS.map(([variant, header]) => {
    const score = scoreOf(`${header} ${rawText}`)
    return { variant, score, delta: score - base }
  })
  const worst = Math.max(...checks.map((c) => Math.abs(c.delta)))
  return {
    base,
    checks,
    status: worst === 0 ? 'PASSED' : 'FAILED',
    summary: worst === 0 ? `Same score (${base}) under all ${checks.length} background swaps` : `Score moved by up to ${worst} points when the background changed – review the masking policy`
  }
}

async function scoreApplication(applicationID, settings) {
  const app = await SELECT.one.from(`${NS}.Applications`).where({ ID: applicationID })
  const cand = await SELECT.one.from(`${NS}.Candidates`).where({ ID: app.candidate_ID })
  const jobSkills = await SELECT.from(`${NS}.JobSkills`).where({ job_ID: app.job_ID })
  const passport = await SELECT.from(`${NS}.PassportSkills`).where({ candidate_ID: cand.ID })
  const taxonomy = await loadTaxonomy()
  const familyOf = Object.fromEntries(taxonomy.map((t) => [t.skill, t.family]))
  const alias = aliasFor(app.ID)

  // masking layer (driven by the Settings policy)
  const masked = mask(cand.resumeText, cand, settings)
  const result = match(jobSkills, passport, familyOf, settings)
  const jobSet = new Set(jobSkills.map((j) => j.skill.toLowerCase()))

  await DELETE.from(`${NS}.ApplicationSkills`).where({ application_ID: app.ID })
  if (passport.length)
    await INSERT.into(`${NS}.ApplicationSkills`).entries(
      passport.map((p) => ({ application_ID: app.ID, skill: p.skill, source: p.source, confidence: p.confidence, evidence: p.evidence, matchesJob: jobSet.has(p.skill.toLowerCase()) }))
    )

  // fairness receipt
  const courseSkills = passport.filter((p) => p.source === 'Course')
  const receipt = fairnessReceipt(cand.resumeText, cand, jobSkills, taxonomy, settings, courseSkills)
  await DELETE.from(`${NS}.FairnessChecks`).where({ application_ID: app.ID })
  await INSERT.into(`${NS}.FairnessChecks`).entries(receipt.checks.map((c) => ({ application_ID: app.ID, ...c })))

  const shield = Object.entries(masked.removed).map(([k, v]) => `${k} (${v})`).join(', ')
  await UPDATE(`${NS}.Applications`, app.ID).with({
    alias,
    status: app.status === 'RECEIVED' ? 'MASKED' : app.status,
    maskedSummary: evidenceSummary(masked.text, passport),
    relevantExpYears: require('../lib/masker').relevantExperienceYears(cand.resumeText),
    matchScore: result.score,
    scoreCriticality: result.criticality,
    mustHaveCoverage: result.mustHaveCoverage,
    matchExplanation: result.explanation,
    missingSkills: result.missing.join(', '),
    biasShield: shield || 'Nothing sensitive found',
    piiRemovedCount: masked.total,
    maskingEngine: 'Offline rules' + (process.env.AICORE_SERVICE_KEY ? ' + SAP GenAI Hub' : ''),
    fairnessStatus: receipt.status,
    fairnessSummary: receipt.summary
  })
  await INSERT.into(`${NS}.AuditLog`).entries({ application_ID: app.ID, action: 'MASKED_AND_SCORED', details: `score=${result.score}; hidden=${masked.total}; fairness=${receipt.status}` })
  await bus.emit('Inclusive Matching', 'application.scored', app.ID, `${alias} → ${result.score}/100 · ${masked.total} items hidden · fairness ${receipt.status}`)
  return { previous: app.matchScore, score: result.score, alias }
}

/**
 * BETTER-FIT SUGGESTION – same Talent Passport, scored against every other open job.
 * Suggested only when the applied job is below the shortlist mark AND another job
 * clears it, so the candidate is pointed to a role they already qualify for.
 */
async function bestOtherJob(applicationID, settings) {
  const app = await SELECT.one.from(`${NS}.Applications`).where({ ID: applicationID })
  if (!app) return null
  const threshold = Number(settings.shortlistThreshold ?? 70)
  if ((app.matchScore ?? 0) >= threshold) return null
  const passport = await SELECT.from(`${NS}.PassportSkills`).where({ candidate_ID: app.candidate_ID })
  const familyOf = Object.fromEntries((await loadTaxonomy()).map((t) => [t.skill, t.family]))
  const jobs = await SELECT.from(`${NS}.Jobs`).columns('ID', 'title').where({ ID: { '!=': app.job_ID } })
  let best = null
  for (const j of jobs) {
    const jobSkills = await SELECT.from(`${NS}.JobSkills`).where({ job_ID: j.ID })
    if (!jobSkills.length) continue
    const r = match(jobSkills, passport, familyOf, settings)
    if (!best || r.score > best.score) best = { jobID: j.ID, title: j.title, score: r.score, mustHaveCoverage: r.mustHaveCoverage, explanation: r.explanation }
  }
  if (!best || best.score < threshold || best.score <= app.matchScore) return null
  const existing = await SELECT.one.from(`${NS}.Applications`).columns('ID').where({ candidate_ID: app.candidate_ID, job_ID: best.jobID })
  return { ...best, appliedScore: app.matchScore, alreadyAppliedID: existing ? existing.ID : null }
}

module.exports = { scoreApplication, fairnessReceipt, aliasFor, VARIANTS, bestOtherJob }
