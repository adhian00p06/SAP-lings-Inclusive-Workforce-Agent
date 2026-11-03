/**
 * OPTIONAL: SAP Generative AI Hub (SAP AI Core – Orchestration service).
 *
 * Why use it on top of the offline rules?
 *   1. SAP Data Privacy Integration (DPI) masking catches names, universities,
 *      locations, gender, ethnicity, religion … that a regex list misses.
 *   2. The LLM reads messy, unstructured résumés and returns skills + evidence
 *      as JSON, which the offline dictionary can't do for unseen phrasing.
 *
 * The text sent here has ALREADY been masked by masker.js, and DPI masks it
 * again inside SAP's orchestration pipeline before the LLM sees it.
 *
 * Enable by putting your AI Core service key in .env:
 *   AICORE_SERVICE_KEY='{"clientid":"…","clientsecret":"…","url":"…","serviceurls":{"AI_API_URL":"…"}}'
 *   AI_MODEL=gpt-4.1-mini          (any model deployed in your AI Core instance)
 *   AI_RESOURCE_GROUP=default
 */
require('dotenv').config({ quiet: true })

// Prompt kept deliberately short: fewer tokens, lower cost, less drift.
// Rules map 1:1 to what the downstream code needs – nothing decorative.
const SYSTEM_PROMPT = `Extract skills from an anonymised résumé. Return JSON only:
{"skills":[{"name":string,"source":"Project|Work|Certificate|LifeExperience|Claimed","evidence":string}],"summary":string}
Rules:
- max 15 skills; evidence = shortest phrase from the text that proves it.
- source: Project/Work if shown by doing, Certificate if only certified, Claimed if only stated.
- LifeExperience: transferable skills from activities outside jobs (caregiving, volunteering, running a family business). Credit activities, never status (parent, age, marital).
- summary: 2 neutral sentences on what the person has done.
- Never mention or guess name, age, gender, college, degree, location, family or career gaps. Keep [PLACEHOLDERS].`

let client = null

function enabled() {
  const mode = (process.env.MASKING_MODE || 'auto').toLowerCase()
  if (mode === 'local') return false
  return !!process.env.AICORE_SERVICE_KEY || /"aicore"/.test(process.env.VCAP_SERVICES || '')
}

function getClient() {
  if (client) return client
  const { OrchestrationClient, buildDpiMaskingProvider } = require('@sap-ai-sdk/orchestration')
  client = new OrchestrationClient(
    {
      promptTemplating: {
        model: {
          name: process.env.AI_MODEL || 'gpt-4.1-mini',
          params: { temperature: 0, max_tokens: 500 }
        },
        prompt: {
          template: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: '{{?resume}}' }
          ],
          response_format: { type: 'json_object' }
        }
      },
      masking: {
        masking_providers: [
          buildDpiMaskingProvider({
            method: 'anonymization',
            entities: [
              'profile-person',
              'profile-university',
              'profile-location',
              'profile-address',
              'profile-email',
              'profile-phone',
              'profile-url',
              'profile-gender',
              'profile-pronouns-gender',
              'profile-nationality',
              'profile-ethnicity',
              'profile-religious-group',
              'profile-sensitive-data'
            ]
          })
        ]
      }
    },
    { resourceGroup: process.env.AI_RESOURCE_GROUP || 'default' }
  )
  return client
}

/**
 * @returns {Promise<{skills:{name:string,evidence:string}[], summary:string, tokens:number}|null>}
 *          null when GenAI Hub is not configured or the call fails (caller falls back).
 */
async function analyse(maskedResume) {
  if (!enabled()) return null
  try {
    const res = await getClient().chatCompletion({ placeholderValues: { resume: maskedResume } })
    const json = JSON.parse(res.getContent() || '{}')
    return {
      skills: Array.isArray(json.skills) ? json.skills : [],
      summary: typeof json.summary === 'string' ? json.summary : '',
      tokens: res.getTokenUsage?.()?.total_tokens || 0
    }
  } catch (e) {
    console.warn('[genai] falling back to offline engine:', e.message)
    return null
  }
}

module.exports = { analyse, enabled, SYSTEM_PROMPT }
