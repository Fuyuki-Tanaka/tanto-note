const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hasAdFreeEntitlement}=require('./monetization.js');
const id='net.xdcyw.tanto.adfree.monthly';
const purchase={productIdentifier:id,productType:'subs',isUpgraded:false};
test('only exact current subscription grants ad removal',()=>{
  assert.equal(hasAdFreeEntitlement([purchase],id),true);
  assert.equal(hasAdFreeEntitlement([],id),false);
  assert.equal(hasAdFreeEntitlement([{...purchase,productIdentifier:'different'}],id),false);
  assert.equal(hasAdFreeEntitlement([{...purchase,productType:'inapp'}],id),false);
  assert.equal(hasAdFreeEntitlement([{...purchase,revocationDate:'2026-12-01'}],id),false);
  assert.equal(hasAdFreeEntitlement([{...purchase,isUpgraded:true}],id),false);
  assert.equal(hasAdFreeEntitlement(undefined,id),false);
});
