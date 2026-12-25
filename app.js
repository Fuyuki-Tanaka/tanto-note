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
// Subject IDs remain stable across migration, archive and restore.
const bySubject=fn=>activeSubjectIds(db).map(i=>fn(escapeText(db.catalog[i].name),i))
const grades=['もう一度','難しい','普通','簡単'], tabs=['ホーム','復習','学習記録','カレンダー']
const key='tanto-v1'
let db=JSON.parse(localStorage.getItem(key))||{totals:[null,null,null],items:{}}, page=0, filter='',timer
function prepare(data){
 migrateSubjects(data)
 if(!data.history){
  data.history={}
  logAnswers(data,Object.keys(data.items))
 }
 migrateAttempts(data)
 return normalizeSchedule(data)
}
prepare(db)
const rows=()=>Object.entries(db.items).filter(([k])=>isActiveSubject(db,subjectId(k))).sort((a,b)=>b[1].at-a[1].at)
const queue=()=>rows().filter(([,v])=>v.due).sort((a,b)=>a[1].due-b[1].due)
const due=()=>queue().filter(([,v])=>v.due<=Date.now())
const title=id=>escapeText(db.catalog[subjectId(id)].name)+'　第'+questionNumber(id)+'問'
const answersFor=id=>db.attempts[id]||[]
const answerCount=id=>answersFor(id).length
const countLabel=id=>answersFor(id).some(a=>a.source==='legacy')?'累計 '+answerCount(id)+'回以上':'累計 '+answerCount(id)+'回'
function answerHistoryHTML(id){
 const list=answersFor(id)
 const old=list.some(a=>a.source==='legacy')
 const counts=[-1,1,0].map(g=>list.filter(a=>attemptSymbol(a.grade)===g).length)
 return `<section class="attempt-card"><h3>回答履歴</h3>
  <div class="attempt-summary"><strong>${list.length}<small>回${old?'以上':''}</small></strong><span>${mark(-1,String(counts[0]))} ${mark(1,String(counts[1]))} ${mark(0,String(counts[2]))}</span></div>
  ${old?'<p class="attempt-hint">旧版の記録は1日ごとの最終結果のみ残っています。表示回数は確認できる分の最低回数です。</p>':''}
  ${list.length?`<ol class="attempt-list">${[...list].reverse().map((a,i)=>{
    const d=new Date(a.at),label=d.toLocaleDateString('ja-JP',{year:'numeric',month:'numeric',day:'numeric'})+
      (a.dateOnly?'': ' '+d.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'}))
    return `<li><span><small>第${list.length-i}回${a.source==='legacy'?'（旧版）':''}</small><time>${label}</time></span>
       <span>${resultLabel(a)}</span></li>`
  }).join('')}</ol>`:'<p class="attempt-hint">まだ回答履歴はありません。</p>'}
 </section>`
}
function showAnswerHistory(id){
 const f=openForm(title(id),answerHistoryHTML(id))
 f.classList.add('history-form');f.onsubmit=e=>e.preventDefault()
}
const date=t=>new Date(t).toLocaleDateString('ja-JP',{month:'numeric',day:'numeric'})
const escapeText=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\"','&quot;').replaceAll("'",'&#39;')
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',3200)}
function logAnswers(data,ids){
 for(const id of ids){
  const v=data.items[id]
  const day=reviewDay(v.at)
  data.history[day]??={}
  data.history[day][id]=symbolOf(v)
 }
}
function save(next,msg,ids=[],mode='answer',selectedGrades={}){
 if(ids.length){
  next.history=structuredClone(db.history)
  logAnswers(next,ids)
  next.attempts=recordAttempts(db.attempts,next.items,ids,mode,selectedGrades)
 }
 try{localStorage.setItem(key,JSON.stringify(next))}catch{alert('保存できません。ブラウザの空き容量を確認してください。');return false}
 db=next
 if(filter!==''&&!isActiveSubject(db,+filter))filter=''
 if(calendarCourse!==''&&!isActiveSubject(db,+calendarCourse))calendarCourse=''
 if(page===4&&!isActiveSubject(db,courseId))page=0
 modal.close();render();if(msg)toast(msg)
 return true
}
$('#logo').innerHTML='<img src="tanto.png" width="33" height="33" alt="" style="border-radius:7px">短答ノート'
$('#settings').innerHTML=icon('gear')
$('#settings').onclick=settings
function go(i){if(i===3)selectedDay=reviewDay(Date.now());page=i;render();window.scrollTo(0,0)}
function render(){
 main.dataset.view=['home','records','records','calendar','board'][page]
 $('nav').innerHTML=tabs.map((t,i)=>`<button onclick="go(${i})" class="${(page===4?0:page)===i?'active':''}">${icon(['grid','repeat','list','calendar'][i])}${t}</button>`).join('')
 if(page===3)return calendarView()
 if(page===4)return boardView()
 const q=queue(), n=due().length
 const counts=db.catalog.map(()=>0), attemptTotals=db.catalog.map(()=>0)
 for(const [id,list] of Object.entries(db.attempts))attemptTotals[subjectId(id)]+=list.length
 for(const k of Object.keys(db.items))counts[subjectId(k)]++
 if(page){
 const entries=page===1?q:[...rows(),...Object.entries(db.attempts).filter(([id,list])=>!db.items[id]&&list.length&&isActiveSubject(db,subjectId(id))).map(([id,list])=>[id,{...list.at(-1),pastOnly:true,due:null}])].filter(([id])=>filter===''||subjectId(id)===+filter).sort((a,b)=>b[1].at-a[1].at)
 main.innerHTML=`<div class="row"><h1>${page===1?'復習予定':'学習記録'}</h1>${page===1?`<button onclick="start()">復習を始める（${n}）</button>`:`<button onclick="record(+filter)">＋ 記録する</button>`}</div>${page===2?'<p class="muted">問題ごとの回答回数と最新結果</p><select aria-label="科目" onchange="filter=this.value;render()"><option value="">全科目</option>'+bySubject((s,i)=>`<option value="${i}" ${filter==i&&filter!==''?'selected':''}>${s}</option>`).join('')+'</select>':''}
 <div class="recordList">${entries.map(([id,v])=>{
  const ready=v.due&&v.due<=Date.now()
  return `<section class="recordEntry"><div><b>${title(id)}</b><div class="meta">${v.pastOnly?'現在は未記録':resultLabel(v)}<span class="attempt-count">${countLabel(id)}</span><span>${date(v.at)} 記録</span>${v.due?`<span class="${ready?'ready':''}">${ready?'復習できます':'次回 '+date(v.due)}</span>`:''}</div></div>
  <div class="record-actions">${page===2?`<button type="button" class="history-link" onclick="showAnswerHistory('${id}')">履歴を見る</button>`:''}${v.pastOnly?'':`<button onclick="record(${subjectId(id)},'${id}',${page===1})">${page===1?'復習する':'記録・編集'}</button>`}</div>${page===2&&v.note?`<p class="note">${escapeText(v.note)}</p>`:''}</section>`
 }).join('')||`<div class="empty">${icon(page===1?'repeat':'book')}該当する問題はありません。</div>`}</div>`
 return
 }
 main.innerHTML=`<div class="row"><h1>学習ダッシュボード</h1><time>${new Date().toLocaleDateString('ja-JP',{month:'long',day:'numeric',weekday:'short'})}</time></div>
 <section class="hero"><h2>${icon('repeat')}今日の復習</h2><div><b>${n}</b> 問</div><button onclick="start()">${n?'復習を始める':q.length?'復習予定を見る':'学習を記録する'} ${icon('arrow')}</button></section>
 <div class="row"><h2>科目別の進捗</h2><button class="link" onclick="settings()">科目・問題数を設定 ${icon('gear')}</button></div>
 <div class="cards">${bySubject((s,i)=>{
 const count=counts[i],allAttempts=attemptTotals[i],total=db.totals[i],pct=total?+(count*100/total).toFixed(1):0
 return `<article style="--c:${['#198579','#506eb3','#bb7535','#506eb3','#487895','#87579a','#6862a0','#ae5552'][i%8]};--bg:${['#e1f4ee','#eaf0fd','#fff0df','#eaf0fd','#e5f3fc','#f5eaf8','#eeedff','#fceae9'][i%8]}"><h2><span class="badge">${icon(['court','scale','hammer','scale','court','book','list','list'][i%8])}</span>${s}</h2><div class="row progressCount"><span><b>${count}</b> <small>/ ${total||'未設定'} 問</small></span><strong class="percent">${total?pct+'%':'—'}</strong></div><div class="track"><div style="width:${pct}%"></div></div><span class="subject-attempts">回答記録 ${allAttempts}回</span><button onclick="record(${i})">${icon('plus')}まとめて記録</button><div class="shortcuts"><button onclick="board(${i})">問題一覧</button><button onclick="board(${i},0)" aria-label="${s}の誤答だけ">${mark(0,'だけ')}</button></div></article>`
 }).join('')}</div>
 <div class="row"><h2>${icon('calendar')}今後7日間の復習</h2><button class="link" onclick="go(1)">一覧を見る →</button></div>
 <section class="panel week">${Array.from({length:7},(_,i)=>{
 const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+i)
 const end=new Date(d);end.setDate(d.getDate()+1)
 return `<div><small>${i?d.toLocaleDateString('ja-JP',{weekday:'short',day:'numeric'}):'今日'}</small><b>${q.filter(([,v])=>(!i||v.due>=d)&&v.due<end).length}</b></div>`
 }).join('')}</section><footer>司法試験・予備試験　短答ノート 学習管理 ｜ 非公式</footer>`
}
function start(){
 const id=due()[0]?.[0]
 if(id)record(subjectId(id),id,true)
 else if(!queue().length&&page===0)record(activeSubjectIds(db)[0])
 else if(page===0)go(1)
 else toast('今すぐ復習する問題はありません')
}
function openForm(t,html){
 modal.innerHTML=`<form><div class="row"><h2>${t}</h2><button type="button" onclick="modal.close()" aria-label="閉じる">×</button></div>${html}</form>`
 if(!modal.open)modal.showModal()
 return modal.querySelector('form')
}
function record(i,id,review=false){
 if(!isActiveSubject(db,i))i=activeSubjectIds(db)[0]
 if(!id)return batch(i)
 const old=db.items[id]
 const f=openForm(review?'復習する':'学習を記録',`<label>科目<select id="subject" ${old?'disabled':''}>${bySubject((s,j)=>`<option value="${j}" ${i===j?'selected':''}>${s}</option>`).join('')}</select></label>
 <label>問題番号<input type="number" id="num" min="1" required value="${old?questionNumber(id):''}" ${old?'readonly':''}></label>
 <div class="stats">${resultLabel(old)}<small>次回の復習　${old.due?date(old.due):"予定なし"}</small></div><details class="attempt-details"><summary>${countLabel(id)}・過去の回答を見る</summary>${answerHistoryHTML(id)}</details><label>メモ（任意）<textarea maxlength="3000" placeholder="間違えた理由や条文など"></textarea></label>
 ${review?`<p>次回の復習まで</p><div class="row">${grades.map((g,j)=>`<button value="${j}" class="${j===0?'wrong':''}"><span>${g}<br><small>${advance(old,j).days+'日後'}</small></span></button>`).join('')}</div>`:`<div class="row"><button value="-1">${mark(-1,'正解')}</button><button value="1">${mark(1,'不安')}</button><button value="0">${mark(0,'誤答')}</button></div>${old?'<div class="row"><button type="button" id="del">削除</button><button value="memo">メモを保存</button></div>':''}`}`)
 $('textarea').value=old?.note||''
 if($('#del'))$('#del').onclick=()=>{if(confirm('この問題の回答履歴・復習予定・メモをすべて削除しますか？')){const items={...db.items};delete items[id];const history=structuredClone(db.history);for(const day of Object.values(history))delete day[id];const attempts={...db.attempts};delete attempts[id];save({...db,items,history,attempts},'削除しました')}}
 f.onsubmit=e=>{
 e.preventDefault()
 const s=$('#subject').value,num=+$('#num').value,k=s+'-'+num,prev=db.items[k]
 if(num>(db.totals[s]||99999))return alert('問題番号が範囲外です')
 if(prev&&!old&&!confirm('登録済みです。今回の結果で更新しますか？'))return
 if(!e.submitter)return
 const g=e.submitter.value
 const v=g==='memo'?{...prev}:review?advance(prev,+g):assess(prev,+g)
 v.note=$('textarea').value||(!old&&prev?prev.note:'')
 save({...db,items:{...db.items,[k]:v}},v.due?'次回の復習　'+date(v.due):'記録しました',g==='memo'?[]:[k],'answer',{[k]:+g})
 if(review&&!modal.open&&due().length)start()
 }
}
function settings(){
 const f=openForm('設定',`<h2>科目の管理</h2><p>追加・削除する科目と、各教材の総問題数を設定できます。削除した科目の記録は保持され、後から復元できます。</p>
 <div class="subject-add"><label>新しい科目名<input id="newSubjectName" maxlength="40" placeholder="例：民法 判例・一般教養"></label><button type="button" id="addSubject">追加</button></div>
 <div class="subject-list">${bySubject((s,i)=>`<div class="subject-item"><label>${s}<input aria-label="${s}の総問題数" name="total${i}" type="number" inputmode="numeric" min="${Math.max(1,...rows().filter(([k])=>subjectId(k)===i).map(([k])=>questionNumber(k)))}" max="99999" value="${db.totals[i]||''}" placeholder="総問題数"></label><button type="button" data-archive="${i}" ${activeSubjectIds(db).length===1?'disabled':''}>削除</button></div>`).join('')}</div>
 ${db.catalog.some(c=>c.archived)?`<details class="archived-subjects"><summary>削除済みの科目（${db.catalog.filter(c=>c.archived).length}）</summary>${db.catalog.map((c,i)=>c.archived?`<div class="row"><span>${escapeText(c.name)}</span><button type="button" data-restore="${i}">復元</button></div>`:'').join('')}</details>`:''}
 <button class="primary">保存する</button><hr><h2>バックアップ</h2><p>記録はこのブラウザにのみ保存されます。定期的にファイルを保存してください。</p><div class="row"><button type="button" id="out">書き出す</button><button type="button" id="restore">読み込む</button></div><input hidden type="file" accept=".json"><hr><h2>アプリについて</h2><p><a href="privacy.html" style="color:#10675d">プライバシーポリシー</a></p>`)
 const readTotals=()=>{
  if(!f.reportValidity())return null
  const totals=[...db.totals]
  for(const i of activeSubjectIds(db))totals[i]=+f.elements['total'+i].value||null
  return totals
 }
 function changeCatalog(change,message){
  const totals=readTotals()
  if(!totals)return
  try{if(save(change({...db,totals}),message))settings()}catch(e){alert(e.message)}
 }
 $('#addSubject').onclick=()=>changeCatalog(data=>createSubject(data,$('#newSubjectName').value),'科目を追加しました')
 $('#newSubjectName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#addSubject').click()}}
 for(const b of f.querySelectorAll('[data-archive]'))b.onclick=()=>{
  const i=+b.dataset.archive
  if(confirm(db.catalog[i].name+'を科目一覧から削除しますか？ 記録は保持され、復元できます。'))
   changeCatalog(data=>setSubjectArchived(data,i,true),'科目を削除しました')
 }
 for(const b of f.querySelectorAll('[data-restore]'))b.onclick=()=>changeCatalog(data=>setSubjectArchived(data,+b.dataset.restore,false),'科目を復元しました')
 f.onsubmit=e=>{e.preventDefault();const totals=readTotals();if(totals)save({...db,totals},'設定を保存しました')}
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
 validateBackup(data)
 if(confirm('現在の記録をファイルの内容で置き換えますか？'))save(prepare(data),'読み込みました')
 }catch{alert('ファイルを確認してください')}
 }
}
render()
setInterval(()=>{if(!modal.open&&page<2)render()},30000)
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
 if(!isActiveSubject(db,initial))initial=activeSubjectIds(db)[0]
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
   const prev=db.items[k],n=questionNumber(k)
   return `<div class="answer"><div class="choices">
    <div><b>第${n}問</b>${prev?`<small>前回 ${resultLabel(prev)}・${answerCount(k)}回</small>`:''}</div>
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
  save({...db,items},chosen.length+'問を記録しました',chosen,'answer',Object.fromEntries(chosen.map(k=>[k,selected.get(k)])))
 }
 defaults()
}

function symbolOf(v){
 return !v?null:v.grade===0?0:v.grade===1?1:-1
}
const signs=[-1,1,0]
const names={'-1':'正解',1:'不安',0:'誤答',null:'未記録'}
function breakdown(values){
 return signs.map(g=>`<span aria-label="${names[g]}${values.filter(v=>v===g).length}問">${mark(g,values.filter(v=>v===g).length+'')}</span>`).join('')
}
let courseId=0,showGrade='all',details=false,chunk=0,selectedDay=reviewDay(Date.now())
function board(i,g='all'){
 if(!isActiveSubject(db,i))return go(0)
 courseId=i
 showGrade=g
 details=g!=='all'
 chunk=0
 go(4)
}
function boardView(){
 const i=courseId,prefix=i+'-',total=db.totals[i]
 const nums=Object.keys(db.items).filter(k=>k.startsWith(prefix)).map(k=>questionNumber(k)).sort((a,b)=>a-b)
 const last=nums.at(-1)||0
 const historicalLast=Object.keys(db.attempts).filter(k=>k.startsWith(prefix)).reduce((max,k)=>Math.max(max,questionNumber(k)),0)
 const grade=n=>symbolOf(db.items[prefix+n])
 const percent=total?(nums.length*100/total).toFixed(1):0
 const max=total||Math.max(50,last,historicalLast)
 const visible=showGrade==='all'||showGrade===null?Array.from({length:max},(_,j)=>j+1).filter(n=>showGrade==='all'||grade(n)===null):nums.filter(n=>grade(n)===showGrade)
 chunk=Math.min(chunk,Math.max(0,Math.ceil(visible.length/500)-1))
 const segment=visible.slice(chunk*500,chunk*500+500)
 main.innerHTML=`<div class="row"><button class="link" onclick="go(0)">‹ ホーム</button><button onclick="record(${i})">まとめて記録</button></div>
 <section class="panel board">
 <div class="boardHead"><h1>${escapeText(db.catalog[i].name)}</h1><span>${nums.length} / ${total||'未設定'}問 ${total?'・'+percent+'%':''}</span><div class="stats">${breakdown(nums.map(grade))}</div></div>
 <div class="track"><div style="background:#16796b;width:${percent}%"></div></div>
 <form id="setTotal"><label for="bookTotal">総問題数</label><input type="number" inputmode="numeric" min="${last||1}" max="99999" required id="bookTotal" value="${total||''}"><button>保存</button></form>
 ${total?'':'<small>総問題数を設定すると全問を表示できます。</small>'}
 <div class="switches"><button aria-pressed="${!details}" onclick="details=false;boardView()">○△×をつける</button><button aria-pressed="${details}" onclick="details=true;boardView()">詳細を見る</button></div>
 <div class="pills">${['all',...signs,null].map((g,j)=>`<button aria-pressed="${showGrade===g}" aria-label="${names[g]||'すべて'}" data-filter="${j}">${g==='all'?'すべて':g===null?'未記録':mark(g)}</button>`).join('')}</div>
 ${signs.includes(showGrade)&&visible.length?`<div class="numbers"><button id="copyNums">番号をコピー</button><b>${names[showGrade]} ${visible.length}問</b><p>${visible.join('、')}</p></div>`:''}
 <p class="helper">${!visible.length?'該当する問題はありません。':details?'番号を押すとメモと復習日を確認できます。':'タップで ○ → △ → × → 未記録 に切り替えます。同じ日の一覧編集は回答回数を増やしません。'}</p>
 ${visible.length>500?`<div class="row"><button onclick="chunk--;boardView()" ${!chunk?'disabled':''}>前へ</button>${chunk+1} / ${Math.ceil(visible.length/500)}<button onclick="chunk++;boardView()" ${(chunk+1)*500>=visible.length?'disabled':''}>次へ</button></div>`:''}
 <div class="matrix">${segment.map(n=>`<button data-num="${n}" aria-label="第${n}問 ${names[grade(n)]}"><span>${n}</span>${grade(n)===null?'':mark(grade(n))}</button>`).join('')}</div></section>`
 $('#setTotal').onsubmit=e=>{
  e.preventDefault()
  const totals=[...db.totals]
  totals[i]=+$('#bookTotal').value
  save({...db,totals},'総問題数を保存しました')
 }
 for(const b of main.querySelectorAll('[data-filter]'))b.onclick=()=>{
  showGrade=['all',...signs,null][+b.dataset.filter]
  chunk=0
  boardView()
 }
 if($('#copyNums'))$('#copyNums').onclick=async()=>{
  try{await navigator.clipboard.writeText(visible.join(', '));toast('番号をコピーしました')}
  catch{prompt('番号を選択してコピーしてください',visible.join(', '))}
 }
 $('.matrix').onclick=e=>{
  const b=e.target.closest('[data-num]')
  if(!b)return
  const n=+b.dataset.num,id=prefix+n,prev=db.items[id]
  if(details){
   if(!prev)return answerCount(id)?showAnswerHistory(id):toast('第'+n+'問は未記録です')
   return record(i,id)
  }
  const next=[-1,1,0,null][[null,-1,1,0].indexOf(grade(n))]
  const items={...db.items}
  if(next===null){
   if(prev.note&&!confirm('未記録に戻すと現在のメモも削除されます。過去の回答履歴は残ります。続けますか？'))return
   delete items[id]
   const history=structuredClone(db.history)
   const now=Date.now(),attempts=clearBoardAttempt(db.attempts,id,now),day=reviewDay(now)
   const remaining=(attempts[id]||[]).filter(a=>reviewDay(a.at)===day).at(-1)
   if(remaining){history[day]??={};history[day][id]=attemptSymbol(remaining.grade)}
   else delete history[day]?.[id]
   save({...db,items,history,attempts},'')
  }else{
   items[id]={...assess(prev,next),note:prev?.note||''}
   save({...db,items},'',[id],'board',{[id]:next})
  }
  main.querySelector('[data-num="'+n+'"]')?.focus({preventScroll:true})
 }
}

let calendarCourse=''
function calendarView(){
 const d=new Date(selectedDay),y=d.getFullYear(),m=d.getMonth(),today=reviewDay(Date.now())
 const start=new Date(y,m,1),end=new Date(y,m+1,0).getDate()
 const daily=t=>Object.entries(db.history[t]||{}).filter(([k])=>isActiveSubject(db,subjectId(k))&&(calendarCourse===''||subjectId(k)===+calendarCourse))
 const entries=daily(selectedDay)
 let monthCount=0,activeDays=0
 const cells=[]
 for(let n=1;n<=end;n++){
  const day=+new Date(y,m,n),answers=daily(day).map(([,v])=>v)
  monthCount+=answers.length
  if(answers.length)activeDays++
  const counts=signs.map(g=>answers.filter(a=>a===g).length)
  cells.push(`<button data-day="${day}" class="${answers.length?'studied':''}" aria-label="${m+1}月${n}日 ${answers.length}問 正解${counts[0]} 不安${counts[1]} 誤答${counts[2]}" aria-pressed="${day===selectedDay}" ${day===today?'aria-current="date"':''} ${n===1?'style="grid-column-start:'+(start.getDay()+1)+'"':''}><span>${n}</span>${answers.length?`<b>${answers.length}<em>問</em></b><div>${counts.map(count=>`<i style="flex:${count}"></i>`).join('')}</div>`:''}</button>`)
 }
 main.innerHTML=`<div class="row"><h1>学習カレンダー</h1><button onclick="go(3)">${icon('calendar')}今日</button></div>
 <div class="calLayout"><section class="panel calendar">
 <div class="calTools"><button id="before" aria-label="前月">‹</button><h2>${y}年${m+1}月</h2><button id="after" aria-label="翌月">›</button>
 <select aria-label="科目" id="calendarCourse"><option value="">全科目</option>${bySubject((s,i)=>`<option value="${i}" ${calendarCourse===String(i)?'selected':''}>${s}</option>`).join('')}</select></div>
 <div class="monthSummary">学習日数 <b>${activeDays}日</b><span></span>解いた問題 <b>${monthCount.toLocaleString()}問</b></div>
 <div class="month">${[...'日月火水木金土'].map(w=>`<small>${w}</small>`).join('')}${cells.join('')}</div>
 <div class="calKey">${signs.map(g=>mark(g,names[g])).join('')}</div></section>
 <section class="panel dayDetail"><div class="boardHead" aria-live="polite"><h2>${m+1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）</h2><b>${entries.length}問</b><div class="stats">${breakdown(entries.map(([,g])=>g))}</div></div>
 ${bySubject((s,i)=>{
  const subset=entries.filter(([id])=>subjectId(id)===i)
  if(!subset.length)return ''
  return `<section class="daily"><h2>${s} <small>${subset.length}問</small></h2>${signs.map(g=>{
   const numbers=subset.filter(([,v])=>v===g).map(([id])=>questionNumber(id)).sort((a,b)=>a-b)
   return numbers.length?`<div>${mark(g,names[g]+' '+numbers.length+'問')}<span>${numbers.join('、')}</span></div>`:''
  }).join('')}</section>`
 }).join('')||`<div class="empty">${icon('book')}この日の記録はありません。</div>`}
 <p class="helper">同じ問題は1日1問として、その日の最後の評価で集計します。</p></section></div>`
 $('#calendarCourse').onchange=e=>{calendarCourse=e.target.value;calendarView()}
 $('#before').onclick=()=>{selectedDay=+new Date(y,m-1,1);calendarView()}
 $('#after').onclick=()=>{selectedDay=+new Date(y,m+1,1);calendarView()}
 $('.month').onclick=e=>{
  const b=e.target.closest('[data-day]')
  if(b){selectedDay=+b.dataset.day;calendarView()}
 }
}
