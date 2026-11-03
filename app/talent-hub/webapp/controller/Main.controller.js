sap.ui.define(['sap/ui/core/mvc/Controller', 'sap/ui/model/json/JSONModel', 'sap/m/MessageToast', 'sap/m/MessageBox'], function (Controller, JSONModel, MessageToast, MessageBox) {
  'use strict'

  // Sample people – the personas from our Round 1 deck
  const PEOPLE = [
    {
      key: 'priya', name: 'Priya, 36', tagline: 'Career returner', initials: 'PM', color: 'Accent6', button: 'Use Priya',
      story: '5-year career break. Shows how life experience becomes skills and the gap is never held against her.',
      form: {
        job: 'Data Analyst', fullName: 'Priya Menon', email: 'priya.menon@outlook.com', age: 36, gender: 'Female', city: 'Bengaluru',
        college: 'University of Kerala', highestDegree: 'B.Sc', careerGapMonths: 60, hoursPerWeek: 5, mobileOnly: true, preferredLanguage: 'English',
        resumeText: "Priya Menon, 36 years old, Bengaluru. Mother of two. Data analyst at Infosys 2012–2019: built SQL reports and Excel dashboards for finance teams. Career break 2019–2024 for family; during the break I managed the household budget and volunteered as treasurer of a local women's self-help group, keeping its accounts. In 2024–2025 completed the Google Data Analytics certificate and an SAP Analytics Cloud learning journey; built Python (pandas) notebooks analysing 2 million sales records and Tableau dashboards; applied regression and hypothesis testing."
      }
    },
    {
      key: 'kabir', name: 'Kabir, 25', tagline: 'No degree', initials: 'KS', color: 'Accent4', button: 'Use Kabir',
      story: 'Self-taught developer. Just below the shortlist, so watch the learning plan get him there in 2 courses.',
      form: {
        job: 'Full-Stack Developer', fullName: 'Kabir Shah', email: 'kabir.codes@proton.me', age: 25, gender: 'Male', city: 'Mumbai',
        college: '', highestDegree: 'Class XII', careerGapMonths: 0, hoursPerWeek: 10, mobileOnly: false, preferredLanguage: 'English',
        resumeText: 'Kabir Shah, self-taught developer from Mumbai, no formal degree (dropped out of college in 2019). Core contributor to an open-source SAP CAP plugin since 2022: wrote CDS models, Node.js handlers and OData services deployed on SAP BTP Cloud Foundry. Built a Fiori elements (SAPUI5) app for a local NGO with SAP HANA Cloud. Comfortable with JavaScript, TypeScript, Git and REST APIs. He mentors juniors on Discord.'
      }
    },
    {
      key: 'meera', name: 'Meera, 41', tagline: 'Learns on her phone, in Hindi', initials: 'MK', color: 'Accent8', button: 'Use Meera',
      story: '7-year break to care for her parents. Her learning plan only uses phone-friendly courses in Hindi.',
      form: {
        job: 'Data Analyst', fullName: 'Meera Krishnan', email: 'meera.k@gmail.com', age: 41, gender: 'Female', city: 'Hyderabad',
        college: 'Osmania University', highestDegree: 'B.Com', careerGapMonths: 84, hoursPerWeek: 4, mobileOnly: true, preferredLanguage: 'Hindi',
        resumeText: 'Meera Krishnan, aged 41, Hyderabad. Accountant 2006–2013, then a career break of seven years to care for my parents. Since 2021 freelance data work: cleaned data in Python and SQL, built Power BI stories, and taught statistics to college students. Basic Excel.'
      }
    },
    {
      key: 'own', name: 'Your own CV', tagline: 'Try anything', initials: '+', color: 'Accent10', button: 'Start blank',
      story: "Paste a real CV or LinkedIn summary, even a judge's, and see what the agents make of it.",
      form: { resumeText: '', hoursPerWeek: 6, mobileOnly: false, preferredLanguage: 'English' }
    }
  ]

  const SOURCE = {
    Project: ['Built it (project)', 'Success'],
    Work: ['Did it at work', 'Success'],
    Course: ['Course finished', 'Information'],
    Certificate: ['Certificate', 'Warning'],
    LifeExperience: ['Life experience', 'Indication05'],
    Claimed: ['Mentioned only', 'None']
  }
  const AGENT = {
    'Skills Discovery': ['Agent 1 · Skills Discovery', 'sap-icon://badge'],
    'Inclusive Matching': ['Agent 3 · Inclusive Matching', 'sap-icon://hide'],
    'Learning Pathway': ['Agent 2 · Learning Pathway', 'sap-icon://learning-assistant'],
    Orchestrator: ['Orchestrator', 'sap-icon://process']
  }
  const EVENT = {
    'application.received': 'Application received and held back from recruiters',
    'passport.updated': 'Skills passport built',
    'application.scored': 'Scored on skills only, fairness checked',
    'pathway.created': 'Learning plan created',
    'skill.verified': 'New skill verified',
    'candidate.notified': 'Candidate notified',
    'better.fit.found': 'Better-fit job found for the same skills'
  }

  const highlight = (t) => (t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\[([A-Z /()]+)\]/g, '<strong>[$1]</strong>')

  return Controller.extend('saplings.talenthub.controller.Main', {
    onInit() {
      this.model = new JSONModel({ people: PEOPLE, selected: 'own', jobs: [], form: { ...PEOPLE[3].form }, j: null, preview: null, busy: false, tab: 'skills' })
      this.getView().setModel(this.model)
      fetch('/intake/OpenJobs').then((r) => r.json()).then((d) => {
        this.model.setProperty('/jobs', d.value)
        if (d.value.length) this.model.setProperty('/form/jobID', d.value[0].ID)
      })
    },

    onHome() {
      window.location.href = '/'
    },

    onReset() {
      this.model.setProperty('/j', null)
      this.model.setProperty('/preview', null)
    },

    onPick(e) {
      const p = e.getSource().getBindingContext().getObject()
      const jobs = this.model.getProperty('/jobs')
      const job = jobs.find((j) => j.title === p.form.job) || jobs[0]
      this.model.setProperty('/form', { ...p.form, jobID: job && job.ID })
      this.model.setProperty('/selected', p.key)
      this.model.setProperty('/preview', null)
    },

    onTile(e) {
      this.model.setProperty('/tab', e.getSource().data('tab'))
    },

    async _call(path, body) {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const d = await r.json()
      if (!r.ok) throw new Error((d.error && d.error.message) || r.statusText)
      return d
    },

    /** Turn the agents' Journey into plain-language view data. */
    _show(d, raw) {
      const t = d.shortlistThreshold
      const life = d.passport.filter((p) => p.source === 'LifeExperience').length
      d.passport.forEach((p) => {
        const s = SOURCE[p.source] || [p.source, 'None']
        p.sourceLabel = s[0]
        p.sourceState = s[1]
        p.pct = Math.round((p.confidence >= 0.8 ? 1 : p.confidence) * 100)
        p.numState = p.pct >= 80 ? 'Success' : p.pct >= 60 ? 'Warning' : 'None'
      })
      d.passportNote = `Stronger proof counts more: a skill you built or used at work counts fully, one you only mention counts about half. ${life ? life + ' skill(s) came from life experience. We credit what you did, never who you are.' : ''}`
      d.raw = raw ?? this.model.getProperty('/j/raw')
      d.html = highlight(d.maskedSummary)
      d.state = d.matchScore >= t ? 'Success' : d.matchScore >= 45 ? 'Warning' : 'Error'
      d.headline = d.matchScore >= t ? 'Great match: above the shortlist mark' : `${t - d.matchScore} points away from the shortlist`
      d.subline = `Recruiters see you only as "${d.alias}". No name, age, gender, college or career gaps, just your skills.`
      d.shieldItems = (d.biasShield || '').split(/,\s*(?![^()]*\))/).filter(Boolean).map((label) => ({ label }))

      const same = d.fairness.filter((f) => f.delta === 0).length
      d.tileFairValue = `${same}/${d.fairness.length}`
      d.tileFairFooter = same === d.fairness.length ? 'score never moved' : 'needs review'
      d.tileSkillsFooter = life ? `${life} from life experience` : 'each with proof'
      const todo = d.pathway.filter((s) => s.inMinimumPath && s.status !== 'DONE')
      if (d.matchScore >= t) {
        d.tilePlanValue = '0'; d.tilePlanScale = 'h'; d.tilePlanFooter = 'already shortlisted'
      } else {
        d.tilePlanValue = String(todo.reduce((a, s) => a + s.hours, 0)); d.tilePlanScale = 'h'
        d.tilePlanFooter = `${todo.length} course${todo.length === 1 ? '' : 's'} to shortlist`
      }
      d.pathwayState = d.matchScore >= t ? 'Success' : /shortlisted\.$/.test(d.pathwayHeadline) ? 'Information' : 'Warning'
      if (d.betterJobID) {
        d.betterTitle = `You're more suited for ${d.betterJobTitle}`
        d.betterSub = `With the same skills you score ${d.betterJobScore}/100 there, above the shortlist mark, compared with ${d.matchScore}/100 for ${d.jobTitle}.`
        d.betterButton = d.betterJobAppliedID ? `View my ${d.betterJobTitle} application` : `Apply for ${d.betterJobTitle} instead`
      }
      d.latestNotification = d.notifications[0] || ''
      d.events.forEach((e) => {
        const a = AGENT[e.agent] || [e.agent, 'sap-icon://message-information']
        e.title = `${a[0]}: ${EVENT[e.event] || e.event}`
        e.icon = a[1]
      })
      this.model.setProperty('/j', d)
    },

    async onPreview() {
      const f = this.model.getProperty('/form')
      if (!f.resumeText) return MessageToast.show('Paste a CV first, or pick an example person.')
      try {
        const d = await this._call('/intake/previewMasking', { fullName: f.fullName, text: f.resumeText })
        const total = d.removed.reduce((a, b) => a + b.count, 0)
        this.model.setProperty('/preview', { html: highlight(d.maskedText), shield: `${total} things hidden: ` + d.removed.map((x) => `${x.category} (${x.count})`).join(', ') })
      } catch (err) {
        MessageBox.error(err.message)
      }
    },

    async onSubmit() {
      const f = { ...this.model.getProperty('/form') }
      delete f.job
      for (const k of ['age', 'careerGapMonths', 'hoursPerWeek']) f[k] = f[k] === '' || f[k] == null ? null : parseInt(f[k], 10)
      f.mobileOnly = !!f.mobileOnly
      if (!f.resumeText || f.resumeText.trim().length < 30) return MessageBox.warning('Please paste a CV (at least a couple of sentences), or pick an example person above.')
      this.model.setProperty('/busy', true)
      try {
        const d = await this._call('/intake/submitApplication', f)
        this._show(d, f.resumeText)
        this.model.setProperty('/tab', 'skills')
        this.model.setProperty('/preview', null)
      } catch (err) {
        MessageBox.error(err.message)
      } finally {
        this.model.setProperty('/busy', false)
      }
    },

    async onApplyBetter() {
      const j = this.model.getProperty('/j')
      this.model.setProperty('/busy', true)
      try {
        const d = await this._call('/intake/applyToJob', { applicationID: j.applicationID, jobID: j.betterJobID })
        this._show(d)
        this.model.setProperty('/tab', 'skills')
        MessageToast.show(`Applied for ${d.jobTitle} with the same CV · ${d.matchScore}/100`)
      } catch (err) {
        MessageBox.error(err.message)
      } finally {
        this.model.setProperty('/busy', false)
      }
    },

    async onComplete(e) {
      const step = e.getSource().getBindingContext().getObject()
      const before = this.model.getProperty('/j/matchScore')
      const notesBefore = this.model.getProperty('/j/notifications').length
      try {
        const d = await this._call('/intake/completeStep', { stepID: step.stepID })
        this._show(d)
        if (d.notifications.length > notesBefore) MessageBox.success(d.notifications[0], { title: "You're on the shortlist" })
        else MessageToast.show(`${step.skill} added to your skills passport · score ${before} → ${d.matchScore}`)
      } catch (err) {
        MessageBox.error(err.message)
      }
    }
  })
})
