/* 取り込み: 追加リンク（#add=…）と貼り付けたテキストから、確認してメモを1件追加する */
// 書き方:
//   # タイトル
//   タグ: ゲーム、SF6
//   ## 項目名
//   項目の中身
const IMPORT_MAX=50000; // 取り込める文字数の上限

// テキスト → { title, tags:[名前], blocks:[{type,title?,body}] }
function parseNoteText(text){
  const lines=text.replace(/\r\n?/g,'\n').trim().split('\n');
  const out={title:'',tags:[],blocks:[]};
  if(lines[0]&&!/^##\s/.test(lines[0]))out.title=lines.shift().replace(/^#\s+/,'').trim();
  while(lines.length&&!lines[0].trim())lines.shift();
  const m=lines[0]&&lines[0].match(/^タグ\s*[:：](.*)$/);
  if(m){lines.shift();out.tags=[...new Set(m[1].split(/[、,，]/).map(x=>x.trim()).filter(Boolean))]}
  let cur={type:'text',body:[]};
  const push=()=>{const body=cur.body.join('\n').trim();if(cur.type==='toggle')out.blocks.push({type:'toggle',title:cur.title,body});else if(body)out.blocks.push({type:'text',body})};
  for(const l of lines){
    const t=l.match(/^##\s+(.*)$/);
    if(t){push();cur={type:'toggle',title:t[1].trim(),body:[]}}
    else cur.body.push(l);
  }
  push();
  return out;
}

// 追加リンクの中身は、UTF-8 のテキストを base64url にしたもの
function decodeAddHash(hash){
  const m=hash.match(/^#add=([\w-]+)=*$/);if(!m)return null;
  const bin=atob(m[1].replace(/-/g,'+').replace(/_/g,'/'));
  return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bin,c=>c.charCodeAt(0)));
}
const clearAddHash=()=>{if(location.hash.startsWith('#add='))history.replaceState(null,'',location.pathname+location.search)};

const sameContent=(n,p)=>n.title===p.title&&!n.tabs?.length&&JSON.stringify(n.blocks.map(b=>[b.type,b.title||'',b.body]))===JSON.stringify(p.blocks.map(b=>[b.type,b.title||'',b.body]));

function addParsedNote(p){
  // サンプルのままなら、サンプルは残さず取り込んだメモから始める
  if(isPristineSample()){state.notes=[];state.tags=[];ui.tag=null;sync.pristine=false}
  delete state.sampleSig;
  const now=Date.now();
  const n={id:uid(),title:p.title,tags:p.tags.map(t=>newTag(t).id),pinned:false,createdAt:now,updatedAt:now,
    blocks:p.blocks.map(b=>b.type==='toggle'?{id:uid(),type:'toggle',title:b.title,open:true,body:b.body}:{id:uid(),type:'text',body:b.body})};
  state.notes.push(n);save();
  ui.q='';$('q').value='';openNote(n.id);renderSide();
}

function importModal(text=''){
  const ta=h('textarea',{class:'import-text',value:text,maxlength:IMPORT_MAX,'aria-label':'追加するメモ',placeholder:'# タイトル\nタグ: ゲーム、SF6\n## 項目名\n項目の中身'});
  const info=h('p',{class:'import-info'});
  const warn=h('div',{class:'import-warn',hidden:true},'ログインしていないため、このブラウザだけに保存されます。',h('button',{type:'button',class:'ghost',onclick:()=>login()},'Googleでログイン'));
  let dupOk=false;
  const addBtn=h('button',{class:'primary',onclick:()=>{
    const p=parseNoteText(ta.value);
    if(!dupOk&&state.notes.some(n=>sameContent(n,p))){dupOk=true;info.textContent='同じ内容のメモがすでにあります。';addBtn.textContent='それでも追加';return}
    clearAddHash();closeModal();addParsedNote(p);toast('メモを追加しました');
  }},'追加する');
  const draw=()=>{
    dupOk=false;addBtn.textContent='追加する';
    const empty=!ta.value.trim();addBtn.disabled=empty;
    if(empty){info.textContent='1行目がタイトル、「## 」で始まる行が項目になります。';return}
    const p=parseNoteText(ta.value);
    info.textContent=`タイトル：${p.title||'無題のメモ'}／タグ：${p.tags.join('、')||'なし'}／項目：${p.blocks.filter(b=>b.type==='toggle').length}件`;
  };
  ta.addEventListener('input',draw);draw();
  const v=modal(h('h2',{},text?'このメモを追加しますか？':'貼り付けて追加'),ta,info,warn,
    h('div',{class:'acts'},h('button',{class:'ghost',onclick:()=>{clearAddHash();closeModal()}},'キャンセル'),addBtn));
  // ログイン状態は少し遅れて分かるので、分かった時点で注意書きを切り替える
  if(sync.on){const off=firebase.auth().onAuthStateChanged(u=>{if(!v.isConnected){off();return}warn.hidden=!!u})}
  if(!text)ta.focus();
}

// リンクから開かれたときに確認画面を出す（起動時と、開いたままリンクを押したとき）
function openAddLink(){
  if(!location.hash.startsWith('#add='))return;
  let text=null;
  try{text=decodeAddHash(location.hash)}catch(e){}
  if(!text||!text.trim()||text.length>IMPORT_MAX){clearAddHash();toast('追加リンクを読み込めませんでした');return}
  importModal(text);
}
