/** Config & Policy: one row in the Settings table, editable from the Control Centre. */
const cds = require('@sap/cds')
const { DEFAULTS } = require('./matcher')

async function getSettings() {
  const row = await SELECT.one.from('sap.lings.matching.Settings').where({ ID: 1 })
  const s = { ...DEFAULTS, ...(row || {}) }
  for (const k of ['relatedSkillCredit', 'rampUpProductivity']) if (s[k] != null) s[k] = Number(s[k])
  return s
}

module.exports = { getSettings }
