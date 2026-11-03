const cds = require('@sap/cds')
const pipeline = require('./srv/pipeline')

// Pipeline interception at start-up: any application still in RECEIVED
// (seed data, or a bulk import from SuccessFactors) goes through all agents
// before any dashboard can show it.
cds.on('served', async () => {
  const n = await pipeline.processPending()
  if (n) cds.log('agents').info(`Processed ${n} pending application(s) through Agents ① ③ ②`)
})

module.exports = cds.server
