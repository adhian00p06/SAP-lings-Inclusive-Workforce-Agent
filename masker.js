/**
 * Data Masking Layer (offline, deterministic).
 *
 * Removes identity AND pedigree signals from unstructured résumé text:
 * who you are (name, contact, gender, age, family, location) and the
 * proxies hiring filters on (college, degree, grades, grad year, career-gap dates).
 *
 * Skills, projects, tools and employers are deliberately kept: those are the
 * evidence the recruiter should judge on.
 *
 * When SAP Generative AI Hub is configured, srv/lib/genai.js additionally runs
 * SAP Data Privacy Integration masking. This layer always runs first, so the
 * prototype works offline and nothing unmasked ever reaches an LLM.
 */

const CITIES = [
  'Bangalore', 'Bengaluru', 'Mumbai', 'New Delhi', 'Delhi', 'Chennai', 'Hyderabad', 'Pune',
  'Kolkata', 'Ahmedabad', 'Jaipur', 'Lucknow', 'Patna', 'Bhopal', 'Indore', 'Kochi', 'Cochin',
  'Coimbatore', 'Mysuru', 'Mysore', 'Chandigarh', 'Nagpur', 'Ranchi', 'Guwahati', 'Bhubaneswar',
  'Noida', 'Gurgaon', 'Gurugram', 'Thiruvananthapuram', 'Trivandrum', 'Visakhapatnam', 'Vizag',
  'Surat', 'Kanpur', 'Varanasi', 'Dehradun', 'Raipur', 'Madurai', 'Mangaluru', 'Mangalore'
]

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Each rule: category shown in the Bias Shield, regex, replacement. Order matters. */
function buildRules(ctx = {}) {
  const rules = []

  // ── contact details ─────────────────────────────────────────
  rules.push(['Contact details', /[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[EMAIL]'])
  rules.push(['Contact details', /\b(?:https?:\/\/)?(?:www\.)?(?:github|gitlab|linkedin|twitter|x)\.com\/[\w\-/.]+/gi, '[PROFILE LINK]'])
  rules.push(['Contact details', /\bhttps?:\/\/\S+/gi, '[LINK]'])
  rules.push(['Contact details', /(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9}\d\b/g, '[PHONE]'])

  // ── the person's own name (from the structured form field) ──
  if (ctx.fullName) {
    rules.push(['Name', new RegExp(`\\b${esc(ctx.fullName.trim())}\\b`, 'gi'), '[CANDIDATE]'])
    for (const part of ctx.fullName.split(/\s+/).filter((p) => p.length > 1)) {
      rules.push(['Name', new RegExp(`\\b${esc(part)}\\b`, 'gi'), '[CANDIDATE]'])
    }
  }
  rules.push(['Name', /\b(?:Mr|Mrs|Ms|Miss|Mx|Dr)\.?\s+(?=[A-Z[])/g, ''])

  // ── pedigree: institution, degree, grades, rank, grad year ──
  if (ctx.college) rules.push(['College / institution', new RegExp(esc(ctx.college.trim()), 'gi'), '[INSTITUTION]'])
  rules.push(['College / institution', /\b(?:IIT|NIT|IIIT|IIM|BITS)(?:\s+[A-Z][a-z]+)?\b/g, '[INSTITUTION]'])
  rules.push([
    'College / institution',
    /\b(?:[A-Z][\w&.-]*\s+){0,5}(?:University|College|Institute|Polytechnic|Academy)(?:\s+of(?:\s+(?:and\s+)?[A-Z][\w&.-]*)+)?(?:,\s*[A-Z][a-z]+)?/g,
    '[INSTITUTION]'
  ])
  rules.push(['College / institution', /\bUniversity\s+of\s+[A-Z][a-z]+/g, '[INSTITUTION]'])

  rules.push(['Degree / credential', /\b(?:Bachelor|Master)(?:'s)?\s+(?:of|in)\s+(?:[A-Z][a-z]+\s?)+/g, '[CREDENTIAL] '])
  rules.push([
    'Degree / credential',
    /\b(?:B\.?\s?Tech|M\.?\s?Tech|B\.E\.?|BE|M\.E\.|B\.?\s?Sc|M\.?\s?Sc|B\.?\s?Com|M\.?\s?Com|B\.A\.|BCA|MCA|MBA|PGDM|Ph\.?\s?D\.?|Class\s+(?:XII|X|12th|10th))(?![\w])(?:\s+(?:in|from)\s+(?:[A-Z][a-z]+\s?)+)?/g,
    '[CREDENTIAL] '
  ])
  rules.push(['Degree / credential', /\b(?:diploma|12th\s+pass|high\s+school)\b/gi, '[CREDENTIAL]'])
  rules.push(['Degree / credential', /\b(?:no|without\s+an?|lack\s+of\s+an?)\s+(?:formal\s+)?(?:college\s+|university\s+)?degree\b/gi, '[CREDENTIAL]'])
  rules.push(['Degree / credential', /\bdropped\s+out(?:\s+of\s+[\w\s]+?)?(?=[,.;)]|\s+in\b|$)/gi, '[CREDENTIAL]'])
  rules.push(['Degree / credential', /\bself[-\s]taught\b/gi, '[CREDENTIAL]'])
  rules.push(['Grades / rank', /\b(?:C?GPA|percentage|aggregate)\s*(?:of\s*)?[:\-]?\s*\d+(?:\.\d+)?\s*(?:\/\s*\d+|%)?/gi, '[ACADEMIC SCORE]'])
  rules.push(['Grades / rank', /\b(?:JEE|GATE|CAT)?\s*(?:AIR|all[-\s]india\s+rank|rank)\s*[:#]?\s*\d+/gi, '[ACADEMIC SCORE]'])
  rules.push(['Graduation year', /\b(?:graduated|graduating|passed\s+out|class\s+of|batch\s+of|batch)\s*(?:in\s*)?(?:19|20)\d{2}\b/gi, '[GRADUATION]'])

  // ── age & family ────────────────────────────────────────────
  rules.push(['Age', /\b(?:aged?\s*[:\-]?\s*\d{2}|\d{2}\s*(?:years?|yrs?)[\s-]*old|\d{2}-year-old|born\s+(?:in|on)\s+[^.,;]+|DOB\s*[:\-]?\s*[^,;\n]+)/gi, '[AGE]'])
  rules.push([
    'Family / marital status',
    /\b(?:married|unmarried|single\s+parent|divorced|widowed|mother(?:\s+of\s+\w+)?|father(?:\s+of\s+\w+)?|husband|wife|kids?|children|daughters?|sons?|pregnan\w*|maternity|paternity|parents)\b/gi,
    '[PERSONAL]'
  ])

  // ── career break (the gap itself; total experience is kept separately) ──
  rules.push([
    'Career break',
    /\b(?:(?:career|personal|family|long)\s+(?:break|gap)|sabbatical|took\s+(?:a\s+)?(?:time\s+off|break)|time\s+off)\b[^.;]*/gi,
    '[CAREER BREAK]'
  ])
  rules.push(['Dates (reveal age / gaps)', /\b(?:19|20)\d{2}\s*(?:–|—|-|to)\s*(?:(?:19|20)\d{2}|present|now|current|today)\b/gi, '[DATES]'])
  rules.push(['Dates (reveal age / gaps)', /\b(?:19|20)\d{2}\b/g, '[YEAR]'])

  rules.push(['Age', /(?<=\[CANDIDATE\][,|\s(]+)\d{2}(?=\s*[,|)])/g, '[AGE]'])

  // ── location ────────────────────────────────────────────────
  const cities = [...new Set([...(ctx.city ? [ctx.city] : []), ...CITIES])]
  rules.push(['Location', new RegExp(`\\b(?:${cities.map(esc).join('|')})\\b`, 'gi'), '[LOCATION]'])

  // ── gender ──────────────────────────────────────────────────
  rules.push(['Gender', /\b(?:female|male|woman|women's|women|man|men's|girl|boy|lady|ladies|gentleman)\b/gi, '[GENDER]'])
  return rules
}

const PRONOUNS = {
  she: 'they', he: 'they', her: 'their', his: 'their', him: 'them',
  hers: 'theirs', herself: 'themself', himself: 'themself'
}

function neutralisePronouns(text, counter) {
  return text.replace(/\b(she|he|her|his|him|hers|herself|himself)\b/gi, (m) => {
    counter.n++
    const r = PRONOUNS[m.toLowerCase()]
    return m[0] === m[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r
  })
}

/**
 * Relevant experience in years, computed BEFORE masking.
 * Year ranges that sit next to "break / gap / sabbatical / care" are ignored,
 * so a career break neither shows up nor lowers anything.
 */
function relevantExperienceYears(text = '') {
  const now = new Date().getFullYear()
  const intervals = []
  const BREAK = /\b(break|gap|sabbatical|time off|leave)\b/i
  const range = /\b((?:19|20)\d{2})\s*(?:–|—|-|to)\s*((?:19|20)\d{2}|present|now|current|today)\b/gi
  const since = /\bsince\s+((?:19|20)\d{2})\b/gi
  const before = (i) => text.slice(Math.max(0, i - 30), i).split(/[.;]/).pop()
  let m
  while ((m = range.exec(text))) {
    if (BREAK.test(before(m.index))) continue // a career break is not counted… nor penalised
    intervals.push([+m[1], /\d/.test(m[2]) ? +m[2] : now])
  }
  while ((m = since.exec(text))) {
    if (BREAK.test(before(m.index))) continue
    intervals.push([+m[1], now])
  }
  intervals.sort((a, b) => a[0] - b[0])
  let total = 0
  let cur = null
  for (const iv of intervals) {
    if (!cur || iv[0] > cur[1]) {
      if (cur) total += cur[1] - cur[0]
      cur = [...iv]
    } else cur[1] = Math.max(cur[1], iv[1])
  }
  if (cur) total += cur[1] - cur[0]
  const stated = [...text.matchAll(/\b(\d{1,2})\+?\s*years?\s+of\s+experience/gi)].map((x) => +x[1])
  return Math.max(total, ...stated, 0)
}

/**
 * @returns {{ text: string, removed: Record<string, number>, total: number }}
 */
/**
 * Which categories each Settings switch controls (Config & Policy service).
 * HR can, for example, reveal credentials for roles that legally need one.
 */
const POLICY_CATEGORIES = {
  hideNameContact: ['Contact details', 'Name'],
  hideAgeFamily: ['Age', 'Family / marital status'],
  hideGender: ['Gender'],
  hideLocation: ['Location'],
  hideInstitution: ['College / institution'],
  hideCredentials: ['Degree / credential', 'Grades / rank', 'Graduation year'],
  hideDatesAndGaps: ['Career break', 'Dates (reveal age / gaps)']
}

function disabledCategories(policy = {}) {
  const off = new Set()
  for (const [flag, cats] of Object.entries(POLICY_CATEGORIES)) if (policy[flag] === false) cats.forEach((c) => off.add(c))
  return off
}

function mask(text = '', ctx = {}, policy = {}) {
  let out = String(text)
  const removed = {}
  const off = disabledCategories(policy)
  for (const [category, re, replacement] of buildRules(ctx).filter(([c]) => !off.has(c))) {
    out = out.replace(re, (...args) => {
      removed[category] = (removed[category] || 0) + 1
      return replacement
    })
  }
  const counter = { n: 0 }
  if (!off.has('Gender')) out = neutralisePronouns(out, counter)
  if (counter.n) removed['Gender'] = (removed['Gender'] || 0) + counter.n

  // tidy: merge repeated placeholders, stray punctuation, whitespace
  out = out
    .replace(/(\[[A-Z /]+\])(?:[\s,|·—-]*\1)+/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.;])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()

  const total = Object.values(removed).reduce((a, b) => a + b, 0)
  return { text: out, removed, total }
}

module.exports = { mask, relevantExperienceYears, POLICY_CATEGORIES }
