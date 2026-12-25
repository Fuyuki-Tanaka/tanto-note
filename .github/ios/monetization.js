/* Native-only (Capacitor). Do not import this into the website. */
function hasAdFreeEntitlement(purchases, productId) {
  // The iOS plugin returns only verified StoreKit currentEntitlements when requested.
  // This includes subscription grace periods. Revoked/upgraded transactions never grant access.
  return Array.isArray(purchases) && purchases.some(p =>
    p.productIdentifier === productId && p.productType === 'subs' &&
    !p.revocationDate && !p.isUpgraded)
}

function createMonetization(config) {
  const state = { entitlement: null, product: null, ready: false, busy: false, consent: null,
    banner: 'none', initialized: false, message: '' }
  let purchases, ads, queue = Promise.resolve(), refreshPromise, retryAfter = 0, panel;
  const id = config.productId;
  const schedule = () => { queue = queue.then(syncBanner).catch(()=>{}); return queue; };
  const home = () => document.querySelector('main')?.dataset.view === 'home'
    && !document.querySelector('dialog')?.open && !document.hidden;
  const isEligible = () => state.ready && !state.busy && state.entitlement === false && home();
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
  async function syncBanner() {
    if(!ads) return;
    if(!isEligible()) return hideBanner(state.entitlement !== false || state.busy);
    if(Date.now() < retryAfter) return;
    if(!state.initialized) {
      try {
        state.consent = await ads.requestConsentInfo();
        if(state.consent.isConsentFormAvailable && state.consent.status === 'REQUIRED') {
          state.consent = await ads.showConsentForm();
        }
        draw();
        if(!state.consent.canRequestAds || !isEligible()) return;
        await ads.initialize({initializeForTesting: config.mode === 'test', maxAdContentRating:'General'});
        state.initialized = true;
      } catch { retryAfter = Date.now() + 60_000; return; }
    }
    if(!isEligible() || !state.consent?.canRequestAds) return;
    // Reserve space before native overlay appears; actual size is handled by events.
    if(state.banner === 'shown') return;
    try {
      const size = await ads.getAdaptiveBannerSize();
      if(!isEligible()) return;
      setSpace(size.height + 12);
      if(state.banner === 'hidden') await ads.resumeBanner();
      else await ads.showBanner({adId: config.bannerId, position:'BOTTOM_CENTER',
        adSize:'ADAPTIVE_BANNER', margin:0, npa:true, isTesting: config.mode === 'test'});
      state.banner = 'shown';
      if(!isEligible()) await hideBanner(state.entitlement !== false || state.busy);
    } catch { retryAfter = Date.now() + 60_000; await hideBanner(true); }
  }

  function draw() {
    panel = document.querySelector('#tanto-monetization');
    if(!panel) return;
    panel.replaceChildren();
    const make = (tag, value) => {
      const el = document.createElement(tag); el.textContent=value; panel.append(el); return el;
    };
    const btn = (label, action, disabled = false) => {
      const el=make('button', label); el.type='button'; el.disabled=disabled || state.busy;
      el.onclick=action; return el;
    };
    make('h2','広告非表示プラン');
    make('p', state.entitlement === true ? '広告非表示プランをご利用中です。' :
      state.entitlement === null ? '購入状況を確認しています。確認できない間は広告を表示しません。' :
      'すべての学習機能は無料です。月額プランでアプリ内広告を非表示にできます。');
    if(state.product) {
      make('p',state.product.priceString + '／1か月・自動更新');
      make('p','App Storeで購入。解約はApple Accountのサブスクリプション管理から可能です。');
      if(state.entitlement === false) btn('広告を非表示にする', buy);
    } else make('p','現在、購入情報を取得できません。');
    btn('購入を復元', restore,!state.ready);
    btn('サブスクリプションを管理', manage,!state.ready);
    if(state.consent?.privacyOptionsRequirementStatus === 'REQUIRED') btn('広告のプライバシー設定', privacyOptions);
    const links=make('p','');
    const link=(label,href)=>{const a=document.createElement('a');a.textContent=label;a.href=href;links.append(a);};
    link('プライバシーポリシー','privacy.html');
    links.append(' ｜ ');
    link('利用規約','https://www.apple.com/legal/internet-services/itunes/dev/stdeula/');
    if(state.message){const el=make('p',state.message);el.setAttribute('role','status');}
  }
  async function refresh() {
    if(refreshPromise) return refreshPromise;
    refreshPromise=(async()=>{
      try {
        const result=await purchases.getPurchases({productType:'subs',onlyCurrentEntitlements:true});
        if(!Array.isArray(result.purchases)) throw Error('Invalid StoreKit response');
        state.entitlement=hasAdFreeEntitlement(result.purchases,id);
      } catch { state.entitlement=null; }
      draw(); await schedule();
      try {
        const result=await purchases.getProducts({productIdentifiers:[id],productType:'subs'});
        state.product=result.products.find(p=>p.identifier===id && typeof p.priceString==='string') || null;
      } catch { state.product=null; }
      draw();
    })().finally(()=>{refreshPromise=null;});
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
    if(!state.product || state.entitlement !== false) return;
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
      await ads.showPrivacyOptionsForm(); state.consent=await ads.requestConsentInfo();
    },()=> 'プライバシー設定を更新しました。');
  }
  async function init() {
    const cap=window.Capacitor;
    if(!cap?.isNativePlatform?.() || cap.getPlatform() !== 'ios') return;
    if(!cap.isPluginAvailable('NativePurchases') || !cap.isPluginAvailable('AdMob')) return;
    purchases=cap.Plugins.NativePurchases;ads=cap.Plugins.AdMob;
    try {
      await ads.addListener('bannerAdSizeChanged', info => {
        if(isEligible() && Number(info.height)>0) setSpace(Number(info.height)+12);
        else setSpace(0);
      });
      await ads.addListener('bannerAdFailedToLoad', () => {
        retryAfter=Date.now()+60_000;
        queue=queue.then(()=>hideBanner(true)).catch(()=>{});
      });
      await purchases.addListener('transactionUpdated', ()=>{refresh().catch(()=>{});});
      const observer=new MutationObserver(changes=>{
        if(changes.some(c=>c.type==='childList')) {
          const next=document.querySelector('#tanto-monetization');
          if(next!==panel){panel=next;draw();}
        }
        schedule();
      });
      observer.observe(document.querySelector('main'),{attributes:true,attributeFilter:['data-view']});
      observer.observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open'],childList:true});
      document.addEventListener('visibilitychange',()=>{if(document.hidden)schedule();else refresh().catch(()=>{});});
      window.addEventListener('pageshow',()=>refresh().catch(()=>{}));
      // Refresh current entitlements during long foreground sessions (expiration/refund).
      setInterval(()=>{if(!document.hidden)refresh().catch(()=>{});},120_000);
      state.ready = (await purchases.isBillingSupported()).isBillingSupported === true;
      if(state.ready) await refresh();
    } catch {state.entitlement=null;state.ready=false;draw();}
  }
  return {init,draw};
}

if(typeof window !== 'undefined' && typeof document !== 'undefined' && typeof TANTO_MONETIZATION_CONFIG !== 'undefined'){
  const monetization=createMonetization(TANTO_MONETIZATION_CONFIG);
  document.addEventListener('DOMContentLoaded',()=>monetization.init().catch(()=>{}),{once:true});
}
if(typeof module!=='undefined') module.exports={hasAdFreeEntitlement};
