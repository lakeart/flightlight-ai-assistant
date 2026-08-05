const { searchWithBrowser } = require('./browser-provider')

function searchQunar(query, links) {
  return searchWithBrowser('qunar', query, links.qunar)
}

module.exports = { searchQunar }
