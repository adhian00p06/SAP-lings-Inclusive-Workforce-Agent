const cds = require('@sap/cds')
const { readiness } = require('./agents/operational-readiness')
const { getSettings } = require('./lib/settings')
const { checkJobAd } = require('./lib/jobad')
const pipeline = require('./pipeline')
const bus = require('./lib/bus')

module.exports = class ControlService extends cds.ApplicationService {
  init() {
    // ④ Operational Readiness – computed live from the other agents' output
    this.on('readiness', async () => {
      const r = await readiness(await getSettings())
      await bus.emit('Operational Readiness', 'readiness.updated', null, `cost of bias avoided ₹${r.totals.costOfBiasAvoided.toLocaleString('en-IN')} · pool widened by ${r.totals.poolWidenedBy}`)
      return r
    })

    this.on('applySettings', async () => {
      const n = await pipeline.rescoreAll()
      await bus.emit('Config & Policy', 'settings.applied', null, `${n} applications re-processed with the new policy`)
      return n
    })

    this.on('checkJobAd', (req) => checkJobAd(req.data.text))

    // basic guard-rails on settings
    this.before('UPDATE', 'Settings', (req) => {
      const d = req.data
      if (d.shortlistThreshold != null && (d.shortlistThreshold < 1 || d.shortlistThreshold > 100)) req.reject(400, 'Shortlist threshold must be 1–100')
      if (d.relatedSkillCredit != null && (d.relatedSkillCredit < 0 || d.relatedSkillCredit > 1)) req.reject(400, 'Related-skill credit must be 0–1')
    })

    return super.init()
  }
}
