const cds = require('@sap/cds')
const pipeline = require('./pipeline')

module.exports = class RecruiterService extends cds.ApplicationService {
  init() {
    const NS = 'sap.lings.matching'
    const { Applications } = this.entities
    const audit = (application_ID, action, details) =>
      INSERT.into(`${NS}.AuditLog`).entries({ application_ID, action, details })

    const setStatus = (status, allowedFrom) => async (req) => {
      const ID = req.params[0].ID ?? req.params[0]
      const app = await SELECT.one.from(`${NS}.Applications`).where({ ID })
      if (!app) return req.reject(404)
      if (!allowedFrom.includes(app.status)) return req.reject(409, `Cannot ${status.toLowerCase()} an application in status ${app.status}`)
      await UPDATE(`${NS}.Applications`, ID).with({ status })
      await audit(ID, status, `by ${req.user.id}`)
      req.info(`${app.alias} → ${status}`)
      return SELECT.one.from(Applications).where({ ID })
    }

    this.on('shortlist', Applications, setStatus('SHORTLISTED', ['MASKED', 'REJECTED']))
    this.on('rejectApplication', Applications, setStatus('REJECTED', ['MASKED', 'SHORTLISTED']))

    // Blind-until-shortlist: identity is released only after a skills-based decision
    this.on('revealIdentity', Applications, async (req) => {
      const ID = req.params[0].ID ?? req.params[0]
      const app = await SELECT.one.from(`${NS}.Applications`).where({ ID })
      if (!app) return req.reject(404)
      if (!['SHORTLISTED', 'REVEALED'].includes(app.status))
        return req.reject(403, 'Identity stays hidden until the candidate is shortlisted on skills.')
      const c = await SELECT.one.from(`${NS}.Candidates`).columns('fullName', 'email').where({ ID: app.candidate_ID })
      await UPDATE(`${NS}.Applications`, ID).with({ status: 'REVEALED' })
      await audit(ID, 'IDENTITY_REVEALED', `to ${req.user.id}`)
      const msg = `${app.alias} is ${c.fullName} <${c.email}>. This reveal has been logged.`
      req.info(msg)
      return msg
    })

    this.on('rematchJob', async (req) => {
      const apps = await SELECT.from(`${NS}.Applications`).columns('ID').where({ job_ID: req.data.jobID })
      for (const a of apps) await pipeline.processApplication(a.ID)
      return apps.length
    })

    return super.init()
  }
}
