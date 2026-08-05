const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const pagePath = path.join(__dirname, '..', 'src', 'pages', 'FlightResults', 'index.ux')

function readPage() {
  return fs.readFileSync(pagePath, 'utf8')
}

function extractObjectBlock(source, label) {
  const lines = source.split(/\r?\n/)
  const start = lines.findIndex(line => line.trim() === label + ': {')
  assert.notEqual(start, -1, 'FlightResults page should have a ' + label + ' block')
  const body = []
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i] === '  },') break
    body.push(lines[i])
  }
  return body.join('\n')
}

test('route params are public and not declared in FlightResults private state', () => {
  const source = readPage()
  const publicBlock = extractObjectBlock(source, 'public')
  const privateBlock = extractObjectBlock(source, 'private')
  const routeParams = [
    'resultId',
    'origin',
    'destination',
    'departure_date',
    'departure_time_start',
    'departure_time_end',
    'adults'
  ]

  for (const name of routeParams) {
    assert.match(publicBlock, new RegExp('\\b' + name + '\\b'), name + ' should be declared in public route params')
    assert.doesNotMatch(privateBlock, new RegExp('\\b' + name + '\\b'))
  }
})

test('FlightResults still reads route params for storage and fallback lookup', () => {
  const source = readPage()
  assert.match(source, /this\.resultId/)
  assert.match(source, /buildRouteFallbackResult/)
  assert.match(source, /this\.origin/)
  assert.match(source, /this\.departure_date/)
  assert.match(source, /flightResultResolver\.buildFallbackFromRouteParams/)
})
