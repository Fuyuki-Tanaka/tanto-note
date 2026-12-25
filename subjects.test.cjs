const {test}=require('node:test');
const assert=require('node:assert/strict');
const {migrateSubjects,createSubject,setSubjectArchived,activeSubjectIds,isActiveSubject,subjectId,questionNumber,validateBackup}=require('./subjects.js');
const date=Date.now(), item={grade:1,days:1,at:date,due:date+86400000,note:'記録を保持'};
const old=()=>({totals:[100,200,300],items:{'0-1':item,'1-2':item},history:{'123':{'1-2':1}}});
test('旧版の3科目バックアップを8冊へ移行し既存IDを維持',()=>{
 const d=validateBackup(old());
 assert.equal(d.catalog.length,8);assert.deepEqual(d.totals,[100,200,300,null,null,null,null,null]);
 assert.deepEqual(activeSubjectIds(d),[0,4,1,3,5,6,2,7]);assert.equal(d.catalog[1].name,'民法Ⅰ');
 assert.equal(d.items['1-2'].note,'記録を保持');assert.equal(d.history[123]['1-2'],1);
});
test('追加した科目IDが10以上でも正しく分離しバックアップを往復',()=>{
 let d=migrateSubjects(old());
 for(const name of ['一般教養','国際私法','知財'])d=createSubject(d,name);
 d={...d,items:{...d.items,'10-42':item},history:{...d.history,'123':{'10-42':1,'1-2':1}}};
 assert.equal(subjectId('10-42'),10);assert.equal(questionNumber('10-42'),42);
 assert.equal(d.catalog[10].name,'知財');
 assert.equal(validateBackup(JSON.parse(JSON.stringify(d))).items['10-42'].note,'記録を保持');
});
test('削除と復元は総問題数・記録・履歴を消さずIDを再利用しない',()=>{
 let d=migrateSubjects(old());d=setSubjectArchived(d,1,true);
 assert.equal(isActiveSubject(d,1),false);assert.equal(d.totals[1],200);
 assert.equal(d.items['1-2'].note,'記録を保持');assert.equal(d.history[123]['1-2'],1);
 assert.throws(()=>createSubject(d,'民法I'),/同じ名前/);
 d=createSubject(d,'行政法判例');assert.equal(d.catalog[8].name,'行政法判例');
 d=setSubjectArchived(d,1,false);assert.equal(isActiveSubject(d,1),true);
 assert.equal(d.catalog[1].name,'民法Ⅰ');assert.equal(d.items['1-2'].note,'記録を保持');
});
test('最後の有効科目は削除できない',()=>{
 let d=migrateSubjects(old());
 for(const i of activeSubjectIds(d).slice(1))d=setSubjectArchived(d,i,true);
 assert.throws(()=>setSubjectArchived(d,0,true),/最低1科目/);
});
test('空名・重複・長すぎる名称・不正バックアップを拒否',()=>{
 const d=migrateSubjects(old());
 for(const name of ['', '  ','行政法','a'.repeat(41)])assert.throws(()=>createSubject(d,name));
 assert.throws(()=>validateBackup({...d,items:{'90-1':item}}));
 assert.throws(()=>validateBackup({...d,items:{'1-201':item}}));
 assert.throws(()=>validateBackup({...d,history:{'123':{'8-1':0}}}));
});
