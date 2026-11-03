/**
 * ORCHESTRATOR – passes the Talent Passport between the agents.
 *
 *   new application ─► ① Skills Discovery (passport) ─► ③ Inclusive Matching (score + receipt)
 *                                                      └► ② Learning Pathway (what-if plan)
 *   course completed ─► passport updated ─► ③ re-score ALL that person's applications
 *                                         └► ② re-plan  └► notify "you're now shortlisted"
 *   ④ Operational Readiness reads the results on demand (Control Centre).
 */
const cds = require('@sap/cds')
const { buildPassport } = require('./agents/skills-discovery')
const { scoreApplication, bestOtherJob } = require('./agents/inclusive-matching')
const { buildPathway, completeStep } = require('./agents/learning-pathway')
const { getSettings } = require('./lib/settings')
const bus = require('./lib/bus')

const NS = 'sap.lings.matching'

async function processApplication(applicationID) {
  const settings = await getSettings()
  const app = await SELECT.one.from(`${NS}.Applications`).where({ ID: applicationID })
  await bus.emit('Orchestrator', 'application.received', applicationID, 'intercepted before any recruiter can read it')
  await buildPassport(app.candidate_ID, settings, applicationID)
  await scoreApplication(applicationID, settings)
  await buildPathway(applicationID, settings)
  const better = await bestOtherJob(applicationID, settings)
  if (better)
    await bus.emit('Inclusive Matching', 'better.fit.found', applicationID, `Same skills score ${better.score}/100 for ${better.title} vs ${better.appliedScore}/100 for the job applied for – suggested to the candidate`)
}

/** Re-score every application a candidate has, and tell them if they crossed the line. */
async function rescoreCandidate(candidateID, reason) {
  const settings = await getSettings()
  const apps = await SELECT.from(`${NS}.Applications`).where({ candidate_ID: candidateID })
  const crossed = []
  for (const a of apps) {
    const r = await scoreApplication(a.ID, settings)
    await buildPathway(a.ID, settings)
    if ((r.previous ?? 0) < settings.shortlistThreshold && r.score >= settings.shortlistThreshold) {
      const job = await SELECT.one.from(`${NS}.Jobs`).columns('title').where({ ID: a.job_ID })
      if (a.status === 'REJECTED') await UPDATE(`${NS}.Applications`, a.ID).with({ status: 'MASKED' }) // auto re-apply
      const msg = `Your skills match for ${job.title} rose from ${r.previous} to ${r.score} – you're now above the shortlist mark and your application is back in front of the recruiter.`
      await INSERT.into(`${NS}.Notifications`).entries({ candidate_ID: candidateID, message: msg })
      await bus.emit('Orchestrator', 'candidate.notified', a.ID, msg)
      crossed.push(msg)
    }
  }
  return crossed
}

async function finishCourse(stepID) {
  const r = await completeStep(stepID)
  if (!r) return null
  await rescoreCandidate(r.candidateID, `learned ${r.skill}`)
  return r
}

/** Settings changed → re-run everyone so the dashboards reflect the new policy. */
async function rescoreAll() {
  const settings = await getSettings()
  const apps = await SELECT.from(`${NS}.Applications`).columns('ID', 'candidate_ID')
  const cands = [...new Set(apps.map((a) => a.candidate_ID))]
  for (const c of cands) await buildPassport(c, settings)
  for (const a of apps) {
    await scoreApplication(a.ID, settings)
    await buildPathway(a.ID, settings)
  }
  return apps.length
}

async function processPending() {
  const pending = await SELECT.from(`${NS}.Applications`).columns('ID').where({ status: 'RECEIVED' })
  for (const a of pending) await processApplication(a.ID)
  return pending.length
}

module.exports = { processApplication, rescoreCandidate, finishCourse, rescoreAll, processPending }
