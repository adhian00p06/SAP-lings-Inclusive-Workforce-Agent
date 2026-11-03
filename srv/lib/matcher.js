/**
 * Skills-only matching (used by Agent 3, and by Agent 2 for "what-if").
 * Inputs are job skills + candidate skills + settings – nothing about identity.
 *
 *   full credit     – skill held with strong evidence (project / work / course)
 *   evidence factor – weaker evidence (certificate, life experience, a bare claim)
 *                     earns proportionally less, when settings.useEvidenceStrength
 *   related credit  – a skill in the same family earns settings.relatedSkillCredit
 */
const DEFAULTS = { shortlistThreshold: 70, amberThreshold: 45, relatedSkillCredit: 0.5, useEvidenceStrength: true }

function factor(skill, settings) {
  if (!settings.useEvidenceStrength) return 1
  const c = Number(skill.confidence ?? 0.95)
  return c >= 0.8 ? 1 : c
}

function match(jobSkills, candidateSkills, familyOf, settings = {}) {
  const s = { ...DEFAULTS, ...settings }
  const best = {} // skill (lower-case) → best factor
  const bestFamily = {} // family → best factor
  for (const k of candidateSkills) {
    const f = factor(k, s)
    const key = k.skill.toLowerCase()
    best[key] = Math.max(best[key] || 0, f)
    if (k.family) bestFamily[k.family] = Math.max(bestFamily[k.family] || 0, f)
  }

  let earned = 0
  let total = 0
  const proven = []
  const weak = []
  const related = []
  const gaps = []
  let mustHave = 0
  let mustHaveMet = 0

  for (const js of jobSkills) {
    const w = js.weight || 1
    total += w
    if (js.mustHave) mustHave++
    const own = best[js.skill.toLowerCase()] || 0
    const rel = familyOf[js.skill] ? (bestFamily[familyOf[js.skill]] || 0) * Number(s.relatedSkillCredit) : 0
    const credit = Math.max(own, rel)
    earned += w * credit
    if (own >= 1) {
      proven.push(js.skill)
      if (js.mustHave) mustHaveMet++
    } else if (own > 0 && own >= rel) {
      weak.push(js.skill)
      if (js.mustHave) mustHaveMet++
    } else if (rel > 0) related.push(js.skill)
    else gaps.push(js.skill)
  }

  const score = total ? Math.round((earned / total) * 100) : 0
  const parts = []
  if (proven.length) parts.push(`Proven: ${proven.join(', ')}`)
  if (weak.length) parts.push(`Weaker evidence: ${weak.join(', ')}`)
  if (related.length) parts.push(`Related skill only: ${related.join(', ')}`)
  if (gaps.length) parts.push(`Not yet shown: ${gaps.join(', ')}`)

  return {
    score,
    criticality: score >= s.shortlistThreshold ? 3 : score >= s.amberThreshold ? 2 : 1,
    mustHaveCoverage: `${mustHaveMet}/${mustHave}`,
    explanation: parts.join(' · '),
    // everything that is not fully proven is a learning opportunity for Agent 2
    missing: [...weak, ...related, ...gaps]
  }
}

module.exports = { match, DEFAULTS }
