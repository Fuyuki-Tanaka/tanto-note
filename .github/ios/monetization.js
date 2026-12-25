/* Native-only (Capacitor). Do not import this into the website. */
function hasAdFreeEntitlement(purchases, productId) {
  // The iOS plugin returns only verified StoreKit currentEntitlements when requested.
  // This includes subscription grace periods. Revoked/upgraded transactions never grant access.
  return Array.isArray(purchases) && purchases.some(p =>
    p.productIdentifier === productId && p.productType === 'subs' &&
    !p.revocationDate && !p.isUpgraded)
}

const GUIDE_KEY = 'tanto-adfree-guide-v1';
const GUIDE_INTERVAL = 14 * 24 * 60 * 60 * 1000;
function countGuideSession(previous={}, now=Date.now()) {
  const last = Number.isFinite(previous.last) ? previous.last : 0;
  if (last && now-last < GUIDE_INTERVAL) return {count:0,last,eligible:false};
  const count = Math.min(3, Math.max(0, Number.isInteger(previous.count) ? previous.count : 0)+1);
  return {count,last,eligible:count>=3};
}

const INTERSTITIAL_KEY = 'tanto-interstitial-history-v1';
const INTERSTITIAL_INTERVAL = 15 * 60 * 1000;
const INTERSTITIAL_WINDOW = 24 * 60 * 60 * 1000;
const INTERSTITIAL_MAX = 3;

// Sliding 24-hour limit also works across midnight, app restarts, and clock
// changes. A presentation attempt consumes a slot even if the SDK fails.
function interstitialReservation(history, now = Date.now()) {
  if(!Number.isFinite(now)||!Array.isArray(history)||history.some(t=>!Number.isFinite(t)||t<0||t>now))return null;
  const recent=history.filter(t=>now-t<INTERSTITIAL_WINDOW).sort((a,b)=>a-b);
  if(recent.length>=INTERSTITIAL_MAX || recent.length && now-recent.at(-1)<INTERSTITIAL_INTERVAL)return null;
  return [...recent,now];
}

// Request ATT once per app session (only for an eligible free home screen).
// Treat denial, restriction, missing APIs, and errors as no permission.
function createTrackingGate(ads) {
  let requested = false;
  return async function allowed(mayPrompt = false) {
    try {
      let result = await ads.trackingAuthorizationStatus();
      if (result?.status === 'notDetermined' && mayPrompt && !requested) {
        requested = true;
        await ads.requestTrackingAuthorization();
        result = await ads.trackingAuthorizationStatus();
      }
      return result?.status === 'authorized';
    } catch { return false; }
  };
}

function createMonetization(config) {
  const state = { entitlement: null, product: null, ready: false, busy: false, consent: null,
    banner: 'none', initialized: false, trackingAllowed: null, message: '', refreshing: true, interstitialShowing:false }
  let purchases, ads, trackingGate, queue = Promise.resolve(), refreshPromise, retryAfter = 0, panel, launchButton, guideTimer;
  let interstitialLoaded=0, interstitialPreparing=false, interstitialRetryAfter=0, interstitialGeneration=0;
  const id = config.productId;
  const schedule = () => { queue = queue.then(syncBanner).catch(()=>{}); return queue; };
  const home = () => document.querySelector('main')?.dataset.view === 'home'
    && !document.querySelector('dialog')?.open && !document.hidden;
  const isAdContext = () => state.ready && !state.busy && !state.interstitialShowing && state.entitlement === false && home();
  const isEligible = () => state.trackingAllowed === true && isAdContext();
  const setSpace = h => document.documentElement.style.setProperty('--tanto-native-ad-space',
    Math.max(0, Number.isFinite(h) ? h : 0) + 'px');

  async function hideBanner(remove = false) {
    if (state.banner !== 'none') {
      try {
        if(remove){ await ads.removeBanner(); state.banner = 'none'; }
        else if(state.banner === 'shown'){ await ads.hideBanner(); state.banner = 'hidden'; }
      } catch { try { await ads.removeBanner(); state.banner = 'none'; } catch {} }
    }
    setSpace(0);
  }
  function invalidateInterstitial() {
    interstitialLoaded=0;
    interstitialGeneration++;
  }
  function loadInterstitial() {
    if(!config.interstitialId || typeof ads?.prepareInterstitial!=='function' || typeof ads.showInterstitial!=='function' || !state.initialized || !state.consent?.canRequestAds ||
       !isEligible() || state.refreshing || interstitialPreparing ||
       Date.now()<interstitialRetryAfter || (interstitialLoaded && Date.now()-interstitialLoaded<55*60_000))return;
    let allowed;
    try {allowed=interstitialReservation(JSON.parse(localStorage.getItem(INTERSTITIAL_KEY)||'[]'));} catch { return; }
    if(!allowed)return;
    interstitialPreparing=true;
    const generation=interstitialGeneration;
    ads.prepareInterstitial({adId:config.interstitialId,npa:true,isTesting:config.mode==='test'})
      .then(info=>{
        if(generation===interstitialGeneration && state.entitlement===false && state.consent?.canRequestAds && info?.adUnitId)
          interstitialLoaded=Date.now();
      })
      .catch(()=>{interstitialRetryAfter=Date.now()+60_000;})
      .finally(()=>{interstitialPreparing=false;});
  }
  function finishInterstitial() {
    if(!state.interstitialShowing)return;
    state.interstitialShowing=false;
    interstitialLoaded=0;
    schedule();
  }
  function showInterstitialAtBreak(event) {
    // Only a completed multi-question batch from Home is a natural break.
    // Never wait for networking or present later on another page.
    if((event?.detail?.count||0)<2 || !isEligible() || state.refreshing ||
       !state.initialized || !state.consent?.canRequestAds || !interstitialLoaded ||
       Date.now()-interstitialLoaded>=55*60_000)return false;
    try {
      const next=interstitialReservation(JSON.parse(localStorage.getItem(INTERSTITIAL_KEY)||'[]'));
      if(!next)return false;
      localStorage.setItem(INTERSTITIAL_KEY,JSON.stringify(next));
    } catch {return false;}
    interstitialLoaded=0;
    state.interstitialShowing=true;
    clearTimeout(guideTimer);
    // The SDK presents its own dismissible overlay. No fake close controls
    // or forced delay, and no late retry when a load/presentation fails.
    ads.showInterstitial({adId:config.interstitialId}).catch(()=>finishInterstitial());
    schedule();
    return true;
  }
  async function syncBanner() {
    if(!ads) return;
    if(!isAdContext()) return hideBanner(state.entitlement !== false || state.busy || document.hidden || state.trackingAllowed !== true);
    // Recheck on every queued ad sync, including resume after Settings changes.
    // No UMP, SDK initialization, preload or banner request without authorization.
    const allowed = await trackingGate(true);
    if(state.trackingAllowed !== allowed) { state.trackingAllowed=allowed; draw(); }
    if(!allowed || !isAdContext()) {
      invalidateInterstitial();
      return hideBanner(true);
    }
    if(Date.now() < retryAfter) return;
    let margin;
    try { margin = await window.TantoNativeTabs.getBannerMargin(); } catch { return; }
    if(!state.initialized) {
      try {
        state.consent = await ads.requestConsentInfo();
        if(state.consent.isConsentFormAvailable && state.consent.status === 'REQUIRED') {
          state.consent = await ads.showConsentForm();
        }
        draw();
        if(!state.consent.canRequestAds || !isEligible() || !await trackingGate()) return;
        await ads.initialize({initializeForTesting: config.mode === 'test', maxAdContentRating:'General'});
        state.initialized = true;
      } catch { retryAfter = Date.now() + 60_000; return; }
    }
    if(!isEligible() || !state.consent?.canRequestAds || !await trackingGate()) return;
    loadInterstitial();
    // Reserve space before native overlay appears; actual size is handled by events.
    if(state.banner === 'shown') return;
    try {
      const size = await ads.getAdaptiveBannerSize();
      if(!isEligible() || !await trackingGate()) return;
      setSpace(size.height + 12);
      if(state.banner === 'hidden') await ads.resumeBanner();
      else await ads.showBanner({adId: config.bannerId, position:'BOTTOM_CENTER',
        adSize:'ADAPTIVE_BANNER', margin, npa:true, isTesting: config.mode === 'test'});
      state.banner = 'shown';
      if(!isEligible()) await hideBanner(state.entitlement !== false || state.busy);
    } catch { retryAfter = Date.now() + 60_000; await hideBanner(true); }
  }

  // The settings card leads to a full-page, native-styled subscription
  // screen. Only the changing values are updated; the layout/focus stays put.
  const planMarkup = `
    <section class="plan-hero">
      <span class="plan-eyebrow"><span aria-hidden="true">✦</span> 短答ノート プレミアム</span>
      <h1 id="plan-title">広告のない学習体験</h1>
      <p id="plan-subtitle">いつもの学習を、そのまま快適に。</p>
      <div class="plan-illustration" aria-hidden="true">
        <div class="plan-preview">
          <div class="plan-preview-title"><span>学習ダッシュボード</span><span class="plan-preview-dot">✓</span></div>
          <div class="plan-preview-line"></div><div class="plan-preview-track"><i></i></div>
          <div class="plan-preview-line short"></div><div class="plan-preview-track second"><i></i></div>
          <span class="plan-preview-label">広告なし</span>
        </div>
        <span class="plan-preview-sparkle">✧</span>
      </div>
    </section>
    <section class="plan-benefits" aria-label="プランの内容">
      <div class="plan-feature"><span class="plan-feature-icon" aria-hidden="true">✓</span><div><h2>すべての広告を非表示</h2><p>バナー・全画面広告なしで、学習に集中。</p></div></div>
      <div class="plan-feature"><span class="plan-feature-icon" aria-hidden="true">✓</span><div><h2>学習機能はすべて無料のまま</h2><p>記録、復習、科目管理は今まで通り。</p></div></div>
    </section>
    <section class="plan-purchase" aria-label="料金と登録">
      <div class="plan-price-row"><div><span class="price-label">広告非表示プラン</span><p class="price-period">1か月・自動更新</p></div><div class="plan-amount"><b class="plan-price" id="plan-price">—</b><span>/ 月</span></div></div>
      <p class="plan-state" id="plan-state" role="status"></p>
      <button type="button" class="primary plan-buy" id="plan-buy" hidden>登録する</button>
      <button type="button" class="plan-retry" id="plan-retry" hidden>購入情報を再読み込み</button>
      <p class="plan-renewal">お支払いはApple Accountに請求されます。解約しない限り自動更新されます。解約はサブスクリプション管理からいつでも可能です。</p>
    </section>
    <section class="plan-actions" aria-label="購入の管理">
      <button type="button" class="plan-link" id="plan-restore">購入を復元</button>
      <button type="button" class="plan-link" id="plan-manage">サブスクリプションを管理</button>
      <button type="button" class="plan-link" id="plan-privacy" hidden>広告のプライバシー設定</button>
    </section>
    <p id="plan-message" class="plan-message" role="status" hidden></p>
    <p class="plan-legal"><a href="privacy.html">プライバシーポリシー</a><span aria-hidden="true"> · </span><a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">利用規約</a></p>`;

  function openPaywall(origin='settings') {
    modal.classList.remove('native-guide','native-settings');
    modal.classList.add('native-paywall');
    const form = openForm('プレミアム','<section id="tanto-monetization"></section>');
    const nav=form.querySelector('.row:first-child');
    nav.classList.add('plan-nav');
    if(origin==='settings'){
      const back=document.createElement('button');
      back.type='button';back.className='plan-back';back.textContent='‹ 設定';
      back.onclick=()=>{modal.classList.remove('native-paywall');settings();};
      nav.prepend(back);
    }
    form.onsubmit=e=>e.preventDefault();
    modal.scrollTop=0;
    draw();
  }

  function draw() {
    const nextButton=document.querySelector('#tanto-open-paywall');
    if(nextButton){
      const status=nextButton.querySelector('.plan-entry-status');
      const detail=nextButton.querySelector('.plan-entry-detail');
      if(status) status.textContent=state.entitlement===true?'ご利用中':state.product ? state.product.priceString+' / 月':'';
      if(detail) detail.textContent=state.entitlement===true?'広告は非表示になっています':'広告を非表示にして学習に集中';
      nextButton.onclick=()=>openPaywall('settings');
    }
    launchButton=nextButton;
    const nextPanel=document.querySelector('#tanto-monetization');
    if(!nextPanel){panel=null;return;}
    if(nextPanel!==panel || !nextPanel.querySelector('#plan-title')){
      panel=nextPanel;
      panel.innerHTML=planMarkup;
      const button=(name,action)=>panel.querySelector(name).onclick=action;
      button('#plan-buy',buy);button('#plan-restore',restore);button('#plan-manage',manage);
      button('#plan-privacy',privacyOptions);button('#plan-retry',()=>refresh().catch(()=>{}));
    }
    const $p=selector=>panel.querySelector(selector);
    const text=(selector,value)=>{const el=$p(selector);if(el.textContent!==value)el.textContent=value;};
    const paid=state.entitlement===true;
    const available=!!state.product;
    text('#plan-title',paid?'広告なしで学習中':'広告のない学習体験');
    text('#plan-subtitle',paid?'広告非表示プランをご利用中です。':'いつもの学習を、そのまま快適に。');
    text('#plan-price',available?state.product.priceString:'—');
    text('#plan-state',paid?'現在の購読期間中は、広告は表示されません。':
      state.busy?'購入状況を確認しています…':
      state.refreshing?'購入情報を読み込んでいます…':
      state.entitlement===null?'購入状況を確認できません。確認できるまで広告は表示されません。':
      state.trackingAllowed!==true?'現在は広告を表示していません。広告非表示プランへの新規登録は不要です。':
      available?'任意のプランです。無料で使い続けることもできます。':'現在、購入情報を取得できません。');
    const purchase=$p('#plan-buy');
    purchase.hidden=paid||!available||state.trackingAllowed!==true;
    purchase.disabled=state.busy||state.refreshing||!state.ready||state.entitlement!==false;
    text('#plan-buy',available?'月額 '+state.product.priceString+' で登録する':'登録する');
    const retry=$p('#plan-retry');
    retry.hidden=state.refreshing||state.busy||(available&&state.entitlement!==null)||!state.ready;
    retry.disabled=state.busy;
    for(const selector of ['#plan-restore','#plan-manage'])$p(selector).disabled=state.busy||!state.ready;
    const privacy=$p('#plan-privacy');
    privacy.hidden=state.trackingAllowed!==true || state.consent?.privacyOptionsRequirementStatus!=='REQUIRED';
    privacy.disabled=state.busy||!state.ready;
    $p('#plan-message').hidden=!state.message;
    text('#plan-message',state.message);
  }

  // Show a small optional invitation after three completed recording sessions
  // on Home, at most once in 14 days. Never interrupt an active review or modal.
  function recordGuideSession(event) {
    if(!isEligible() || state.refreshing)return;
    // When the optional plan guide is due, it has priority. Do not stack it
    // on top of an interstitial. If product info is absent, ads still work.
    if(!state.product){showInterstitialAtBreak(event);return;}
    let next;
    try {
      next=countGuideSession(JSON.parse(localStorage.getItem(GUIDE_KEY)||'{}'));
      localStorage.setItem(GUIDE_KEY,JSON.stringify({count:next.count,last:next.last}));
    } catch { return; }
    if(!next.eligible){showInterstitialAtBreak(event);return;}
    clearTimeout(guideTimer);
    guideTimer=setTimeout(()=>{
      if(!isEligible()||state.refreshing||!state.product||state.banner!=='shown')return;
      try {localStorage.setItem(GUIDE_KEY,JSON.stringify({count:0,last:Date.now()}));}catch{return;}
      modal.classList.add('native-guide');
      const form=openForm('学習記録を保存しました',`<div class="guide-icon" aria-hidden="true">✦</div>
        <p class="guide-title">広告なしで、もっと学習に集中。</p><p class="guide-description">広告非表示プランならすべての広告をなくせます。学習機能はこれまで通り無料です。</p>
        <button type="button" class="primary guide-detail">プランを見る</button>
        <button type="button" class="guide-dismiss">今はしない</button>`);
      form.onsubmit=e=>e.preventDefault();
      form.querySelector('.guide-detail').onclick=()=>openPaywall('guide');
      form.querySelector('.guide-dismiss').onclick=()=>modal.close();
    },900);
  }

  async function refresh() {
    if(refreshPromise) return refreshPromise;
    if(!state.ready)return;
    state.refreshing=true;draw();
    refreshPromise=(async()=>{
      try {
        const result=await purchases.getPurchases({productType:'subs',onlyCurrentEntitlements:true});
        if(!Array.isArray(result.purchases)) throw Error('Invalid StoreKit response');
        state.entitlement=hasAdFreeEntitlement(result.purchases,id);
        if(state.entitlement!==false)invalidateInterstitial();
      } catch { state.entitlement=null; invalidateInterstitial(); }
      draw(); await schedule();
      try {
        const result=await purchases.getProducts({productIdentifiers:[id],productType:'subs'});
        state.product=result.products.find(p=>p.identifier===id && typeof p.priceString==='string') || null;
      } catch { state.product=null; }
      draw();
    })().finally(()=>{refreshPromise=null;state.refreshing=false;draw();schedule();});
    return refreshPromise;
  }
  async function operation(fn, message) {
    if(state.busy || !state.ready) return;
    state.busy=true;state.message='';draw();await schedule();
    try { await fn(); await refresh(); state.message=message(); }
    catch {state.message='操作を完了できませんでした。購入状況をご確認ください。';}
    finally {state.busy=false;draw();await schedule();}
  }
  function buy() {
    if(!state.product || state.entitlement !== false || state.trackingAllowed!==true) return;
    return operation(()=>purchases.purchaseProduct({productIdentifier:id,productType:'subs',quantity:1}),
      ()=>state.entitlement===true?'広告を非表示にしました。':'購入はまだ確認できません。承認待ちの場合は後で反映されます。');
  }
  function restore() {
    return operation(()=>purchases.restorePurchases(),
      ()=>state.entitlement===true?'購入を復元しました。':'有効な購入は確認できませんでした。');
  }
  function manage() {
    return operation(()=>purchases.manageSubscriptions(),()=> '購入状況を更新しました。');
  }
  function privacyOptions() {
    return operation(async()=>{
      invalidateInterstitial();
      if(!await trackingGate()) return;
      await ads.showPrivacyOptionsForm();
      if(await trackingGate()) state.consent=await ads.requestConsentInfo();
    },()=> 'プライバシー設定を更新しました。');
  }
  async function init() {
    const cap=window.Capacitor;
    if(!cap?.isNativePlatform?.() || cap.getPlatform() !== 'ios') return;
    const observer=new MutationObserver(changes=>{
      if(changes.some(c=>c.type==='childList')) {
        const next=document.querySelector('#tanto-monetization');
        const nextButton=document.querySelector('#tanto-open-paywall');
        if(next!==panel || nextButton!==launchButton){draw();}
      }
      schedule();
    });
    observer.observe(document.querySelector('main'),{attributes:true,attributeFilter:['data-view']});
    observer.observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open'],childList:true});
    document.querySelector('dialog').addEventListener('close',()=>{if(!modal.open)modal.classList.remove('native-paywall','native-guide','native-settings');});
    window.addEventListener('tanto-study-saved',recordGuideSession);
    if(!cap.isPluginAvailable('NativePurchases') || !cap.isPluginAvailable('AdMob')) {state.refreshing=false;draw();return;}
    purchases=cap.Plugins.NativePurchases;ads=cap.Plugins.AdMob;
    trackingGate=createTrackingGate(ads);
    try {
      await ads.addListener('bannerAdSizeChanged', info => {
        if(isEligible() && Number(info.height)>0) setSpace(Number(info.height)+12);
        else setSpace(0);
      });
      await ads.addListener('bannerAdFailedToLoad', () => {
        retryAfter=Date.now()+60_000;
        queue=queue.then(()=>hideBanner(true)).catch(()=>{});
      });
      await ads.addListener('interstitialAdDismissed',finishInterstitial);
      await ads.addListener('interstitialAdFailedToShow',finishInterstitial);
      await purchases.addListener('transactionUpdated', ()=>{invalidateInterstitial();refresh().catch(()=>{});});
      window.addEventListener('tanto-native-layout', () => {
        queue=queue.then(async()=>{await hideBanner(true);await syncBanner();}).catch(()=>{});
      });
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden){ state.trackingAllowed=null; invalidateInterstitial(); schedule(); }
        else refresh().catch(()=>{});
      });
      window.addEventListener('pageshow',()=>refresh().catch(()=>{}));
      // Refresh current entitlements during long foreground sessions (expiration/refund).
      setInterval(()=>{if(!document.hidden)refresh().catch(()=>{});},120_000);
      state.ready = (await purchases.isBillingSupported()).isBillingSupported === true;
      state.refreshing=state.ready;draw();
      if(state.ready) await refresh();
    } catch {state.entitlement=null;state.ready=false;state.refreshing=false;draw();}
  }
  return {init,draw};
}

if(typeof window !== 'undefined' && typeof document !== 'undefined' && typeof TANTO_MONETIZATION_CONFIG !== 'undefined'){
  const monetization=createMonetization(TANTO_MONETIZATION_CONFIG);
  document.addEventListener('DOMContentLoaded',()=>monetization.init().catch(()=>{}),{once:true});
}
if(typeof module!=='undefined') module.exports={hasAdFreeEntitlement,countGuideSession,interstitialReservation,createTrackingGate};
