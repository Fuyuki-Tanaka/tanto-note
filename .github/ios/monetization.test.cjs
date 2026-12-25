const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hasAdFreeEntitlement,countGuideSession}=require('./monetization.js');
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

test('the optional prompt waits for three sessions and respects fourteen-day cooldown',()=>{
  const now=Date.now();
  let p=countGuideSession({},now);
  assert.equal(p.eligible,false);assert.equal(p.count,1);
  p=countGuideSession(p,now+1);assert.equal(p.eligible,false);assert.equal(p.count,2);
  p=countGuideSession(p,now+2);assert.equal(p.eligible,true);assert.equal(p.count,3);
  assert.equal(countGuideSession({last:now,count:3},now+13*86400000).eligible,false);
  assert.equal(countGuideSession({last:now,count:0},now+14*86400000).count,1);
});
