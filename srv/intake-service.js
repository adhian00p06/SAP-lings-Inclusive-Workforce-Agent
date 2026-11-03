const cds = require('@sap/cds')
const pipeline = require('./pipeline')
const { mask } = require('./lib/masker')
const { getSettings } = require('./lib/settings')
const { bestOtherJob } = require('./agents/inclusive-matching')

const NS = 'sap.lings.matching'

/** Everything a candidate (and the demo) needs to see about one application. */
async function journey(applicationID) {
  const settings = await getSettings()
  const a = await SELECT.one.from(`${NS}.Applications`).where({ ID: applicationID })
  if (!a) return null
  const job = await SELECT.one.from(`${NS}.Jobs`).columns('title').where({ ID: a.job_ID })
  const passport = await SELECT.from(`${NS}.PassportSkills`).where({ candidate_ID: a.candidate_ID }).orderBy('confidence desc', 'skill')
  const fairness = await SELECT.from(`${NS}.FairnessChecks`).where({ application_ID: a.ID })
  const steps = await SELECT.from(`${NS}.PathwaySteps`).where({ application_ID: a.ID }).orderBy('stepNo')
  const courses = Object.fromEntries((await SELECT.from(`${NS}.Courses`)).map((c) => [c.ID, c]))
  const notes = await SELECT.from(`${NS}.Notifications`).where({ candidate_ID: a.candidate_ID }).orderBy('createdAt desc')
  const events = await SELECT.from(`${NS}.AgentEvents`).where({ application_ID: a.ID }).orderBy('createdAt')
  const pathwayEvent = [...events].reverse().find((e) => e.event === 'pathway.created')
  const better = await bestOtherJob(a.ID, settings)
  return {
    betterJobID: better ? better.jobID : null,
    betterJobTitle: better ? better.title : null,
    betterJobScore: better ? better.score : null,
    betterJobReason: better ? `${better.explanation} · must-have skills met: ${better.mustHaveCoverage}` : null,
    betterJobAppliedID: better ? better.alreadyAppliedID : null,
    applicationID: a.ID,
    alias: a.alias,
    jobTitle: job.title,
    status: a.status,
    passport: passport.map((p) => ({ skill: p.skill, source: p.source, confidence: Number(p.confidence), evidence: p.evidence })),
    maskedSummary: a.maskedSummary,
    relevantExpYears: Number(a.relevantExpYears),
    matchScore: a.matchScore,
    shortlistThreshold: settings.shortlistThreshold,
    mustHaveCoverage: a.mustHaveCoverage,
    matchExplanation: a.matchExplanation,
    biasShield: a.biasShield,
    piiRemovedCount: a.piiRemovedCount,
    maskingEngine: a.maskingEngine,
    fairnessStatus: a.fairnessStatus,
    fairnessSummary: a.fairnessSummary,
    fairness: fairness.map(({ variant, score, delta }) => ({ variant, score, delta })),
    pathwayHeadline: pathwayEvent ? pathwayEvent.details : '',
    pathway: steps.map((s) => {
      const c = courses[s.course_ID] || {}
      return { stepID: s.ID, stepNo: s.stepNo, skill: s.skill, course: c.title, provider: c.provider, format: c.format, language: c.language, cost: c.cost, hours: s.hours, scoreAfterStep: s.scoreAfterStep, reachesShortlist: s.reachesShortlist, inMinimumPath: s.inMinimumPath, status: s.status }
    }),
    notifications: notes.map((n) => n.message),
    events: events.map(({ agent, event, details }) => ({ agent, event, details }))
  }
}

module.exports = class IntakeService extends cds.ApplicationService {
  init() {
    this.on('submitApplication', async (req) => {
      const d = req.data
      if (!d.resumeText || d.resumeText.trim().length < 30) return req.reject(400, 'Please paste a résumé / experience text (min. 30 characters).')
      const job = await SELECT.one.from(`${NS}.Jobs`).where({ ID: d.jobID })
      if (!job) return req.reject(404, 'Unknown job')
      const candidateID = cds.utils.uuid()
      const applicationID = cds.utils.uuid()
      await INSERT.into(`${NS}.Candidates`).entries({
        ID: candidateID,
        fullName: d.fullName, email: d.email, phone: d.phone, age: d.age, gender: d.gender, city: d.city,
        college: d.college, highestDegree: d.highestDegree, careerGapMonths: d.careerGapMonths,
        hoursPerWeek: d.hoursPerWeek || 6, mobileOnly: !!d.mobileOnly, preferredLanguage: d.preferredLanguage || 'English',
        resumeText: d.resumeText
      })
      await INSERT.into(`${NS}.Applications`).entries({ ID: applicationID, candidate_ID: candidateID, job_ID: job.ID, status: 'RECEIVED' })
      await pipeline.processApplication(applicationID)
      return journey(applicationID)
    })

    this.on('getJourney', async (req) => (await journey(req.data.applicationID)) || req.reject(404))

    // "Apply for this one instead": same candidate, same CV, new job – runs the full agent pipeline
    this.on('applyToJob', async (req) => {
      const { applicationID, jobID } = req.data
      const a = await SELECT.one.from(`${NS}.Applications`).where({ ID: applicationID })
      if (!a) return req.reject(404, 'Unknown application')
      const job = await SELECT.one.from(`${NS}.Jobs`).columns('ID', 'title').where({ ID: jobID })
      if (!job) return req.reject(404, 'Unknown job')
      const existing = await SELECT.one.from(`${NS}.Applications`).columns('ID').where({ candidate_ID: a.candidate_ID, job_ID: jobID })
      if (existing) return journey(existing.ID)
      const newID = cds.utils.uuid()
      await INSERT.into(`${NS}.Applications`).entries({ ID: newID, candidate_ID: a.candidate_ID, job_ID: jobID, status: 'RECEIVED' })
      await pipeline.processApplication(newID)
      const { matchScore } = await SELECT.one.from(`${NS}.Applications`).columns('matchScore').where({ ID: newID })
      const { shortlistThreshold } = await getSettings()
      if (matchScore >= shortlistThreshold)
        await INSERT.into(`${NS}.Notifications`).entries({ candidate_ID: a.candidate_ID, message: `You've applied for ${job.title} with the same CV. Your skills score ${matchScore}/100, above the shortlist mark, so you're in front of the recruiter now.` })
      return journey(newID)
    })

    this.on('completeStep', async (req) => {
      const r = await pipeline.finishCourse(req.data.stepID)
      if (!r) return req.reject(404, 'Unknown step')
      return journey(r.applicationID)
    })

    this.on('previewMasking', async (req) => {
      const r = mask(req.data.text || '', { fullName: req.data.fullName }, await getSettings())
      return { maskedText: r.text, removed: Object.entries(r.removed).map(([category, count]) => ({ category, count })) }
    })

    return super.init()
  }
}
module.exports.journey = journey
