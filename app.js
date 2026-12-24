const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog')
const paths={
 book:'M12 6Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 repeat:'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v6l4 2',
 list:'M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1',
 gear:'M10 2h4l1 3 3 1 2 0 2 4-3 2 1 3 1 2-3 3-3-1-1 3h-4l-1-3-3 1-3-3 2-4-3-3 2-4 3 0 2-1zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 court:'M2 8l10-5 10 5H2M5 11v7m5-7v7m4-7v7m5-7v7M2 21h20',
 scale:'M12 3v17m-5 1h10M3 7l18-2M5 7l-4 8h8L5 7m14-2-4 9h8l-4-9M1 15q4 6 8 0m6-1q4 6 8 0',
 hammer:'M9 7l7 7 4-4-7-7zM8 8l6-6m1 13 6-6M12 11L3 20l-1-1 9-9M12 21h10',
 arrow:'M4 12h16m-6-6 6 6-6 6',plus:'M4 12h16M12 4v16',
 calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4'}
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const subjects=['憲法','民法','刑法'], grades=['もう一度','難しい','普通','簡単'], tabs=['ホーム','復習','学習記録']
const key='tanto-v1'
let db=JSON.parse(localStorage.getItem(key))||{totals:[null,null,null],items:{}}, page=0, filter='',timer
const rows=()=>Object.entries(db.items).sort((a,b)=>b[1].at-a[1].at)
const queue=()=>rows().filter(([,v])=>v.due).sort((a,b)=>a[1].due-b[1].due)
const due=()=>queue().filter(([,v])=>v.due<=Date.now())
const title=id=>subjects[id[0]]+'　第'+id.slice(2)+'問'
const date=t=>new Date(t).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})
const escapeText=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;')
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',3200)}
function save(next,msg){
 try{localStorage.setItem(key,JSON.stringify(next))}catch{alert('保存できません。ブラウザの空き容量を確認してください。');return}
 db=next;modal.close();render();toast(msg)
}
$('#logo').innerHTML=icon('book')+'短答ノート'
$('#settings').innerHTML=icon('gear')
$('#settings').onclick=settings
function go(i){page=i;render();window.scrollTo(0,0)}
function render(){
 $('nav').innerHTML=tabs.map((t,i)=>`<button onclick="go(${i})" class="${page===i?'active':''}">${icon(['grid','repeat','list'][i])}${t}</button>`).join('')
 const q=queue(), n=due().length
 if(page){
 const entries=page===1?q:rows().filter(([id])=>id.startsWith(filter))
 main.innerHTML=`<div class="row"><h1>${page===1?'復習予定':'学習記録'}</h1>${page===1?`<button onclick="start()">復習を始める（${n}）</button>`:`<button onclick="record(0)">＋ 記録する</button>`}</div>${page===2?'<p class="muted">問題ごとの最新結果</p><select aria-label="科目" onchange="filter=this.value;render()"><option value="">全科目</option>'+subjects.map((s,i)=>`<option value="${i}" ${filter==i&&filter!==''?'selected':''}>${s}</option>`).join('')+'</select>':''}
 ${entries.map(([id,v])=>`<section class="panel"><div class="row"><b>${title(id)}</b><button onclick="record(${id[0]},'${id}',${page===1})">${page===1?'復習する':'記録・編集'}</button></div><small>${v.grade===-1?'正解':v.grade===0?'不正解':grades[v.grade]} ・ ${date(v.at)}${v.due?'　次回 '+(v.due<=Date.now()?'復習できます':date(v.due)):''}</small>${page===2?`<p class="note">${escapeText(v.note)}</p>`:''}</section>`).join('')||'<section class="panel">該当する問題はありません。</section>'}`
 return
 }
 main.innerHTML=`<div class="row"><h1>学習ダッシュボード</h1><time>${new Date().toLocaleDateString('ja-JP',{month:'long',day:'numeric',weekday:'short'})}</time></div>
 <section class="hero"><h2>${icon('repeat')}今日の復習</h2><div><b>${n}</b> 問</div><button onclick="start()">${n?'復習を始める':q.length?'復習予定を見る':'学習を記録する'} ${icon('arrow')}</button></section>
 <div class="row"><h2>科目別の進捗</h2><button class="link" onclick="settings()">問題数を設定 ${icon('gear')}</button></div>
 <div class="cards">${subjects.map((s,i)=>{
 const count=rows().filter(([id])=>+id[0]===i).length,total=db.totals[i],pct=total?Math.floor(count*100/total):0
 return `<article style="--c:${['#198579','#506eb3','#bb7535'][i]};--bg:${['#e1f4ee','#eaf0fd','#fff0df'][i]}"><h2><span class="badge">${icon(['court','scale','hammer'][i])}</span>${s}</h2><div class="row" style="margin-top:16px"><span><b>${count}</b> <small>/ ${total||'未設定'} 問</small></span><strong style="font-size:16px;color:var(--c)">${total?pct+'%':'—'}</strong></div><div class="track"><div style="width:${pct}%"></div></div><button onclick="record(${i})">${icon('plus')}記録する</button></article>`
 }).join('')}</div>
 <div class="row"><h2>${icon('calendar')}今後7日間の復習</h2><button class="link" onclick="go(1)">一覧を見る →</button></div>
 <section class="panel week">${Array.from({length:7},(_,i)=>{
 const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+i)
 const end=new Date(d);end.setDate(d.getDate()+1)
 return `<div><small>${i?d.toLocaleDateString('ja-JP',{weekday:'short',day:'numeric'}):'今日'}</small><b>${q.filter(([,v])=>(!i||v.due>=d)&&v.due<end).length}</b></div>`
 }).join('')}</section><footer>司法試験　短答パーフェクト 学習管理 ｜ 非公式</footer>`
}
function start(){
 const id=due()[0]?.[0]
 if(id)record(+id[0],id,true)
 else if(!queue().length&&page===0)record(0)
 else if(page===0)go(1)
 else toast('今すぐ復習する問題はありません')
}
function openForm(t,html){
 modal.innerHTML=`<form><div class="row"><h2>${t}</h2><button type="button" onclick="modal.close()" aria-label="閉じる">×</button></div>${html}</form>`
 if(!modal.open)modal.showModal()
 return $('form')
}
function record(i,id,review=false){
 const old=db.items[id]
 const f=openForm(review?'復習する':'学習を記録',`<label>科目<select id="subject" ${old?'disabled':''}>${subjects.map((s,j)=>`<option value="${j}" ${i===j?'selected':''}>${s}</option>`).join('')}</select></label>
 <label>問題番号<input type="number" id="num" min="1" required value="${old?id.slice(2):''}" ${old?'readonly':''}></label>
 <label>メモ（任意）<textarea maxlength="3000" placeholder="間違えた理由や条文など"></textarea></label>
 ${review?`<p>次回の復習まで</p><div class="row">${grades.map((g,j)=>`<button value="${j}" class="${j===0?'wrong':''}"><span>${g}<br><small>${j?advance(old,j).days+'日':'10分'}</small></span></button>`).join('')}</div>`:`<div class="row"><button value="0" class="wrong">× 不正解</button><button value="-1" class="primary">○ 正解</button></div>${old?'<div class="row"><button type="button" id="del">削除</button><button value="memo">メモを保存</button></div>':''}`}`)
 $('textarea').value=old?.note||''
 if($('#del'))$('#del').onclick=()=>{if(confirm('この問題の記録を削除しますか？')){const items={...db.items};delete items[id];save({...db,items},'削除しました')}}
 f.onsubmit=e=>{
 e.preventDefault()
 const s=$('#subject').value,num=+$('#num').value,k=s+'-'+num,prev=db.items[k]
 if(num>(db.totals[s]||99999))return alert('問題番号が範囲外です')
 if(prev&&!old&&!confirm('登録済みです。今回の結果で更新しますか？'))return
 const g=e.submitter.value
 const v=g==='memo'?{...prev}:g==='-1'&&!prev?.due?{at:Date.now(),grade:-1,due:null,days:0}:advance(prev,g==='-1'?2:+g)
 v.note=$('textarea').value||(!old&&prev?prev.note:'')
 save({...db,items:{...db.items,[k]:v}},v.due?'次回の復習　'+date(v.due):'記録しました')
 if(review&&!modal.open&&due().length)start()
 }
}
function settings(){
 const f=openForm('設定',`<p>お使いの版の総問題数を入力してください。</p>${subjects.map((s,i)=>`<label>${s}<input type="number" min="${Math.max(1,...rows().filter(([k])=>+k[0]===i).map(([k])=>+k.slice(2)))}" max="99999" value="${db.totals[i]||''}"></label>`).join('')}<button class="primary">保存する</button><hr><h2>バックアップ</h2><p>記録はこのブラウザにのみ保存されます。定期的にファイルを保存してください。</p><div class="row"><button type="button" id="out">書き出す</button><button type="button" id="restore">読み込む</button></div><input hidden type="file" accept=".json">`)
 f.onsubmit=e=>{e.preventDefault();save({...db,totals:Array.from(f.querySelectorAll('[type=number]'),x=>+x.value||null)},'設定を保存しました')}
 $('#out').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}))
 a.download='tanto-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const file=$('[type=file]')
 $('#restore').onclick=()=>file.click()
 file.onchange=async()=>{
 try{
 const data=JSON.parse(await file.files[0].text())
 if(!Array.isArray(data.totals)||data.totals.length!==3||!data.totals.every(n=>n===null||Number.isInteger(n)&&n>0&&n<=99999)||data.items?.constructor!==Object)throw Error()
 for(const [k,v] of Object.entries(data.items)){
 if(!/^[012]-[1-9]\d{0,4}$/.test(k)||+k.slice(2)>(data.totals[k[0]]||99999)||typeof v.note!=='string'||![-1,0,1,2,3].includes(v.grade)||!Number.isInteger(v.days)||v.days<0||!Number.isFinite(v.at)||!(v.due===null||Number.isFinite(v.due)))throw Error()
 }
 if(confirm('現在の記録をファイルの内容で置き換えますか？'))save(data,'読み込みました')
 }catch{alert('ファイルを確認してください')}
 }
}
render()
setInterval(()=>{if(!modal.open&&page!==2)render()},30000)
window.addEventListener('storage',e=>{if(e.key===key)location.reload()})
