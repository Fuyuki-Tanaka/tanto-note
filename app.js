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
// Preserve the original storage IDs for 憲法, 民法Ⅰ and 刑法.
const subjects=['憲法','民法Ⅰ','刑法','民法Ⅱ','行政法','商法','民事訴訟法','刑事訴訟法']
const order=[0,4,1,3,5,6,2,7]
const bySubject=fn=>order.map(i=>fn(subjects[i],i))
const grades=['もう一度','難しい','普通','簡単'], tabs=['ホーム','復習','学習記録']
const key='tanto-v1'
let db=JSON.parse(localStorage.getItem(key))||{totals:[null,null,null],items:{}}, page=0, filter='',timer
function prepare(data){
 while(data.totals.length<subjects.length)data.totals.push(null)
 return normalizeSchedule(data)
}
prepare(db)
const rows=()=>Object.entries(db.items).sort((a,b)=>b[1].at-a[1].at)
const queue=()=>rows().filter(([,v])=>v.due).sort((a,b)=>a[1].due-b[1].due)
const due=()=>queue().filter(([,v])=>v.due<=Date.now())
const title=id=>subjects[id[0]]+'　第'+id.slice(2)+'問'
const date=t=>new Date(t).toLocaleDateString('ja-JP',{month:'numeric',day:'numeric'})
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
 const counts=subjects.map(()=>0)
 for(const k of Object.keys(db.items))counts[k[0]]++
 if(page){
 const entries=page===1?q:rows().filter(([id])=>id.startsWith(filter))
 main.innerHTML=`<div class="row"><h1>${page===1?'復習予定':'学習記録'}</h1>${page===1?`<button onclick="start()">復習を始める（${n}）</button>`:`<button onclick="record(+filter)">＋ 記録する</button>`}</div>${page===2?'<p class="muted">問題ごとの最新結果</p><select aria-label="科目" onchange="filter=this.value;render()"><option value="">全科目</option>'+bySubject((s,i)=>`<option value="${i}" ${filter==i&&filter!==''?'selected':''}>${s}</option>`).join('')+'</select>':''}
 ${entries.map(([id,v])=>`<section class="panel"><div class="row"><b>${title(id)}</b><button onclick="record(${id[0]},'${id}',${page===1})">${page===1?'復習する':'記録・編集'}</button></div><small>${resultLabel(v)} ・ ${date(v.at)}${v.due?'　次回 '+(v.due<=Date.now()?'復習できます':date(v.due)):''}</small>${page===2?`<p class="note">${escapeText(v.note)}</p>`:''}</section>`).join('')||'<section class="panel">該当する問題はありません。</section>'}`
 return
 }
 main.innerHTML=`<div class="row"><h1>学習ダッシュボード</h1><time>${new Date().toLocaleDateString('ja-JP',{month:'long',day:'numeric',weekday:'short'})}</time></div>
 <section class="hero"><h2>${icon('repeat')}今日の復習</h2><div><b>${n}</b> 問</div><button onclick="start()">${n?'復習を始める':q.length?'復習予定を見る':'学習を記録する'} ${icon('arrow')}</button></section>
 <div class="row"><h2>科目別の進捗</h2><button class="link" onclick="settings()">問題数を設定 ${icon('gear')}</button></div>
 <div class="cards">${bySubject((s,i)=>{
 const count=counts[i],total=db.totals[i],pct=total?Math.floor(count*100/total):0
 return `<article style="--c:${['#198579','#506eb3','#bb7535','#506eb3','#487895','#87579a','#6862a0','#ae5552'][i]};--bg:${['#e1f4ee','#eaf0fd','#fff0df','#eaf0fd','#e5f3fc','#f5eaf8','#eeedff','#fceae9'][i]}"><h2><span class="badge">${icon(['court','scale','hammer','scale','court','book','list','list'][i])}</span>${s}</h2><div class="row" style="margin-top:16px"><span><b>${count}</b> <small>/ ${total||'未設定'} 問</small></span><strong style="font-size:16px;color:var(--c)">${total?pct+'%':'—'}</strong></div><div class="track"><div style="width:${pct}%"></div></div><button onclick="record(${i})">${icon('plus')}まとめて記録</button></article>`
 }).join('')}</div>
 <div class="row"><h2>${icon('calendar')}今後7日間の復習</h2><button class="link" onclick="go(1)">一覧を見る →</button></div>
 <section class="panel week">${Array.from({length:7},(_,i)=>{
 const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+i)
 const end=new Date(d);end.setDate(d.getDate()+1)
 return `<div><small>${i?d.toLocaleDateString('ja-JP',{weekday:'short',day:'numeric'}):'今日'}</small><b>${q.filter(([,v])=>(!i||v.due>=d)&&v.due<end).length}</b></div>`
 }).join('')}</section><footer>司法試験・予備試験　短答パーフェクト 学習管理 ｜ 非公式</footer>`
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
 if(!id)return batch(i)
 const old=db.items[id]
 const f=openForm(review?'復習する':'学習を記録',`<label>科目<select id="subject" ${old?'disabled':''}>${bySubject((s,j)=>`<option value="${j}" ${i===j?'selected':''}>${s}</option>`).join('')}</select></label>
 <label>問題番号<input type="number" id="num" min="1" required value="${old?id.slice(2):''}" ${old?'readonly':''}></label>
 <label>メモ（任意）<textarea maxlength="3000" placeholder="間違えた理由や条文など"></textarea></label>
 ${review?`<p>次回の復習まで</p><div class="row">${grades.map((g,j)=>`<button value="${j}" class="${j===0?'wrong':''}"><span>${g}<br><small>${advance(old,j).days+'日後'}</small></span></button>`).join('')}</div>`:`<div class="row"><button value="-1">${mark(-1,'正解')}</button><button value="1">${mark(1,'不安')}</button><button value="0">${mark(0,'誤答')}</button></div>${old?'<div class="row"><button type="button" id="del">削除</button><button value="memo">メモを保存</button></div>':''}`}`)
 $('textarea').value=old?.note||''
 if($('#del'))$('#del').onclick=()=>{if(confirm('この問題の記録を削除しますか？')){const items={...db.items};delete items[id];save({...db,items},'削除しました')}}
 f.onsubmit=e=>{
 e.preventDefault()
 const s=$('#subject').value,num=+$('#num').value,k=s+'-'+num,prev=db.items[k]
 if(num>(db.totals[s]||99999))return alert('問題番号が範囲外です')
 if(prev&&!old&&!confirm('登録済みです。今回の結果で更新しますか？'))return
 if(!e.submitter)return
 const g=e.submitter.value
 const v=g==='memo'?{...prev}:review?advance(prev,+g):assess(prev,+g)
 v.note=$('textarea').value||(!old&&prev?prev.note:'')
 save({...db,items:{...db.items,[k]:v}},v.due?'次回の復習　'+date(v.due):'記録しました')
 if(review&&!modal.open&&due().length)start()
 }
}
function settings(){
 const f=openForm('設定',`<p>お使いの版の総問題数を入力してください。</p><div class="totals">${bySubject((s,i)=>`<label>${s}<input name="total${i}" type="number" inputmode="numeric" min="${Math.max(1,...rows().filter(([k])=>+k[0]===i).map(([k])=>+k.slice(2)))}" max="99999" value="${db.totals[i]||''}"></label>`).join('')}</div><button class="primary">保存する</button><hr><h2>バックアップ</h2><p>記録はこのブラウザにのみ保存されます。定期的にファイルを保存してください。</p><div class="row"><button type="button" id="out">書き出す</button><button type="button" id="restore">読み込む</button></div><input hidden type="file" accept=".json">`)
 f.onsubmit=e=>{e.preventDefault();save({...db,totals:subjects.map((_,i)=>+f.elements['total'+i].value||null)},'設定を保存しました')}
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
 if(!Array.isArray(data.totals)||![3,subjects.length].includes(data.totals.length)||!data.totals.every(n=>n===null||Number.isInteger(n)&&n>0&&n<=99999)||data.items?.constructor!==Object)throw Error()
 for(const [k,v] of Object.entries(data.items)){
 if(+k[0]>=data.totals.length||!/^[0-9]-[1-9]\d{0,4}$/.test(k)||+k.slice(2)>(data.totals[k[0]]||99999)||typeof v.note!=='string'||![-1,0,1,2,3].includes(v.grade)||!Number.isInteger(v.days)||v.days<0||!Number.isFinite(v.at)||!(v.due===null||Number.isFinite(v.due)))throw Error()
 }
 if(confirm('現在の記録をファイルの内容で置き換えますか？'))save(prepare(data),'読み込みました')
 }catch{alert('ファイルを確認してください')}
 }
}
render()
setInterval(()=>{if(!modal.open&&page!==2)render()},30000)
window.addEventListener('storage',e=>{if(e.key===key)location.reload()})

function mark(grade,label=''){
 const kind=grade===0?'cross':grade===1?'triangle':'circle'
 const shape={
  circle:'<circle cx="12" cy="12" r="8.7"/>',
  triangle:'<path d="M12 3 22 20H2Z"/>',
  cross:'<path d="M5 5 19 19M5 19 19 5"/>'
 }[kind]
 return `<span class="mark ${kind}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${shape}</svg>${label}</span>`
}

function resultLabel(v){
 return mark(v.grade,({'-1':'正解',0:'誤答',1:'不安',2:'普通',3:'簡単'})[v.grade])
}

function assess(previous,grade,now=Date.now()){
 if(grade===-1 && !previous?.due)return {at:now,grade,due:null,days:0}
 // An uncertain answer always comes back tomorrow, even after a long interval.
 return advance(grade===1?null:previous,grade===-1?2:grade,now)
}

function batch(initial){
 const form=openForm('まとめて記録',`
 <div class="range">
 <label>科目<select id="course">${bySubject((s,i)=>`<option value="${i}" ${initial===i?'selected':''}>${s}</option>`).join('')}</select></label>
 <label>開始番号<input id="first" type="number" inputmode="numeric" min="1" required></label>
 <label>終了番号<input id="last" type="number" inputmode="numeric" min="1" required></label>
 </div>
 <div class="bulk"><button type="button" id="fill" aria-label="未選択をすべて正解にする">未選択をすべて${mark(-1)}</button><button type="button" id="clear">選択解除</button></div>
 <div class="legend">${mark(-1,'正解')}${mark(1,'不安（翌日）')}${mark(0,'誤答（翌日）')}</div>
 <div id="answers"></div>
 <div class="batchFoot"><small id="summary" aria-live="polite"></small><button class="primary" id="commit">保存</button></div>`)
 form.classList.add('batch')
 const course=$('#course'),first=$('#first'),last=$('#last'),list=$('#answers')
 const selected=new Map(),notes=new Map()
 let keys=[]
 function defaults(){
  const limit=db.totals[course.value]||99999
  let n=1
  while(n<=limit && db.items[course.value+'-'+n])n++
  first.max=last.max=limit
  first.value=n>limit?1:n
  last.value=Math.min(+first.value+9,limit)
  draw()
 }
 function update(){
  const chosen=keys.filter(k=>selected.has(k))
  const existing=chosen.filter(k=>db.items[k]).length
  $('#summary').textContent=chosen.length+' / '+keys.length+'問 選択'+(existing?'（更新 '+existing+'問）':'')
  $('#commit').disabled=!chosen.length
  $('#commit').textContent=chosen.length?chosen.length+'問を保存':'評価を選択'
  $('#fill').disabled=chosen.length===keys.length
  $('#clear').disabled=!chosen.length
  for(const b of list.querySelectorAll('[data-grade]')){
   b.setAttribute('aria-pressed',selected.get(b.dataset.key)===+b.dataset.grade)
  }
 }
 function draw(){
  const start=+first.value,end=+last.value
  keys=[]
  if(!first.validity.valid||!last.validity.valid||end<start||end-start>=200){
   list.textContent='1〜'+first.max+'の範囲で、開始から終了まで200問以内にしてください。'
   return update()
  }
  for(let n=start;n<=end;n++)keys.push(course.value+'-'+n)
  list.innerHTML=keys.map(k=>{
   const prev=db.items[k],n=k.slice(2)
   return `<div class="answer"><div class="choices">
    <div><b>第${n}問</b>${prev?`<small>前回 ${resultLabel(prev)}</small>`:''}</div>
    ${[[-1,'正解'],[1,'不安'],[0,'誤答']].map(([g,label])=>`<button type="button" data-key="${k}" data-grade="${g}" aria-label="第${n}問 ${label}">${mark(g)}</button>`).join('')}
    <button type="button" class="pen" aria-label="第${n}問のメモ" aria-expanded="false">メモ</button>
   </div><textarea hidden maxlength="3000" data-note="${k}" aria-label="第${n}問のメモ欄" placeholder="評価と一緒に保存されます"></textarea></div>`
  }).join('')
  for(const area of list.querySelectorAll('textarea')){
   const k=area.dataset.note
   area.value=notes.get(k)??db.items[k]?.note??''
   area.oninput=()=>notes.set(k,area.value)
  }
  list.scrollTop=0
  update()
 }
 course.onchange=defaults
 first.oninput=last.oninput=draw
 $('#fill').onclick=()=>{for(const k of keys)if(!selected.has(k))selected.set(k,-1);update()}
 $('#clear').onclick=()=>{for(const k of keys)selected.delete(k);update()}
 list.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.classList.contains('pen')){
   const area=b.closest('.answer').querySelector('textarea')
   area.hidden=!area.hidden
   b.setAttribute('aria-expanded',!area.hidden)
   if(!area.hidden)area.focus()
   return
  }
  const {key,grade}=b.dataset
  if(selected.get(key)===+grade)selected.delete(key)
  else selected.set(key,+grade)
  update()
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const chosen=keys.filter(k=>selected.has(k))
  if(!chosen.length)return
  const existing=chosen.filter(k=>db.items[k]).length
  if(existing&&!confirm(existing+'問の記録と復習予定を更新しますか？'))return
  const items={...db.items},now=Date.now()
  for(const k of chosen){
   items[k]={...assess(items[k],selected.get(k),now),note:notes.get(k)??items[k]?.note??''}
  }
  save({...db,items},chosen.length+'問を記録しました')
 }
 defaults()
}
