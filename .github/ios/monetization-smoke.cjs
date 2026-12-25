// Manual integration smoke test of the generated iOS WebView entry point.
// No actual purchase or ad request is made: all native plugins are mocked.
// From .github/ios: node prepare.mjs, then install jsdom@26 separately
// (npm install --no-save --package-lock=false --ignore-scripts jsdom@26)
// and run node monetization-smoke.cjs. TANTO_JSDOM_PATH can identify a separate test install.
// A passing smoke test does not replace testing Swift UI / StoreKit / AdMob on iOS.
const {JSDOM,VirtualConsole}=require(process.env.TANTO_JSDOM_PATH||'jsdom')
const fs=require('node:fs'),assert=require('node:assert/strict')
const root=require('node:path').join(__dirname,'www')
const id='net.xdcyw.tanto.adfree.monthly'
const errors=[],events=[],listeners={}
let trackingStatus='notDetermined', prompts=0;
let purchased=false, restored=false, billingError=false, visible=false, interstitialVisible=false, adLoaded=false, fullScreenCount=0
const wait=(ms=40)=>new Promise(r=>setTimeout(r,ms))
const virtualConsole=new VirtualConsole()
virtualConsole.on('jsdomError',e=>errors.push(e.message))
const html=fs.readFileSync(root+'/index.html','utf8').replace(/<script src="([^"?]+)[^"]*"><\/script>/g,(_,file)=>'<script>'+fs.readFileSync(root+'/'+file,'utf8').replace(/<\/script/gi,'<\\/script')+'</script>')
const dom=new JSDOM(html,{url:'https://localhost/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){
  w.structuredClone=structuredClone
  let scroll=0;Object.defineProperty(w,"scrollY",{get:()=>scroll});w.scrollTo=(x,y)=>{scroll=y}
  w.alert=m=>errors.push(m)
  w.confirm=()=>true
  w.HTMLElement.prototype.reportValidity=()=>true
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}
  w.HTMLDialogElement.prototype.close=function(){if(this.open){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))}}
  w.localStorage.setItem('tanto-v1',JSON.stringify({totals:[100,200,300],items:{'0-1':{grade:1,at:Date.now(),due:Date.now()+86400000,days:1,note:'移行データ'} }}))
  const listen=k=>async (name,fn)=>{listeners[k+name]=fn;return {remove:async()=>{}}}
  w.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'ios',isPluginAvailable:()=>true,Plugins:{
    TantoTabs:{addListener:listen('tabs'),setup:async()=>({index:0}),setSelected:async v=>events.push(['tab',v.index]),setLocked:async v=>events.push(['lock',v.locked]),getBannerMargin:async()=>({margin:66})},
    AdMob:{addListener:listen('ads'),trackingAuthorizationStatus:async()=>({status:trackingStatus}),requestTrackingAuthorization:async()=>{prompts++;trackingStatus='authorized';events.push(['att'])},requestConsentInfo:async()=>{assert.equal(trackingStatus,'authorized');return {canRequestAds:true,status:'NOT_REQUIRED',privacyOptionsRequirementStatus:'NOT_REQUIRED'}},initialize:async()=>{assert.equal(trackingStatus,'authorized');events.push(['init'])},getAdaptiveBannerSize:async()=>({width:320,height:50}),showBanner:async opts=>{assert.equal(opts.isTesting,true);assert.equal(opts.npa,true);assert.equal(opts.margin,66);visible=true;events.push(['show'])},hideBanner:async()=>{visible=false;events.push(['hide'])},resumeBanner:async()=>{visible=true;events.push(['resume'])},removeBanner:async()=>{visible=false;events.push(['remove'])},
    prepareInterstitial:async opts=>{assert.equal(opts.adId,'ca-app-pub-3940256099942544/4411468910');assert.equal(opts.isTesting,true);assert.equal(opts.npa,true);adLoaded=true;events.push(['preload']);return {adUnitId:opts.adId}},
    showInterstitial:async opts=>{assert.equal(adLoaded,true);assert.equal(opts.adId,'ca-app-pub-3940256099942544/4411468910');adLoaded=false;interstitialVisible=true;fullScreenCount++;events.push(['interstitial']);w.setTimeout(()=>{interstitialVisible=false;listeners.adsinterstitialAdDismissed()},20)}},
    NativePurchases:{addListener:listen('purchase'),isBillingSupported:async()=>({isBillingSupported:true}),getProducts:async()=>({products:[{identifier:id,priceString:'¥150'}]}),getPurchases:async()=>{if(billingError)throw Error('network');return {purchases:purchased?[{productIdentifier:id,productType:'subs'}]:[]}},purchaseProduct:async()=>{purchased=true},restorePurchases:async()=>{purchased=restored},manageSubscriptions:async()=>{}}
  }}
}})
const w=dom.window,d=w.document
const click=sel=>{const b=d.querySelector(sel);assert(b,'missing '+sel);b.click()}
const state=()=>JSON.parse(w.localStorage.getItem('tanto-v1'))
;(async()=>{
  try{
    await wait(120)
    assert.equal(d.documentElement.classList.contains('native-tabs'),true)
    assert.equal(visible,true,'free home banner');assert.equal(prompts,1);assert(events.findIndex(x=>x[0]==='att')<events.findIndex(x=>x[0]==='init'));
    assert.equal(d.querySelectorAll('.cards article').length,8)
    assert.equal(d.querySelector('footer'),null,'removed redundant footer')
    assert.equal(fullScreenCount,0,'never show on launch')
    w.scrollTo(0,230);const header=d.querySelector('header')
    listeners.tabstabSelected({index:1});await wait();assert.equal(visible,false,'review not ad')
    w.scrollTo(0,85)
    listeners.tabstabSelected({index:0});await wait();assert.equal(visible,true,'home returns ad')
    assert.equal(w.scrollY,230,'tab preserves scroll depth');assert.equal(d.querySelector('header'),header,'common header stays mounted')
    listeners.tabstabSelected({index:1});await wait();assert.equal(w.scrollY,85)
    listeners.tabstabSelected({index:0});await wait()
    const recordOneBatch=async()=>{click('.cards article>button');await wait();click('#fill');click('#commit');await wait(100)}
    await recordOneBatch();assert.equal(fullScreenCount,1,'only at completed batch transition');
    await recordOneBatch();assert.equal(fullScreenCount,1,'fifteen-minute frequency cap');assert.equal(d.querySelector('dialog').open,false,'no premature upsell')
    await recordOneBatch();await wait(1000)
    assert.equal(d.querySelector('dialog').classList.contains('native-guide'),true,'contextual offer after three saves')
    click('.guide-dismiss');await wait();assert.equal(d.querySelector('dialog').open,false)
    assert.equal(JSON.parse(w.localStorage.getItem('tanto-adfree-guide-v1')).count,0)
    await recordOneBatch();await wait(1000);assert.equal(d.querySelector('dialog').open,false,'14-day cooldown prevents repeat')
    // Record the same first question twice in explicit batches despite an
    // existing record; all results remain in the per-question history.
    async function repeatFirst(grade){
      click('.cards article>button');await wait();
      d.querySelector('#first').value=1;d.querySelector('#last').value=1;
      d.querySelector('#first').dispatchEvent(new w.Event('input'));await wait();
      click('.choices [data-grade="'+grade+'"]');click('#commit');await wait(100);
    }
    await repeatFirst(-1);await repeatFirst(0);
    const history=state().attempts['0-1'];assert(history.length>=3);assert.deepEqual(history.slice(-2).map(a=>a.grade),[-1,0]);
    listeners.tabstabSelected({index:2});await wait();
    const entry=[...d.querySelectorAll('.recordEntry')].find(e=>e.textContent.includes('憲法　第1問'));
    assert(entry);assert.match(entry.querySelector('.attempt-count').textContent,/回以上/);
    entry.querySelector('.history-link').click();await wait();assert.equal(d.querySelectorAll('.attempt-list li').length,history.length);
    click('dialog [aria-label="閉じる"]');await wait();listeners.tabstabSelected({index:0});await wait();


    click('#settings');await wait();assert.equal(visible,false,'no ad over settings');
    assert.equal(d.querySelector('dialog').classList.contains('native-settings'),true);
    assert.equal(d.querySelector('.settings-subject-page').hidden,true,'settings opens on hub');
    click('#settings-subjects');await wait();assert.equal(d.querySelector('.settings-subject-page').hidden,false);
    d.querySelector('#newSubjectName').value='一般教養';click('#addSubject');await wait()
    assert.equal(state().catalog[8].name,'一般教養');assert.equal(state().items['0-1'].note,'移行データ')
    click('[data-archive="8"]');await wait();assert.equal(state().catalog[8].archived,true)
    click('[data-restore="8"]');await wait();assert.equal(state().catalog[8].archived,false);
    assert.equal(d.querySelector('.settings-subject-page').hidden,false,'subject changes keep editor open');
    click('.settings-back');await wait();assert.equal(d.querySelector('.settings-dashboard').hidden,false);
    click('#tanto-open-paywall');await wait()
    assert.match(d.querySelector('#tanto-monetization').textContent,/¥150/)
    assert.equal(d.querySelector('#plan-price').textContent,'¥150')
    assert.equal(d.querySelector('.plan-buy').hidden,false)
    click('.plan-back');await wait();assert.equal(d.querySelector('dialog').classList.contains('native-paywall'),false)
    click('#tanto-open-paywall');await wait()
    assert.equal(d.querySelector('.plan-price').textContent,'¥150')
    const paywall=d.querySelector('#tanto-monetization')
    const benefit=d.querySelector('.plan-benefits')

    click('.plan-buy');await wait(120);assert.match(d.querySelector('#tanto-monetization').textContent,/ご利用中/);assert.equal(d.querySelector('#tanto-monetization'),paywall);assert.equal(d.querySelector('.plan-benefits'),benefit);assert.equal(d.querySelector('.plan-buy').hidden,true)
    click('dialog [aria-label="閉じる"]');await wait();assert.equal(visible,false,'paid home ad-free');
    const realNow=w.Date.now;const later=realNow()+16*60_000;w.Date.now=()=>later;
    await recordOneBatch();assert.equal(fullScreenCount,1,'paid never shows full-screen ad');w.Date.now=realNow;
    purchased=false;listeners.purchasetransactionUpdated();await wait(120);assert.equal(visible,true,'expired returns ad')
    trackingStatus='denied';listeners.purchasetransactionUpdated();await wait(120);assert.equal(visible,false,'permission revoked hides ads');assert.equal(prompts,1);
    trackingStatus='authorized';listeners.purchasetransactionUpdated();await wait(120);assert.equal(visible,true,'permission restored permits ads');
    billingError=true;listeners.purchasetransactionUpdated();await wait(120);assert.equal(visible,false,'unknown billing state hides ad')
    billingError=false;restored=true;click('#settings');await wait();click('#tanto-open-paywall');await wait()
    const restore=[...d.querySelectorAll('#tanto-monetization button')].find(b=>b.textContent==='購入を復元');assert(restore);restore.click();await wait(120)
    assert.match(d.querySelector('#tanto-monetization').textContent,/購入を復元しました/)
    click('dialog [aria-label="閉じる"]');await wait();assert.equal(visible,false)
    assert.equal(d.querySelectorAll('.cards article').length,9);assert.deepEqual(errors,[])
    console.log('PASS: mocked native entry point: settings hub/editor, footer removal, interstitial preloading and rate cap, paid ad-free, tab scroll, guide, migration, purchase and restore')
  } finally{w.close()}
})().catch(e=>{console.error(e,errors,events);process.exitCode=1})
