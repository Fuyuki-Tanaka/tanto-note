// Ensure the finished web bundle matches the explicitly selected production IDs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const read = name => JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'))
const expected=read('./monetization-config.production.json')
const active=read('./monetization-config.json')
const demoPublisher='3940256099942544'
assert.equal(expected.mode,'production','Release configuration must be production')
assert.match(expected.appId,/^ca-app-pub-\d+~\d+$/)
for(const id of [expected.bannerId,expected.interstitialId]){
  assert.match(id,/^ca-app-pub-\d+\/\d+$/)
  assert.equal(id.split('/')[0],expected.appId.split('~')[0])
}
assert.notEqual(expected.bannerId,expected.interstitialId)
assert.equal(expected.productId,'net.xdcyw.tanto.adfree.monthly')
assert(![expected.appId,expected.bannerId,expected.interstitialId].some(id=>id.includes(demoPublisher)))
assert.deepEqual(active,expected,'Active configuration must match the approved production profile')
const script=readFileSync(join(process.argv[2]||'www','app.js'),'utf8')
const prefix='const TANTO_MONETIZATION_CONFIG = '
assert(script.startsWith(prefix))
const line=script.slice(prefix.length,script.indexOf('\n')).trim()
assert(line.endsWith(';'))
assert.deepEqual(JSON.parse(line.slice(0,-1)),expected,'Compiled web bundle has the wrong ads configuration')
assert(!script.includes(demoPublisher),'Google sample publisher ID present in compiled web bundle')
console.log('Production AdMob configuration and generated bundle verified (IDs omitted)')
