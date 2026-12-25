// Stable subject IDs are catalog array indices. An archived subject keeps its ID,
// total, records and historical answers; IDs are never reassigned.
const DEFAULT_SUBJECTS = ['憲法','民法Ⅰ','刑法','民法Ⅱ','行政法','商法','民事訴訟法','刑事訴訟法'];
const DEFAULT_ORDER = [0,4,1,3,5,6,2,7];
const MAX_SUBJECTS = 100;
const subjectId = key => Number(key.slice(0,key.indexOf('-')));
const questionNumber = key => Number(key.slice(key.indexOf('-')+1));
const subjectNameKey = name => name.trim().normalize('NFKC').toLocaleLowerCase('ja-JP');
const cleanSubjectName = name => {
  if(typeof name!=='string') throw Error('科目名を入力してください');
  const value=name.trim();
  if(!value || value.length>40 || /[\u0000-\u001f\u007f]/.test(value)) throw Error('科目名は1〜40文字で入力してください');
  return value;
};
const activeSubjectIds = data => [...DEFAULT_ORDER, ...data.catalog.slice(DEFAULT_SUBJECTS.length).map((_,i)=>i+DEFAULT_SUBJECTS.length)]
  .filter(id=>data.catalog[id] && !data.catalog[id].archived);
const isActiveSubject = (data,id) => Number.isInteger(id) && !!data.catalog[id] && !data.catalog[id].archived;
function migrateSubjects(data) {
  if(!Array.isArray(data.totals)) throw Error('総問題数が不正です');
  if(data.catalog===undefined){
    if(![3,8].includes(data.totals.length)) throw Error('旧版の科目数が不正です');
    data.catalog=DEFAULT_SUBJECTS.map(name=>({name,archived:false}));
    while(data.totals.length<data.catalog.length)data.totals.push(null);
  }
  if(!Array.isArray(data.catalog) || data.catalog.length<8 || data.catalog.length>MAX_SUBJECTS ||
      data.catalog.length!==data.totals.length || !data.totals.every(n=>n===null||Number.isInteger(n)&&n>0&&n<=99999)) throw Error('科目データが不正です');
  const names=new Set();
  data.catalog=data.catalog.map(c=>{
    if(!c || typeof c.archived!=='boolean') throw Error('科目データが不正です');
    const name=cleanSubjectName(c.name), key=subjectNameKey(name);
    if(names.has(key)) throw Error('重複した科目名があります');
    names.add(key);
    return {name,archived:c.archived};
  });
  if(!activeSubjectIds(data).length) throw Error('1科目以上が必要です');
  return data;
}
function createSubject(data, name) {
  const clean=cleanSubjectName(name);
  if(data.catalog.length>=MAX_SUBJECTS) throw Error('追加できる科目の上限は100科目です');
  if(data.catalog.some(c=>subjectNameKey(c.name)===subjectNameKey(clean))) throw Error('同じ名前の科目があります。削除済みの場合は復元してください');
  return {...data,catalog:[...data.catalog,{name:clean,archived:false}],totals:[...data.totals,null]};
}
function setSubjectArchived(data,id,archived) {
  if(!Number.isInteger(id)||!data.catalog[id]) throw Error('科目が見つかりません');
  if(archived && !data.catalog[id].archived && activeSubjectIds(data).length<=1) throw Error('最低1科目を残してください');
  const catalog=data.catalog.map((c,i)=>i===id?{...c,archived}:c);
  return {...data,catalog};
}
const validQuestionKey=(data,k)=>/^(0|[1-9]\d?)-[1-9]\d{0,4}$/.test(k)&&subjectId(k)<data.catalog.length;
function validateBackup(data) {
  const plain=o=>o!==null && typeof o==='object' && Object.getPrototypeOf(o)===Object.prototype;
  if(!plain(data)||!plain(data.items))throw Error('バックアップが不正です');
  migrateSubjects(data);
  for(const [k,v] of Object.entries(data.items)){
    if(!validQuestionKey(data,k)||questionNumber(k)>(data.totals[subjectId(k)]||99999)||
      !plain(v)||typeof v.note!=='string'||![-1,0,1,2,3].includes(v.grade)||!Number.isInteger(v.days)||v.days<0||
      !Number.isFinite(v.at)||!(v.due===null||Number.isFinite(v.due)))throw Error('学習記録が不正です');
  }
  if(data.history!==undefined){
    if(!plain(data.history))throw Error('学習履歴が不正です');
    for(const [day,answers] of Object.entries(data.history)){
      if(String(+day)!==day||!Number.isFinite(+new Date(+day))||!plain(answers))throw Error('日付が不正です');
      for(const [id,g] of Object.entries(answers)){
        if(!validQuestionKey(data,id)||![-1,1,0].includes(g))throw Error('学習履歴が不正です');
      }
    }
  }
  return data;
}
if(typeof module!=='undefined')module.exports={migrateSubjects,createSubject,setSubjectArchived,activeSubjectIds,isActiveSubject,subjectId,questionNumber,validateBackup,cleanSubjectName};
