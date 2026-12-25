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
    !/^ca-app-pub-\d+\/\d+$/.test(config.interstitialId) ||
    ![config.bannerId,config.interstitialId].every(x=>x.split('/')[0]===config.appId.split('~')[0]) ||
    config.bannerId===config.interstitialId ||
    config.productId !== 'net.xdcyw.tanto.adfree.monthly' ||
    (config.mode === 'production' && [config.appId,config.bannerId,config.interstitialId].some(s=>s.includes('3940256099942544')))) throw Error('Invalid monetization configuration')
writeFileSync('www/style.css',read('style.css')+'\n'+readFileSync('monetization.css','utf8')+'\n'+readFileSync('native-tabs.css','utf8')+'\n'+readFileSync('interface.css','utf8'))
// Build the native privacy page from the same version-scoped public policy.
const escapeHTML = value => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const renderPolicyText = value => {
  // Only the simple HTTPS links used in PRIVACY.md are supported.
  const link = /\[([^\]\n]+)\]\((https:\/\/[^\s()]+)\)/g
  let out='', pos=0
  for(const match of value.matchAll(link)){
    out += escapeHTML(value.slice(pos,match.index)) + '<a href="'+escapeHTML(match[2])+'" target="_blank" rel="noopener noreferrer">'+escapeHTML(match[1])+'</a>'
    pos = match.index+match[0].length
  }
  return out+escapeHTML(value.slice(pos))
}
const policy = read('PRIVACY.md')
const blocks = policy.trim().split(/\n\s*\n/)
if(!blocks.shift()?.startsWith('# 短答ノート プライバシーポリシー') ||
   !policy.includes('App Tracking Transparency（ATT）') ||
   !policy.includes('追跡を許可しない場合は広告をリクエストせず') ||
   !policy.includes('Web版とiOS 1.0には広告・購入機能がありません。')) throw Error('Native privacy policy is incomplete')
const body = blocks.map(block => {
  if(block.startsWith('## ')) return '<h2>'+escapeHTML(block.slice(3))+'</h2>'
  return '<p>'+renderPolicyText(block)+'</p>'
}).join('\n')
const policyTemplate = read('privacy.html')
const policyStart = '<h1>短答ノート プライバシーポリシー</h1>'
const policyEnd = '</main></body></html>'
if(!policyTemplate.includes(policyStart)||!policyTemplate.includes(policyEnd)) throw Error('Native privacy template changed')
writeFileSync('www/privacy.html',policyTemplate.slice(0,policyTemplate.indexOf(policyStart)+policyStart.length)+'\n'+body+'\n'+policyEnd+'\n')
const html = read('index.html').replace(/<!-- web:start -->[\s\S]*?<!-- web:end -->/g, '')
  .replace('initial-scale=1"', 'initial-scale=1,viewport-fit=cover"')
  .replace(/<title>.*?<\/title>/, '<title>短答ノート</title>')
if (html.includes('serviceWorker')) throw Error('Web-only script included')
writeFileSync('www/index.html', html)
const js = read('app.js')
  .replace('function settings(){','function settings(manageSubjects=false){')
  .replace(' const readTotals=()=>{',' enhanceNativeSettings(f,manageSubjects)\n const readTotals=()=>{')
  .replace('message))settings()}catch','message))settings(true)}catch')
  .replace("onclick=\"settings()\">科目・問題数を設定","onclick=\"settings(true)\">科目・問題数を設定")
  .replace('<footer>司法試験・予備試験　短答ノート 学習管理 ｜ 非公式</footer>','')
  .replace('function render(){', 'function render(){\n window.TantoNativeTabs?.sync(page,modal.open)')
  .replace("openForm('設定',`<h2>科目の管理</h2>", "openForm('設定',`<button type=\"button\" id=\"tanto-open-paywall\"><span class=\"plan-entry-icon\" aria-hidden=\"true\">✦</span><span class=\"plan-entry-copy\"><b>広告非表示プラン</b><small class=\"plan-entry-detail\">広告を非表示にして学習に集中</small></span><span class=\"plan-entry-meta\"><span class=\"plan-entry-status\"></span><span class=\"plan-entry-chevron\" aria-hidden=\"true\">›</span></span></button><h2>科目の管理</h2>")
  .replace('modal.close();render();if(msg)toast(msg)', "modal.close();render();if(msg)toast(msg)\n if(ids.length)window.dispatchEvent(new CustomEvent('tanto-study-saved',{detail:{count:ids.length}}))")
if(!js.includes('id="tanto-open-paywall"') || !js.includes("new CustomEvent('tanto-study-saved',{detail:{count:ids.length}})") || !js.includes('enhanceNativeSettings(f,manageSubjects)')) throw Error('Native settings hooks changed')
const start = js.indexOf(" $('#out').onclick=")
const end = js.indexOf(" const file=$('[type=file]')", start)
if (start < 0 || end < 0) throw Error('Backup handler changed')
const native = 'const TANTO_MONETIZATION_CONFIG = '+JSON.stringify(config)+';\n'+readFileSync('native-tabs.js','utf8')+'\n'+readFileSync('settings-ui.js','utf8')+'\n'+readFileSync('monetization.js','utf8')+'\n'+readFileSync('native.js', 'utf8')
writeFileSync('www/app.js', native + '\n' + js.slice(0,start)
  .replace('このブラウザにのみ保存されます。定期的にファイルを保存してください。','このアプリ内に保存されます。Web版の記録は「読み込む」で移せます。機種変更の前に「書き出す」でファイルに保存してください。')
  .replace('ブラウザの空き容量','端末の空き容量')
  + " $('#out').onclick=()=>shareBackup(JSON.stringify(db))\n" + js.slice(end))
