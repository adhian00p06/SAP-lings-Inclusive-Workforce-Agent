/**
 * Life-to-work translator (Agent 1).
 *
 * Turns what people DID outside a job into workplace skills:
 *   "ran my family's shop"           → Inventory Management, Customer Service, Bookkeeping
 *   "cared for my parents"           → Scheduling & Coordination, Crisis Management
 *   "treasurer of a self-help group" → Bookkeeping, Stakeholder Management
 *
 * Rule of the game: credit for ACTIVITIES, never for STATUS.
 * "Mother of two", age, marital status etc. never earn (or lose) anything –
 * otherwise the fairness receipt would catch us.
 *
 * Runs on the raw text but only ever outputs a skill name + a neutral label,
 * so no personal detail leaks into the passport.
 */
const RULES = [
  {
    label: 'Caregiving',
    re: /\b(?:cared|caring|care)\s+for\b|\bcaregiv\w*|\blooked\s+after\b/i,
    skills: ['Scheduling & Coordination', 'Crisis Management']
  },
  {
    label: 'Ran a family business',
    re: /\b(?:ran|run|running|managed|helped\s+run)\s+(?:my|our|the|a)\s+(?:family'?s?\s+)?(?:shop|store|business|kirana|stall)\b/i,
    skills: ['Inventory Management', 'Customer Service', 'Bookkeeping']
  },
  {
    label: 'Managed household finances',
    re: /\bmanag\w*\s+(?:the\s+)?(?:household|home|family)\s+(?:budget|finances|accounts)\b/i,
    skills: ['Budgeting']
  },
  {
    label: 'Volunteering / community role',
    re: /\bvolunteer\w*|\btreasurer\b|\bself-help\s+group\b|\bNGO\b|\bcommunity\s+(?:group|centre|center)\b/i,
    skills: ['Stakeholder Management']
  },
  {
    label: 'Kept accounts for a group',
    re: /\b(?:treasurer|kept|keeping|maintained)\b[^.]{0,60}\baccounts?\b/i,
    skills: ['Bookkeeping']
  },
  {
    label: 'Teaching / mentoring',
    re: /\b(?:taught|teach\w*|tutor\w*|mentor\w*|coach\w*)\b/i,
    skills: ['Mentoring & Training']
  },
  {
    label: 'Organised events',
    re: /\borgani[sz]\w*\b[^.]{0,40}\b(?:events?|festivals?|camps?|drives?|meet-?ups?)\b/i,
    skills: ['Scheduling & Coordination']
  }
]

function lifeSkills(rawText = '', familyOf = {}) {
  const out = new Map()
  for (const r of RULES) {
    if (!r.re.test(rawText)) continue
    for (const skill of r.skills) {
      if (!out.has(skill)) {
        out.set(skill, {
          skill,
          family: familyOf[skill] || 'people',
          source: 'LifeExperience',
          confidence: 0.6,
          evidence: `Life experience: ${r.label.toLowerCase()}`
        })
      }
    }
  }
  return [...out.values()]
}

module.exports = { lifeSkills, RULES }
