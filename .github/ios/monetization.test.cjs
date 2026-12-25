const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hasAdFreeEntitlement,countGuideSession,interstitialReservation,createTrackingGate}=require('./monetization.js');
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


test('interstitial spacing and rolling day limit survive restart and midnight',()=>{
  const now=Date.UTC(2026,11,25,23,58),m=60_000,h=60*m;
  const a=interstitialReservation([],now);
  assert.deepEqual(a,[now]);
  assert.equal(interstitialReservation(a,now+2*m),null);
  assert.equal(interstitialReservation(a,now+15*m-1),null);
  const b=interstitialReservation(a,now+15*m);
  const c=interstitialReservation(b,now+30*m);
  assert.equal(c.length,3);
  assert.equal(interstitialReservation(c,now+23*h),null);
  assert.deepEqual(interstitialReservation(c,now+24*h),[now+15*m,now+30*m,now+24*h]);
});
test('invalid or future interstitial history fails closed',()=>{
  const now=Date.now();
  assert.equal(interstitialReservation(null,now),null);
  assert.equal(interstitialReservation([now+1],now),null);
  assert.equal(interstitialReservation(['bad'],now),null);
});

test('ATT is checked first and prompts only once when undetermined', async()=>{
  let status='notDetermined', prompts=0;
  const gate=createTrackingGate({trackingAuthorizationStatus:async()=>({status}), requestTrackingAuthorization:async()=>{prompts++;status='authorized';}});
  assert.equal(await gate(),false);
  assert.equal(prompts,0);
  assert.equal(await gate(true),true);
  assert.equal(prompts,1);
  status='denied';
  assert.equal(await gate(true),false);
  status='notDetermined';
  assert.equal(await gate(true),false);
  assert.equal(prompts,1);
});
test('ATT denied, restricted, unknown, or SDK error fail closed',async()=>{
  for(const status of ['denied','restricted','unexpected',undefined]){
    let prompts=0;
    const gate=createTrackingGate({trackingAuthorizationStatus:async()=>({status}),requestTrackingAuthorization:async()=>{prompts++;}});
    assert.equal(await gate(true),false);
    assert.equal(prompts,0);
  }
  assert.equal(await createTrackingGate({})(true),false);
  assert.equal(await createTrackingGate({trackingAuthorizationStatus:async()=>{throw Error('offline')}})(true),false);
});