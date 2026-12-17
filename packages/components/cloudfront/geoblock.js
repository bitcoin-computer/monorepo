// One viewer-request function for the hosted DEX, explorer, and wallet.
// Runtime: cloudfront-js-2.0. Publish steps are in README.md.
//
// CloudFront-Viewer-Country is ISO 3166-1 alpha-2.
// CloudFront-Viewer-Country-Region is the ISO 3166-2 subdivision without the
// country prefix, at most three characters: CA, NY, 43, 40, 14, 09.
// UA-43 Crimea, UA-40 Sevastopol, UA-14 Donetsk, UA-09 Luhansk.

var BLOCKED_COUNTRIES = { CU: true, IR: true, KP: true }
var BLOCKED_US_REGIONS = { CA: true, NY: true }
var BLOCKED_UA_REGIONS = { '43': true, '40': true, '14': true, '09': true }

var BLOCK_PAGE = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>This application is not available in your region</title>',
  '<style>',
  '  body { margin: 0; background: #fff; color: #1a1a1a; font: 18px/1.5 Georgia, serif; }',
  '  main { max-width: 36rem; margin: 4rem auto; padding: 0 1.25rem; }',
  '  h1 { font-size: 1.75rem; line-height: 1.3; font-weight: 600; }',
  '</style>',
  '</head>',
  '<body>',
  '<main>',
  '  <h1>This application is not available in your region</h1>',
  '  <p>Access is refused for California, New York, and regions under a United States OFAC embargo: Cuba, Iran, North Korea, and the Crimea, Donetsk, and Luhansk regions of Ukraine.</p>',
  '</main>',
  '</body>',
  '</html>',
].join('\n')

function headerValue(headers, name) {
  var header = headers[name]
  if (!header || typeof header.value !== 'string') return ''
  return header.value.trim().toUpperCase()
}

function blockResponse() {
  return {
    statusCode: 403,
    statusDescription: 'Forbidden',
    headers: {
      'content-type': { value: 'text/html; charset=utf-8' },
      'cache-control': { value: 'no-store' },
    },
    body: BLOCK_PAGE,
  }
}

// Known viewer countries are two uppercase letters (ISO 3166-1 alpha-2).
function isCountryCode(value) {
  return /^[A-Z][A-Z]$/.test(value)
}

// Known subdivisions are the ISO 3166-2 code without the country prefix, at most
// three letters or digits.
function isRegionCode(value) {
  return /^[A-Z0-9]{1,3}$/.test(value)
}

function handler(event) {
  var headers = (event.request && event.request.headers) || {}
  var country = headerValue(headers, 'cloudfront-viewer-country')
  var region = headerValue(headers, 'cloudfront-viewer-country-region')

  // Fail closed: a missing, unknown, or unrecognised country or region is blocked.
  if (!isCountryCode(country)) return blockResponse()
  if (BLOCKED_COUNTRIES[country]) return blockResponse()

  if (country === 'US' || country === 'UA') {
    if (!isRegionCode(region)) return blockResponse()
    var regions = country === 'US' ? BLOCKED_US_REGIONS : BLOCKED_UA_REGIONS
    if (regions[region]) return blockResponse()
  }

  return event.request
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { handler: handler }
}
