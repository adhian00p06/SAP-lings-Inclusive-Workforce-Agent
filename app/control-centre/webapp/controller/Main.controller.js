sap.ui.define(['sap/ui/core/mvc/Controller', 'sap/ui/model/json/JSONModel', 'sap/m/MessageToast', 'sap/m/MessageBox'], function (Controller, JSONModel, MessageToast, MessageBox) {
  'use strict'

  const SAMPLE_AD = 'We are looking for a young, energetic rockstar developer to join our dominant sales-tech team. A B.Tech degree is mandatory and candidates from tier-1 colleges (IIT/NIT) are preferred. He should have continuous employment with no career gaps and be a native English speaker who is a great culture fit. Immediate joiners only.'

  const lakh = (v) => (v == null ? '—' : (v / 1e5).toFixed(1))
  const inr = (v) => {
    if (v == null) return '—'
    if (v === 0) return '₹0'
    if (v >= 1e7) return `₹${(v / 1e7).toFixed(2)}\u00a0Cr`
    if (v >= 1e5) return `₹${(v / 1e5).toFixed(1)}\u00a0L`
    return `₹${Math.round(v).toLocaleString('en-IN')}`
  }
  const SETTING_KEYS = ['shortlistThreshold', 'amberThreshold', 'relatedSkillCredit', 'useEvidenceStrength', 'hideNameContact', 'hideAgeFamily', 'hideGender', 'hideLocation', 'hideInstitution', 'hideCredentials', 'hideDatesAndGaps', 'traditionalRequiresDegree', 'traditionalTopTierOnly', 'traditionalMaxGapMonths', 'extraDaysIfFiltered', 'rampUpProductivity']
  const SIM_KEYS = ['traditionalRequiresDegree', 'traditionalTopTierOnly', 'traditionalMaxGapMonths', 'extraDaysIfFiltered']
  const AGENT = {
    'Skills Discovery': ['Agent 1 · Skills Discovery', 'sap-icon://badge'],
    'Learning Pathway': ['Agent 2 · Learning Pathway', 'sap-icon://learning-assistant'],
    'Inclusive Matching': ['Agent 3 · Inclusive Matching', 'sap-icon://hide'],
    'Operational Readiness': ['Agent 4 · Operational Readiness', 'sap-icon://business-objects-experience'],
    'Config & Policy': ['Hiring rules', 'sap-icon://action-settings'],
    Orchestrator: ['Orchestrator', 'sap-icon://process']
  }
  const RISK = { HIGH: ['At risk', 'Error'], AVOIDED: ['Delay avoided', 'Success'], LOW: ['On track', 'Information'] }

  return Controller.extend('saplings.controlcentre.controller.Main', {
    onInit() {
      this.model = new JSONModel({ tab: 'impact', r: { rows: [], totals: {} }, s: {}, events: [], ad: SAMPLE_AD, adResult: null, busy: false })
      this.getView().setModel(this.model)
      this.onRefresh()
    },

    onHome() {
      window.location.href = '/'
    },

    async _call(path, opts = {}) {
      const send = (auth) => fetch(path, { credentials: 'same-origin', ...opts, headers: Object.assign({ 'Content-Type': 'application/json' }, auth ? { Authorization: 'Basic ' + btoa('leader:leader') } : {}) })
      let r = await send(false)
      // Demo only (mocked users): if the browser has no leader login, sign in as the demo leader automatically
      if (r.status === 401 || r.status === 403) r = await send(true)
      if (r.status === 401 || r.status === 403) throw new Error('Please log in as leader / leader (or hradmin / hradmin). Open /control/Settings in a new tab once to get the login prompt, then refresh.')
      const d = r.status === 204 ? {} : await r.json()
      if (!r.ok) throw new Error((d.error && d.error.message) || r.statusText)
      return d
    },

    async _loadReadiness() {
      const r = await this._call('/control/readiness()')
      r.totals.costL = lakh(r.totals.costOfBiasAvoided)
      r.totals.hireNowL = lakh(r.totals.hireNowSaving)
      r.rows.forEach((x) => {
        x.costLabel = inr(x.costOfBias)
        x.hireNowLabel = inr(x.hireNowCost)
        x.waitLabel = inr(x.waitCost)
        ;[x.riskLabel, x.riskState] = RISK[x.risk] || [x.risk, 'None']
      })
      this.model.setProperty('/r', r)
    },

    async onRefresh() {
      try {
        const [s, ev] = await Promise.all([this._call('/control/Settings(1)'), this._call('/control/AgentEvents?$top=80')])
        s.relatedSkillCredit = Number(s.relatedSkillCredit)
        s.rampUpProductivity = Number(s.rampUpProductivity)
        ev.value.forEach((e) => {
          const a = AGENT[e.agent] || [e.agent, 'sap-icon://message-information']
          e.title = `${a[0]}: ${e.event}`
          e.icon = a[1]
          e.time = new Date(e.createdAt).toLocaleTimeString()
        })
        this.model.setProperty('/s', s)
        this.model.setProperty('/events', ev.value)
        await this._loadReadiness()
      } catch (err) {
        MessageBox.error(err.message)
      }
    },

    _body(keys) {
      const s = this.model.getProperty('/s')
      const body = {}
      keys.forEach((k) => (body[k] = typeof s[k] === 'string' && s[k] !== '' && !isNaN(s[k]) ? Number(s[k]) : s[k]))
      return body
    },

    // Agent 4 is computed live, so the old-filter switches only need a save + recompute
    async onSimulate() {
      clearTimeout(this._t)
      this._t = setTimeout(async () => {
        try {
          await this._call('/control/Settings(1)', { method: 'PATCH', body: JSON.stringify(this._body(SIM_KEYS)) })
          await this._loadReadiness()
        } catch (err) {
          MessageBox.error(err.message)
        }
      }, 250)
    },

    async onSaveSettings() {
      this.model.setProperty('/busy', true)
      try {
        await this._call('/control/Settings(1)', { method: 'PATCH', body: JSON.stringify(this._body(SETTING_KEYS)) })
        const n = await this._call('/control/applySettings', { method: 'POST', body: '{}' })
        await this.onRefresh()
        MessageToast.show(`Saved. ${n.value} applications re-checked by all agents.`)
      } catch (err) {
        MessageBox.error(err.message)
      } finally {
        this.model.setProperty('/busy', false)
      }
    },

    async onCheckAd() {
      try {
        const d = await this._call('/control/checkJobAd', { method: 'POST', body: JSON.stringify({ text: this.model.getProperty('/ad') }) })
        d.state = d.inclusivityScore >= 80 ? 'Success' : d.inclusivityScore >= 50 ? 'Warning' : 'Error'
        this.model.setProperty('/adResult', d)
      } catch (err) {
        MessageBox.error(err.message)
      }
    },

    onCopy() {
      const t = this.model.getProperty('/adResult/fairerVersion')
      try {
        navigator.clipboard.writeText(t).then(() => MessageToast.show('Fairer version copied'))
      } catch (e) {
        MessageToast.show('Copy not available here; select the text instead')
      }
    },

    onUseFair() {
      this.model.setProperty('/ad', this.model.getProperty('/adResult/fairerVersion'))
      this.onCheckAd()
    }
  })
})
