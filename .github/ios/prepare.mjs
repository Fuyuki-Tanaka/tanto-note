import {mkdirSync, readFileSync, writeFileSync, copyFileSync} from 'node:fs'
const read = name => readFileSync('../../' + name, 'utf8')
mkdirSync('www', {recursive:true})
for (const name of ['schedule.js', 'subjects.js', 'privacy.html', 'court.svg', 'favicon.png', 'tanto.png', 'style.css']) {
  copyFileSync('../../' + name, 'www/' + name)
}
const config = JSON.parse(readFileSync('monetization-config.json', 'utf8'))
if (!['test','production'].includes(config.mode) ||
    !/^ca-app-pub-\d+~\d+$/.test(config.appId) ||
    !/^ca-app-pub-\d+\/\d+$/.test(config.bannerId) ||
    config.productId !== 'net.xdcyw.tanto.adfree.monthly' ||
    (config.mode === 'production' && [config.appId,config.bannerId].some(s=>s.includes('3940256099942544')))) throw Error('Invalid monetization configuration')
writeFileSync('www/style.css',read('style.css')+'\n'+readFileSync('monetization.css','utf8')+'\n'+readFileSync('native-tabs.css','utf8'))
writeFileSync('www/privacy.html',read('privacy.html').replace(
  '開発者による自動同期、広告配信、行動追跡は行いません。',
  '開発者による自動同期は行いません。iOS版の無料プランでは同意状況に応じてGoogle AdMob SDKによる非パーソナライズ広告を表示し、広告配信・不正防止・測定に必要な端末・通信情報等をGoogleが扱う場合があります。学習記録やメモを広告SDKへ渡しません。Appleのアプリ内課金により購入状況を確認します。広告非表示プランの有効期間中は広告を表示しません。'))
const html = read('index.html').replace(/<!-- web:start -->[\s\S]*?<!-- web:end -->/g, '')
  .replace('initial-scale=1"', 'initial-scale=1,viewport-fit=cover"')
  .replace(/<title>.*?<\/title>/, '<title>短答ノート</title>')
if (html.includes('serviceWorker')) throw Error('Web-only script included')
writeFileSync('www/index.html', html)
const js = read('app.js')
  .replace('function render(){', 'function render(){\n window.TantoNativeTabs?.sync(page,modal.open)')
  .replace("openForm('設定',`<h2>科目の管理</h2>", "openForm('設定',`<button type=\"button\" id=\"tanto-open-paywall\"><span class=\"plan-entry-icon\" aria-hidden=\"true\">✦</span><span class=\"plan-entry-copy\"><b>広告非表示プラン</b><small class=\"plan-entry-detail\">広告を非表示にして学習に集中</small></span><span class=\"plan-entry-meta\"><span class=\"plan-entry-status\"></span><span class=\"plan-entry-chevron\" aria-hidden=\"true\">›</span></span></button><h2>科目の管理</h2>")
  .replace('modal.close();render();if(msg)toast(msg)', "modal.close();render();if(msg)toast(msg)\n if(ids.length)window.dispatchEvent(new Event('tanto-study-saved'))")
if(!js.includes('id="tanto-open-paywall"') || !js.includes("new Event('tanto-study-saved')")) throw Error('Native settings hooks changed')
const start = js.indexOf(" $('#out').onclick=")
const end = js.indexOf(" const file=$('[type=file]')", start)
if (start < 0 || end < 0) throw Error('Backup handler changed')
const native = 'const TANTO_MONETIZATION_CONFIG = '+JSON.stringify(config)+';\n'+readFileSync('native-tabs.js','utf8')+'\n'+readFileSync('monetization.js','utf8')+'\n'+readFileSync('native.js', 'utf8')
writeFileSync('www/app.js', native + '\n' + js.slice(0,start)
  .replace('このブラウザにのみ保存されます。定期的にファイルを保存してください。','このアプリ内に保存されます。Web版の記録は「読み込む」で移せます。機種変更の前に「書き出す」でファイルに保存してください。')
  .replace('ブラウザの空き容量','端末の空き容量')
  + " $('#out').onclick=()=>shareBackup(JSON.stringify(db))\n" + js.slice(end))
