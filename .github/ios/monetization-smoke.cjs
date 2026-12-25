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
let purchased=false, restored=false, billingError=false, visible=false
const wait=(ms=40)=>new Promise(r=>setTimeout(r,ms))
const virtualConsole=new VirtualConsole()
virtualConsole.on('jsdomError',e=>errors.push(e.message))
const html=fs.readFileSync(root+'/index.html','utf8').replace(/<script src="([^"?]+)[^"]*"><\/script>/g,(_,file)=>'<script>'+fs.readFileSync(root+'/'+file,'utf8').replace(/<\/script/gi,'<\\/script')+'</script>')
const dom=new JSDOM(html,{url:'https://localhost/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){
  w.structuredClone=structuredClone
  w.scrollTo=()=>{}
  w.alert=m=>errors.push(m)
  w.confirm=()=>true
  w.HTMLElement.prototype.reportValidity=()=>true
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')}
  w.HTMLDialogElement.prototype.close=function(){if(this.open){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'))}}
  w.localStorage.setItem('tanto-v1',JSON.stringify({totals:[100,200,300],items:{'0-1':{grade:1,at:Date.now(),due:Date.now()+86400000,days:1,note:'移行データ'} }}))
  const listen=k=>async (name,fn)=>{listeners[k+name]=fn;return {remove:async()=>{}}}
  w.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'ios',isPluginAvailable:()=>true,Plugins:{
    TantoTabs:{addListener:listen('tabs'),setup:async()=>({index:0}),setSelected:async v=>events.push(['tab',v.index]),setLocked:async v=>events.push(['lock',v.locked]),getBannerMargin:async()=>({margin:66})},
    AdMob:{addListener:listen('ads'),requestConsentInfo:async()=>({canRequestAds:true,status:'NOT_REQUIRED',privacyOptionsRequirementStatus:'NOT_REQUIRED'}),initialize:async()=>events.push(['init']),getAdaptiveBannerSize:async()=>({width:320,height:50}),showBanner:async opts=>{assert.equal(opts.isTesting,true);assert.equal(opts.npa,true);assert.equal(opts.margin,66);visible=true;events.push(['show'])},hideBanner:async()=>{visible=false;events.push(['hide'])},resumeBanner:async()=>{visible=true;events.push(['resume'])},removeBanner:async()=>{visible=false;events.push(['remove'])}},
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
    assert.equal(visible,true,'free home banner')
    assert.equal(d.querySelectorAll('.cards article').length,8)
    listeners.tabstabSelected({index:1});await wait();assert.equal(visible,false,'review not ad')
    listeners.tabstabSelected({index:0});await wait();assert.equal(visible,true,'home returns ad')
    click('#settings');await wait();assert.equal(visible,false,'no ad over settings')
    d.querySelector('#newSubjectName').value='一般教養';click('#addSubject');await wait()
    assert.equal(state().catalog[8].name,'一般教養');assert.equal(state().items['0-1'].note,'移行データ')
    click('[data-archive="8"]');await wait();assert.equal(state().catalog[8].archived,true)
    click('[data-restore="8"]');await wait();assert.equal(state().catalog[8].archived,false)
    click('#tanto-open-paywall');await wait()
    assert.match(d.querySelector('#tanto-monetization').textContent,/¥150/)
    click('.plan-buy');await wait(120);assert.match(d.querySelector('#tanto-monetization').textContent,/ご利用中/)
    click('dialog [aria-label="閉じる"]');await wait();assert.equal(visible,false,'paid home ad-free')
    purchased=false;listeners.purchasetransactionUpdated();await wait(120);assert.equal(visible,true,'expired returns ad')
    billingError=true;listeners.purchasetransactionUpdated();await wait(120);assert.equal(visible,false,'unknown billing state hides ad')
    billingError=false;restored=true;click('#settings');await wait();click('#tanto-open-paywall');await wait()
    const restore=[...d.querySelectorAll('#tanto-monetization button')].find(b=>b.textContent==='購入を復元');assert(restore);restore.click();await wait(120)
    assert.match(d.querySelector('#tanto-monetization').textContent,/購入を復元しました/)
    click('dialog [aria-label="閉じる"]');await wait();assert.equal(visible,false)
    assert.equal(d.querySelectorAll('.cards article').length,9);assert.deepEqual(errors,[])
    console.log('PASS: native entry point (mocked bridge): navigation, ad display, modal hiding, subject migration/add/archive/restore, purchase, expiration, billing failure and restore')
  } finally{w.close()}
})().catch(e=>{console.error(e,errors,events);process.exitCode=1})
