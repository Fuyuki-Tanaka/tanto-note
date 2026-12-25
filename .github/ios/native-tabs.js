// Native-only bridge. The browser version keeps its original HTML navigation.
window.TantoNativeTabs = (() => {
  let plugin, active=false, selected, locked, margin;
  let pending=Promise.resolve();
  const scrollByTab=new Map();
  function sync(page, modalOpen) {
    if(!active) return;
    const index=page===4?0:page;
    if(index!==selected && Number.isInteger(index) && index>=0 && index<4){
      selected=index;
      pending=pending.then(()=>plugin.setSelected({index})).catch(()=>{selected=undefined;});
    }
    if(!!modalOpen!==locked){
      locked=!!modalOpen;
      pending=pending.then(()=>plugin.setLocked({locked:!!modalOpen})).catch(()=>{locked=undefined;});
    }
  }
  async function init() {
    const cap=window.Capacitor;
    if(!cap?.isNativePlatform?.() || cap.getPlatform()!=='ios' || !cap.isPluginAvailable('TantoTabs')) return;
    plugin=cap.Plugins.TantoTabs;
    try {
      await plugin.addListener('tabSelected',e=>{
        if(!active || document.querySelector('dialog').open || !Number.isInteger(e.index) || e.index<0 || e.index>3)return;
        selected=e.index;
        // Reselecting an already visible tab returns to its top without
        // rebuilding the screen. Preserve scroll positions across other tabs.
        if(e.index===page){window.scrollTo(0,0);return;}
        if(page>=0 && page<4) scrollByTab.set(page,window.scrollY||0);
        go(e.index);
        const offset=scrollByTab.get(e.index)||0;
        window.scrollTo(0,offset);
      });
      await plugin.addListener('layoutChanged',e=>{
        if(Number.isFinite(e.margin) && e.margin!==margin){
          margin=e.margin;
          window.dispatchEvent(new Event('tanto-native-layout'));
        }
      });
      const result=await plugin.setup();
      selected=result.index;
      active=true;
      document.documentElement.classList.add('native-tabs');
      new MutationObserver(()=>sync(page,modal.open)).observe(modal,{attributes:true,attributeFilter:['open']});
      sync(page,modal.open);
      window.dispatchEvent(new Event('tanto-native-layout'));
    }catch{
      active=false;
      document.documentElement.classList.remove('native-tabs');
    }
  }
  async function getBannerMargin(){
    // Fail closed until actual iOS layout is measured. Never place an ad
    // underneath the system tab bar when the native shell is not ready.
    if(!active) throw Error('Native navigation is not ready');
    await pending;
    const r=await plugin.getBannerMargin();
    if(!Number.isFinite(r.margin) || r.margin<0)throw Error('Invalid native layout');
    return Math.ceil(r.margin);
  }
  document.addEventListener('DOMContentLoaded',()=>init().catch(()=>{}),{once:true});
  return {sync,getBannerMargin};
})();
