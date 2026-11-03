/**
 * ② LEARNING PATHWAY AGENT – "shortest road to the job"
 *
 *   evaluate skill gap → search suitable courses → curriculum optimisation
 *   → update growth portfolio → monitor the talent passport
 *
 * Novel bits:
 *   • WHAT-IF SCORE BOOSTER – every candidate course is simulated through
 *     Agent 3's matcher; we pick the order that crosses the shortlist line with
 *     the fewest hours ("learn Docker, 6 h → 65 → 80, shortlisted").
 *   • FITS REAL LIFE – honours hours/week, phone-only learners and language.
 *   • AUTO RE-APPLY – finishing a course updates the passport, re-scores every
 *     application of that candidate and tells them if they just crossed the line.
 */
const { match } = require('../lib/matcher')
const { loadTaxonomy, CONF } = require('./skills-discovery')
const bus = require('../lib/bus')

const NS = 'sap.lings.matching'

function pickCourse(courses, skill, prefs) {
  let options = courses.filter((c) => c.skill === skill)
  if (prefs.mobileOnly) options = options.filter((c) => c.mobileFriendly)
  const inLang = options.filter((c) => c.language === prefs.preferredLanguage)
  if (inLang.length) options = inLang
  return options.sort((a, b) => a.hours - b.hours || (a.cost === 'Free' ? -1 : 1))[0]
}

/** Pure planner – no DB. Greedy on "score gained per hour". */
function plan(jobSkills, passport, familyOf, settings, courses, prefs) {
  const threshold = settings.shortlistThreshold
  let skills = [...passport]
  const start = match(jobSkills, skills, familyOf, settings).score
  let current = start
  let crossed = start >= threshold
  const remaining = new Set(match(jobSkills, skills, familyOf, settings).missing)
  const steps = []
  const unavailable = []

  while (remaining.size) {
    let best = null
    for (const skill of remaining) {
      const course = pickCourse(courses, skill, prefs)
      if (!course) continue
      const trial = [...skills.filter((s) => s.skill !== skill), { skill, family: familyOf[skill], source: 'Course', confidence: CONF.Course }]
      const score = match(jobSkills, trial, familyOf, settings).score
      const gainPerHour = (score - current) / course.hours
      if (!best || gainPerHour > best.gainPerHour) best = { skill, course, score, trial, gainPerHour }
    }
    if (!best) {
      remaining.forEach((s) => unavailable.push(s))
      break
    }
    remaining.delete(best.skill)
    const reaches = !crossed && best.score >= threshold
    steps.push({ skill: best.skill, course: best.course, hours: best.course.hours, scoreAfterStep: best.score, reachesShortlist: reaches, inMinimumPath: !crossed })
    if (reaches) crossed = true
    skills = best.trial
    current = best.score
  }

  const minimum = steps.filter((s) => s.inMinimumPath)
  const reachable = steps.some((s) => s.reachesShortlist)
  const minHours = minimum.reduce((a, s) => a + s.hours, 0)
  const weeks = Math.max(1, Math.ceil(minHours / (prefs.hoursPerWeek || 6)))
  let headline
  if (start >= threshold) headline = `Already above the shortlist mark (${start}/${threshold}). ${steps.length ? 'Optional growth steps below.' : 'Nothing to learn for this role.'}`
  else if (reachable) {
    const first = minimum[0]
    headline = minimum.length === 1
      ? `Learn ${first.skill} (${first.hours} h) → score ${start} → ${first.scoreAfterStep}: shortlisted.`
      : `${minimum.length} short courses (${minHours} h ≈ ${weeks} week${weeks > 1 ? 's' : ''} at ${prefs.hoursPerWeek || 6} h/week) → score ${start} → ${minimum[minimum.length - 1].scoreAfterStep}: shortlisted.`
  } else headline = `Even after all available courses the score reaches ${current}; the shortlist mark is ${threshold}.`

  return { start, steps, minHours, weeks, headline, unavailable }
}

async function buildPathway(applicationID, settings) {
  const app = await SELECT.one.from(`${NS}.Applications`).where({ ID: applicationID })
  const cand = await SELECT.one.from(`${NS}.Candidates`).where({ ID: app.candidate_ID })
  const jobSkills = await SELECT.from(`${NS}.JobSkills`).where({ job_ID: app.job_ID })
  const passport = await SELECT.from(`${NS}.PassportSkills`).where({ candidate_ID: cand.ID })
  const courses = await SELECT.from(`${NS}.Courses`)
  const familyOf = Object.fromEntries((await loadTaxonomy()).map((t) => [t.skill, t.family]))
  const prefs = { hoursPerWeek: cand.hoursPerWeek || 6, mobileOnly: !!cand.mobileOnly, preferredLanguage: cand.preferredLanguage || 'English' }

  const p = plan(jobSkills, passport, familyOf, settings, courses, prefs)
  await DELETE.from(`${NS}.PathwaySteps`).where({ application_ID: app.ID })
  if (p.steps.length)
    await INSERT.into(`${NS}.PathwaySteps`).entries(
      p.steps.map((s, i) => ({ application_ID: app.ID, stepNo: i + 1, course_ID: s.course.ID, skill: s.skill, hours: s.hours, scoreAfterStep: s.scoreAfterStep, reachesShortlist: s.reachesShortlist, inMinimumPath: s.inMinimumPath, status: 'PLANNED' }))
    )
  await bus.emit('Learning Pathway', 'pathway.created', app.ID, p.headline)
  return p
}

/** Candidate finished a course → passport gets a verified skill. */
async function completeStep(stepID) {
  const step = await SELECT.one.from(`${NS}.PathwaySteps`).where({ ID: stepID })
  if (!step) return null
  const app = await SELECT.one.from(`${NS}.Applications`).where({ ID: step.application_ID })
  const course = await SELECT.one.from(`${NS}.Courses`).where({ ID: step.course_ID })
  const familyOf = Object.fromEntries((await loadTaxonomy()).map((t) => [t.skill, t.family]))

  await UPDATE(`${NS}.PathwaySteps`, stepID).with({ status: 'DONE' })
  await DELETE.from(`${NS}.PassportSkills`).where({ candidate_ID: app.candidate_ID, skill: step.skill })
  await INSERT.into(`${NS}.PassportSkills`).entries({
    candidate_ID: app.candidate_ID,
    skill: step.skill,
    family: familyOf[step.skill],
    source: 'Course',
    confidence: CONF.Course,
    evidence: `Completed "${course.title}" (${course.provider}, ${course.hours} h)`
  })
  await bus.emit('Learning Pathway', 'skill.verified', app.ID, `${step.skill} via "${course.title}"`)
  return { candidateID: app.candidate_ID, applicationID: app.ID, skill: step.skill }
}

module.exports = { plan, buildPathway, completeStep, pickCourse }
