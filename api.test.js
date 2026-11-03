/** End-to-end: OData services, authorisation, blind-until-shortlist. */
const cds = require('@sap/cds')
const { test, before } = require('node:test')
const assert = require('node:assert')

const { GET, POST, axios } = cds.test(__dirname + '/..')
const J1 = 'a1000000-0000-4000-8000-000000000001'

test('recruiter sees masked, scored applications – and no Candidates entity', async () => {
  const { data } = await GET('/recruiter/Applications?$orderby=matchScore desc', { auth: { username: 'recruiter', password: 'recruiter' } })
  assert.ok(data.value.length >= 8)
  for (const a of data.value) {
    assert.match(a.alias, /^Candidate [0-9A-F]{4}$/)
    assert.ok(!('candidate_ID' in a), 'candidate key leaked')
    assert.doesNotMatch(a.maskedSummary, /Ananya|Priya|Kabir|Rohan|IIT|Magadh|Mumbai/)
  }
  await assert.rejects(GET('/recruiter/Candidates', { auth: { username: 'recruiter', password: 'recruiter' } }), /404/)
})

test('recruiter cannot read the admin service', async () => {
  await assert.rejects(GET('/admin/Candidates', { auth: { username: 'recruiter', password: 'recruiter' } }), /403/)
})

test('submit → mask → score, and identity stays hidden until shortlist', async () => {
  const { data: view } = await POST('/intake/submitApplication', {
    fullName: 'Test Person', email: 't.p@example.com', jobID: J1, city: 'Pune', college: 'IIT Madras',
    resumeText: 'Test Person, 27, Pune, IIT Madras graduate. Built REST APIs in Node.js with PostgreSQL and a React front end; Git and Docker daily.'
  })
  assert.ok(view.matchScore >= 70, `score ${view.matchScore}`)
  assert.doesNotMatch(view.maskedSummary, /Test Person|Pune|IIT|27/)

  const auth = { auth: { username: 'recruiter', password: 'recruiter' } }
  const url = `/recruiter/Applications(${view.applicationID})`
  await assert.rejects(POST(`${url}/RecruiterService.revealIdentity`, {}, auth), /403/)
  await POST(`${url}/RecruiterService.shortlist`, {}, auth)
  const { data } = await POST(`${url}/RecruiterService.revealIdentity`, {}, auth)
  assert.match(data.value, /Test Person/)

  const { data: log } = await GET(`/admin/AuditLog?$filter=application_ID eq ${view.applicationID}`, { auth: { username: 'hradmin', password: 'hradmin' } })
  assert.deepStrictEqual(log.value.map((l) => l.action).sort(), ['IDENTITY_REVEALED', 'MASKED_AND_SCORED', 'SHORTLISTED'])
})
