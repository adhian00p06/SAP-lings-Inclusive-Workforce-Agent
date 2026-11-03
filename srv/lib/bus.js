/**
 * Agent message bus.
 * Every hand-off between agents goes through emit(). In this prototype the
 * events are written to the AgentEvents table (shown as "Agent activity" in
 * the UI). In production, this is the ONE place to swap in SAP Event Mesh:
 *   const messaging = await cds.connect.to('messaging'); await messaging.emit(event, data)
 */
const cds = require('@sap/cds')
const LOG = cds.log('agents')

async function emit(agent, event, applicationID, details = '') {
  LOG.info(`${agent} ▸ ${event}${details ? ' – ' + details : ''}`)
  await INSERT.into('sap.lings.matching.AgentEvents').entries({ agent, event, application_ID: applicationID || null, details: String(details).slice(0, 500) })
}

module.exports = { emit }
