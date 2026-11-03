/**
 * ① SKILLS DISCOVERY AGENT – "find skills nobody wrote down"
 *
 * Round 1 workflow → code:
 *   secure ingestion        → raw text stays in the restricted Candidates entity
 *   semantic translation    → taxonomy extraction + life-to-work translator
 *   data tokenisation       → masking BEFORE anything is stored or sent to an LLM
 *   data orchestration      → optional SAP GenAI Hub (DPI masking + LLM)
 *   core profile hydration  → Talent Passport rows with source + confidence
 */
const cds = require('@sap/cds')
const { mask, relevantExperienceYears } = require('../lib/masker')
const { extractSkills, normalise } = require('../lib/skills')
const { lifeSkills } = require('../lib/lifeskills')
const genai = require('../lib/genai')
const bus = require('../lib/bus')

const NS = 'sap.lings.matching'
const CONF = { Project: 0.95, Work: 0.85, Certificate: 0.7, LifeExperience: 0.6, Claimed: 0.5, Course: 0.85 }

const loadTaxonomy = () => SELECT.from(`${NS}.SkillTaxonomy`)

/** Pure function: raw text → masked text + graded skills. No DB writes. */
function discover(rawText, ctx, taxonomy, policy = {}) {
  const familyOf = Object.fromEntries(taxonomy.map((t) => [t.skill, t.family]))
  const masked = mask(rawText, ctx, policy)
  const skills = extractSkills(masked.text, taxonomy)
  // life-to-work skills win over weak "mentioned" evidence for the same skill
  for (const ls of lifeSkills(rawText, familyOf)) {
    const i = skills.findIndex((s) => s.skill === ls.skill)
    if (i < 0) skills.push(ls)
    else if (skills[i].confidence <= ls.confidence) skills[i] = { ...ls, evidence: `${ls.evidence} – ${skills[i].evidence}`.slice(0, 300) }
  }
  return { masked, skills, expYears: relevantExperienceYears(rawText) }
}

/** Build (or rebuild) one candidate's Talent Passport. Course-learned skills are kept. */
async function buildPassport(candidateID, policy = {}, applicationID = null) {
  const cand = await SELECT.one.from(`${NS}.Candidates`).where({ ID: candidateID })
  const taxonomy = await loadTaxonomy()
  const result = discover(cand.resumeText, cand, taxonomy, policy)
  let engine = 'Offline rules'

  // optional: SAP Generative AI Hub adds skills phrased in ways the dictionary misses
  const ai = await genai.analyse(result.masked.text)
  if (ai) {
    engine = `SAP GenAI Hub + DPI (${process.env.AI_MODEL || 'gpt-4.1-mini'})`
    const have = new Set(result.skills.map((s) => s.skill))
    for (const s of ai.skills) {
      const t = normalise(s.name || '', taxonomy)
      if (t && !have.has(t.skill)) {
        have.add(t.skill)
        const source = CONF[s.source] ? s.source : 'Claimed'
        result.skills.push({ skill: t.skill, family: t.family, source, confidence: CONF[source], evidence: mask(s.evidence || '', cand, policy).text })
      }
    }
  }

  await DELETE.from(`${NS}.PassportSkills`).where({ candidate_ID: candidateID, source: { '!=': 'Course' } })
  const courseSkills = new Set((await SELECT.from(`${NS}.PassportSkills`).columns('skill').where({ candidate_ID: candidateID })).map((r) => r.skill))
  const rows = result.skills
    .filter((s) => !courseSkills.has(s.skill))
    .map((s) => ({ candidate_ID: candidateID, skill: s.skill, family: s.family, source: s.source, confidence: s.confidence, evidence: s.evidence }))
  if (rows.length) await INSERT.into(`${NS}.PassportSkills`).entries(rows)

  const life = rows.filter((r) => r.source === 'LifeExperience').length
  await bus.emit('Skills Discovery', 'passport.updated', applicationID, `${rows.length + courseSkills.size} skills (${life} from life experience) · ${engine}`)
  return { ...result, engine }
}

const getPassport = (candidateID) => SELECT.from(`${NS}.PassportSkills`).where({ candidate_ID: candidateID }).orderBy('confidence desc', 'skill')

module.exports = { discover, buildPassport, getPassport, loadTaxonomy, CONF }
