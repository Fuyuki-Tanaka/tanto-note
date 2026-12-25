// Native settings keeps the original form controls and save/restore handlers.
// Its two screens are in the same form, preserving unsaved inputs on Back.
function enhanceNativeSettings(form, showSubjects=false) {
  modal.classList.remove('native-paywall','native-guide');
  modal.classList.add('native-settings');
  const header=form.firstElementChild;
  header.classList.add('settings-header');
  const title=header.querySelector('h2');
  const back=document.createElement('button');
  back.type='button';back.className='settings-back';back.textContent='‹ 設定';back.hidden=true;
  header.prepend(back);
  const premium=form.querySelector('#tanto-open-paywall');
  const add=form.querySelector('.subject-add');
  const list=form.querySelector('.subject-list');
  const archived=form.querySelector('.archived-subjects');
  const save=form.querySelector('button.primary');
  const out=form.querySelector('#out');
  const restore=form.querySelector('#restore');
  const file=form.querySelector('[type=file]');
  const privacy=form.querySelector('a[href="privacy.html"]');
  if(!premium||!add||!list||!save||!out||!restore||!file||!privacy)throw Error('Settings controls missing');
  const dashboard=document.createElement('section');
  dashboard.className='settings-dashboard';
  dashboard.innerHTML=`
    <p class="settings-caption">学習環境を自分に合わせる</p>
    <div class="settings-premium"></div>
    <section class="settings-section"><h3>学習</h3><div class="settings-card">
      <button type="button" class="settings-row" id="settings-subjects">
        <span class="settings-icon mint" aria-hidden="true">▤</span><span class="settings-copy"><b>科目・問題数</b><small>${activeSubjectIds(db).length}科目を管理</small></span><span class="settings-chevron" aria-hidden="true">›</span>
      </button>
    </div></section>
    <section class="settings-section"><h3>データ</h3><div class="settings-card settings-data"></div>
      <p class="settings-help">記録は端末内に保存されます。機種変更前にバックアップを書き出してください。</p>
    </section>
    <section class="settings-section"><h3>アプリ情報</h3><div class="settings-card settings-info"></div>
      <p class="settings-help">司法試験・予備試験の学習を支援する非公式アプリです。</p>
    </section>`;
  dashboard.querySelector('.settings-premium').append(premium);
  function decorate(control,icon,title,subtitle){
    control.classList.add('settings-row');
    control.innerHTML=`<span class="settings-icon" aria-hidden="true">${icon}</span><span class="settings-copy"><b>${title}</b><small>${subtitle}</small></span><span class="settings-chevron" aria-hidden="true">›</span>`;
  }
  decorate(out,'↑','バックアップを書き出す','記録をファイルで保存');
  decorate(restore,'↓','バックアップを読み込む','保存した記録を復元');
  dashboard.querySelector('.settings-data').append(out,restore,file);
  decorate(privacy,'◈','プライバシーポリシー','データ・広告について');
  const terms=document.createElement('a');terms.href='https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
  decorate(terms,'≡','利用規約','Apple標準利用規約');
  dashboard.querySelector('.settings-info').append(privacy,terms);
  const subjectPage=document.createElement('section');
  subjectPage.className='settings-subject-page';
  subjectPage.innerHTML='<p class="settings-help">教材に合わせて科目名を追加し、総問題数を設定できます。削除した科目の学習記録は保持されます。</p><div class="settings-subject-add"><h3>科目を追加</h3></div><h3>登録済みの科目</h3><p class="settings-help">総問題数を変更したら、下の保存ボタンを押してください。</p>';
  subjectPage.querySelector('.settings-subject-add').append(add);
  subjectPage.append(list);
  if(archived)subjectPage.append(archived);
  const saveArea=document.createElement('div');saveArea.className='settings-save';
  save.textContent='問題数を保存';saveArea.append(save);subjectPage.append(saveArea);
  form.replaceChildren(header,dashboard,subjectPage);
  function show(subjects) {
    dashboard.hidden=subjects;
    subjectPage.hidden=!subjects;
    back.hidden=!subjects;
    title.textContent=subjects?'科目管理':'設定';
    modal.scrollTop=0;
  }
  dashboard.querySelector('#settings-subjects').onclick=()=>show(true);
  back.onclick=()=>show(false);
  show(showSubjects===true);
}
