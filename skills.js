/**
 * Offline skill extractor (Agent 1): finds taxonomy skills in MASKED text,
 * keeps the strongest sentence that proves each one, and grades the evidence.
 */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function compile(taxonomy) {
  return taxonomy.map((t) => {
    const terms = [t.skill, ...(t.synonyms || '').split('|')].map((x) => x.trim()).filter(Boolean)
    const re = new RegExp(`(?<![\\w.])(?:${terms.map(esc).join('|')})(?![\\w])`, 'i')
    return { ...t, re }
  })
}

// Evidence strength, strongest first. "Proof over claims".
const SOURCES = [
  ['Project', 0.95, /\b(?:built|build|developed|created|designed|contribut\w*|deployed|shipped|open-source|wrote|implemented|set up|automated|analys\w*|analyz\w*|cleaned|applied)\b/i],
  ['Work', 0.85, /\b(?:analyst|developer|engineer|accountant|intern|freelance|consultant|worked|uses?\s+\w+\s+daily)\b/i],
  ['Claimed', 0.5, /\b(?:familiar|basic|currently\s+learning|learning\s+(?!journey)|knowledge\s+of|comfortable|exposure|coursework|aware)\b/i],
  ['Certificate', 0.7, /\b(?:certificate|certified|certification|learning\s+journey|completed|course)\b/i]
]

function grade(sentence) {
  for (const [source, confidence, re] of SOURCES) if (re.test(sentence)) return { source, confidence }
  return { source: 'Claimed', confidence: 0.6 } // mentioned without context
}

function extractSkills(maskedText, taxonomy) {
  const sentences = maskedText.split(/(?<=[.;!?])\s+/)
  const found = []
  for (const t of compile(taxonomy)) {
    let best = null
    for (const s of sentences) {
      if (!t.re.test(s)) continue
      const g = grade(s)
      if (!best || g.confidence > best.confidence) best = { ...g, evidence: s.trim().slice(0, 300) }
    }
    if (best) found.push({ skill: t.skill, family: t.family, ...best })
  }
  return found
}

function normalise(name, taxonomy) {
  for (const t of compile(taxonomy)) if (t.re.test(name)) return t
  return null
}

module.exports = { extractSkills, normalise, grade }
