const { searchWithBrowser } = require('./browser-provider')

function searchCtrip(query, links) {
  return searchWithBrowser('ctrip', query, links.ctrip)
}

module.exports = { searchCtrip }
