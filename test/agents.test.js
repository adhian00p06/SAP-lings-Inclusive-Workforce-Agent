/** All four agents working together, end to end. */
const cds = require('@sap/cds')
const { test } = require('node:test')
const assert = require('node:assert')
const { lifeSkills } = require('../srv/lib/lifeskills')
const { checkJobAd } = require('../srv/lib/jobad')

const { GET, POST, PATCH } = cds.test(__dirname + '/..')
const as = (u) => ({ auth: { username: u, password: u } })
const PRIYA = 'b1000000-0000-4000-8000-000000000002'
const KABIR_FS = 'b1000000-0000-4000-8000-000000000008'

test('① life-to-work: activities earn skills, status never does', () => {
  const s = lifeSkills('Took a break to care for my parents and ran our family shop.').map((x) => x.skill)
  assert.ok(s.includes('Scheduling & Coordination') && s.includes('Inventory Management'))
  assert.deepStrictEqual(lifeSkills('Mother of two, aged 52, married, woman.'), [])
})

test('① passport grades evidence and includes life experience (Priya)', async () => {
  const { data: j } = await GET(`/intake/getJourney(applicationID=${PRIYA})`)
  const by = Object.fromEntries(j.passport.map((p) => [p.skill, p]))
  assert.strictEqual(by['Python'].source, 'Project')
  assert.strictEqual(by['SAP Analytics Cloud'].source, 'Certificate')
  assert.strictEqual(by['Stakeholder Management'].source, 'LifeExperience')
  assert.doesNotMatch(JSON.stringify(j.passport), /Priya|Menon|Kerala|Bengaluru|women/)
})

test('③ every application carries a passing fairness receipt', async () => {
  const { data } = await GET('/recruiter/Applications?$select=alias,fairnessStatus&$expand=fairnessChecks', as('recruiter'))
  assert.ok(data.value.length >= 8)
  for (const a of data.value) {
    assert.strictEqual(a.fairnessStatus, 'PASSED', a.alias)
    assert.strictEqual(a.fairnessChecks.length, 6)
    assert.ok(a.fairnessChecks.every((c) => c.delta === 0))
  }
})

test('② what-if booster → finishing the starred courses gets Kabir shortlisted + notified', async () => {
  let { data: j } = await GET(`/intake/getJourney(applicationID=${KABIR_FS})`)
  assert.ok(j.matchScore < j.shortlistThreshold, `start ${j.matchScore}`)
  assert.match(j.pathwayHeadline, /shortlisted\.$/)
  const minimum = j.pathway.filter((s) => s.inMinimumPath)
  assert.ok(minimum.some((s) => s.reachesShortlist))
  for (const step of minimum) {
    ;({ data: j } = await POST('/intake/completeStep', { stepID: j.pathway.find((s) => s.skill === step.skill).stepID }))
  }
  assert.ok(j.matchScore >= j.shortlistThreshold, `end ${j.matchScore}`)
  assert.ok(j.passport.some((p) => p.source === 'Course'))
  assert.match(j.notifications[0], /now above the shortlist mark/)
})

test('④ readiness puts a rupee value on the cost of bias', async () => {
  const { data } = await GET('/control/readiness()', as('leader'))
  assert.strictEqual(data.rows.length, 3)
  assert.ok(data.totals.costOfBiasAvoided > 0)
  assert.ok(data.totals.poolWidenedBy > 0)
})

test('settings drive the agents: relaxing old filters changes Agent ④, unmasking changes the masking layer', async () => {
  const before = (await GET('/control/readiness()', as('leader'))).data.rows.find((r) => r.role === 'Data Analyst')
  await PATCH('/control/Settings(1)', { traditionalTopTierOnly: false, hideInstitution: false }, as('hradmin'))
  await POST('/control/applySettings', {}, as('hradmin'))
  const after = (await GET('/control/readiness()', as('leader'))).data.rows.find((r) => r.role === 'Data Analyst')
  assert.ok(after.qualifiedTraditional > before.qualifiedTraditional)
  const { data: m } = await POST('/intake/previewMasking', { text: 'Graduated from Anna University with Python projects.' })
  assert.match(m.maskedText, /Anna University/)
  await PATCH('/control/Settings(1)', { traditionalTopTierOnly: true, hideInstitution: true }, as('hradmin'))
})

test('job-ad checker flags biased wording', () => {
  const r = checkJobAd('Young rockstar wanted. Degree mandatory, tier-1 colleges only. No career gaps. He must be a native English speaker.')
  assert.ok(r.issues.length >= 5)
  assert.ok(r.inclusivityScore < 50)
})

test('recruiters cannot reach the control centre; leaders cannot reach raw data', async () => {
  await assert.rejects(GET('/control/readiness()', as('recruiter')), /403/)
  await assert.rejects(GET('/admin/Candidates', as('leader')), /403/)
})

test('③ better fit: same skills suggest a job they already qualify for, one click to apply', async () => {
  const jobs = (await GET('/intake/OpenJobs')).data.value
  const id = (t) => jobs.find((j) => j.title === t).ID
  const cv = 'Self-taught developer. Core contributor to an open-source SAP CAP plugin since 2022: wrote CDS models, Node.js handlers and OData services deployed on SAP BTP Cloud Foundry. Built a Fiori elements (SAPUI5) app with SAP HANA Cloud. Comfortable with JavaScript, TypeScript, Git and REST APIs.'
  const { data: j } = await POST('/intake/submitApplication', { fullName: 'Test Person', jobID: id('Full-Stack Developer'), resumeText: cv })
  assert.ok(j.matchScore < j.shortlistThreshold)
  assert.strictEqual(j.betterJobTitle, 'SAP BTP Developer')
  assert.ok(j.betterJobScore >= j.shortlistThreshold && j.betterJobScore > j.matchScore)
  assert.ok(j.events.some((e) => e.event === 'better.fit.found'))
  const { data: k } = await POST('/intake/applyToJob', { applicationID: j.applicationID, jobID: j.betterJobID })
  assert.strictEqual(k.jobTitle, 'SAP BTP Developer')
  assert.strictEqual(k.matchScore, j.betterJobScore)
  assert.strictEqual(k.betterJobID, null) // already shortlisted there, nothing better to suggest
  const { data: again } = await POST('/intake/applyToJob', { applicationID: j.applicationID, jobID: j.betterJobID })
  assert.strictEqual(again.applicationID, k.applicationID) // no duplicate application
})
