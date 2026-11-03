/**
 * Job-ad checker (Agent 3 extension): bias starts before anyone applies.
 * Flags wording that discourages women, older people, returners or
 * non-credentialed talent, explains why, and writes a fairer version.
 *
 * Each check: [category, regex, suggestion, replacement]
 *   replacement '' removes the phrase; a string or function rewrites it.
 */
const CHECKS = [
  ['Age bias', /\b(?:young\s+and\s+energetic|young|youthful|fresh\s+graduates?\s+only|digital\s+natives?|recent\s+graduates?\s+only)\b/gi, 'Describe the skills needed, not the age', 'motivated'],
  ['Age bias', /\b(?:below|under)\s+\d{2}(?:\s+years)?\b/gi, 'Age limits exclude experienced people', ''],
  ['Gender-coded', /\brock\s?stars?\b|\bninjas?\b|\bgurus?\b/gi, 'Gender-coded slang puts many women off applying', 'skilled'],
  ['Gender-coded', /\b(?:dominant|aggressive)\b/gi, 'Gender-coded words put many women off applying', 'ambitious'],
  ['Gender-coded', /\bmanpower\b/gi, 'Use neutral words', 'workforce'],
  ['Gender-coded', /\b(?:chairman|salesman)\b/gi, 'Use neutral job titles', (m) => (/chair/i.test(m) ? 'chairperson' : 'salesperson')],
  ['Gendered pronoun', /\b(?:he|she)\s+(?:should|must|will)\b/gi, 'Address the reader directly', (m) => 'you ' + m.split(/\s+/).pop()],
  ['Gendered pronoun', /\b(?:his|her)\b/gi, 'Use "your" or "their"', 'your'],
  ['Gender preference', /\b(?:male|female)\s+candidates?\s+(?:only|preferred)\b/gi, 'A gender preference is discriminatory', ''],
  ['Pedigree filter', /\b(?:an?\s+)?(?:B\.?\s?Tech|B\.?E\.?|engineering)?\s*degree\s+(?:is\s+)?(?:mandatory|compulsory|required)\b/gi, 'Ask for the skill, not the certificate', 'a degree or equivalent proven experience (projects, open source, work) is welcome'],
  ['Pedigree filter', /\b(?:and\s+)?candidates\s+from\s+(?:tier[-\s]?1|premier|top)\s+(?:colleges?|institutes?)[^.]*?(?:are\s+)?preferred\b/gi, 'College rank says little about ability', ''],
  ['Pedigree filter', /\btier[-\s]?1\s+(?:colleges?|institutes?)(?:\s+only)?\b|\bIIT\s*\/\s*NIT\b|\bpremier\s+institutes?\b|\btop\s+colleges?\s+only\b/gi, 'College rank says little about ability', ''],
  ['Excludes returners', /\b(?:have\s+)?continuous\s+employment(?:\s+with\s+no\s+(?:career\s+)?gaps?)?\b|\bno\s+(?:career\s+)?gaps?\b|\bwithout\s+breaks?\b/gi, 'Career breaks are normal; judge current skills', 'have relevant experience (career breaks welcome)'],
  ['Excludes returners', /\bimmediate\s+joiners?\s+only\b/gi, 'Shuts out people serving notice or returning', 'flexible start dates'],
  ['Language / origin', /\bnative\s+(?:English\s+)?speakers?\b|\bmother\s+tongue\b/gi, 'Say the level needed instead', 'fluent English speaker'],
  ['Language / origin', /\blocal\s+candidates?\s+only\b/gi, 'Excludes people willing to relocate', ''],
  ['Vague "fit"', /\b(?:a\s+)?(?:great\s+)?culture\s+fit\b/gi, '"Culture fit" often hides bias; name the values', 'aligned with our values of ownership and collaboration']
]

function checkJobAd(text = '') {
  const issues = []
  for (const [category, re, suggestion] of CHECKS) {
    for (const m of text.matchAll(re)) {
      const phrase = m[0].trim()
      // skip a phrase already covered by a longer flagged phrase
      if (phrase && !issues.some((i) => i.phrase.toLowerCase().includes(phrase.toLowerCase()))) issues.push({ phrase, category, suggestion })
    }
  }
  // fairer version
  let fair = text
  for (const [, re, , replacement] of CHECKS) fair = fair.replace(re, (m) => (typeof replacement === 'function' ? replacement(m) : replacement))
  fair = fair
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/\b(\w+)\s+\1\b/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\./g, '.')
    .replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .trim()
  const score = Math.max(0, 100 - issues.length * 12)
  return { inclusivityScore: score, issues, fairerVersion: fair }
}

module.exports = { checkJobAd }
