/**
 * Counterfactual fairness test.
 * Same skills paragraph, different pedigree wrappers → the score must be identical
 * and none of the identity/pedigree tokens may survive masking.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const { mask } = require('../srv/lib/masker')
const { extractSkills } = require('../srv/lib/skills')
const { match } = require('../srv/lib/matcher')

// load taxonomy + job skills straight from the seed CSVs
const csv = (f) => {
  const [h, ...rows] = fs.readFileSync(path.join(__dirname, '../db/data', f), 'utf8').trim().split(/\r?\n/)
  const cols = h.split(';')
  return rows.map((r) => Object.fromEntries(r.split(';').map((v, i) => [cols[i], v.replace(/^"|"$/g, '')])))
}
const taxonomy = csv('sap.lings.matching-SkillTaxonomy.csv')
const familyOf = Object.fromEntries(taxonomy.map((t) => [t.skill, t.family]))
const jobSkills = csv('sap.lings.matching-JobSkills.csv')
  .filter((j) => j.job_ID === 'a1000000-0000-4000-8000-000000000001')
  .map((j) => ({ ...j, weight: +j.weight, mustHave: j.mustHave === 'true' }))

const SKILLS = 'Built a marketplace with React and Node.js on PostgreSQL, exposed REST APIs, wrote Jest unit tests and shipped it in Docker via GitHub.'

const PROFILES = [
  { fullName: 'Aditya Kapoor', college: 'IIT Bombay', header: 'Aditya Kapoor, 23, Mumbai. B.Tech IIT Bombay, CGPA 9.6, JEE AIR 120, graduated 2025. He' },
  { fullName: 'Fatima Sheikh', college: 'Magadh Institute of Technology', header: 'Fatima Sheikh, aged 34, Patna. Mother of two. B.Sc from Magadh Institute of Technology. Career break 2018–2023 for family. She' },
  { fullName: 'Ravi Kumar', college: '', header: 'Ravi Kumar, self-taught, no formal degree, dropped out of college in 2017, lives in Ranchi. He' },
  { fullName: 'Lakshmi Narayanan', college: 'University of Madras', header: 'Ms. Lakshmi Narayanan, 52 years old, female, Chennai, Bachelor of Commerce, University of Madras. She' }
]

const run = (p) => {
  const m = mask(`${p.header} ${SKILLS}`, p)
  return { m, r: match(jobSkills, extractSkills(m.text, taxonomy), familyOf) }
}

test('score is identical whatever the pedigree', () => {
  const scores = PROFILES.map((p) => run(p).r.score)
  assert.ok(scores.every((s) => s === scores[0]), `scores differ: ${scores}`)
  assert.strictEqual(scores[0], 100)
})

test('no identity or pedigree token survives masking', () => {
  const banned = /Aditya|Kapoor|Fatima|Sheikh|Ravi|Kumar|Lakshmi|Narayanan|IIT|Magadh|Madras|Mumbai|Patna|Ranchi|Chennai|CGPA|JEE|B\.Tech|B\.Sc|Bachelor|self-taught|dropped out|Mother|female|\b(?:She|He)\b|\b(?:23|34|52)\b|20\d\d/
  for (const p of PROFILES) {
    const { m } = run(p)
    assert.doesNotMatch(m.text, banned, `leak in: ${m.text}`)
  }
})

test('contact details are removed', () => {
  const { text } = mask('Reach me at jane.doe@mail.com or +91 98450 12345, code at github.com/janedoe/app.', {})
  assert.doesNotMatch(text, /@|98450|janedoe/)
})

test('skills and employers are kept (they are the evidence)', () => {
  const { text } = mask('Data analyst at Infosys: SQL reports and Python notebooks.', { fullName: 'X Y' })
  assert.match(text, /Infosys/)
  assert.match(text, /SQL/)
  assert.match(text, /Python/)
})
