'use strict';
const $=id=>document.getElementById(id),room=$('room'),url=$('url'),action=$('action');
const passes=new Map();
let unity,peer,conn=[],host=false,up=false,stamp=0,timeout,playing=false;
if(location.hash)history.replaceState(null,'',location.pathname);
function notify(s){if(unity)unity.SendMessage('Floor Panic','ReceiveWeb',s)}
function hide(){room.close();$('app').focus()}
function panel(title,info,val,button,fn){
 $('friends').replaceChildren();$('close').textContent='閉じる';url.maxLength=300;url.placeholder='';url.setAttribute('aria-label','ニックネーム');
 $('heading').textContent=title;$('info').textContent=info;url.hidden=val===null;url.value=val||'';url.readOnly=false;action.hidden=!button;action.textContent=button;action.onclick=fn;if(!room.open)room.showModal()
}
function stop(){
 passes.clear();clearTimeout(timeout);let old=peer;peer=null;up=host=playing=false;conn=[];if(old)old.destroy();hide()
}
function fail(p,message='通信が切れました。もう一度招待してください。'){
 if(p!==peer)return;let active=up;stop();notify(active?'9':'8');panel('接続のお知らせ',message,null)
}
function connect(code,after,ticket){
 stop();panel('接続中…','フレンドとの接続を準備しています。',null);
 if(!window.Peer){panel('接続できません','再読み込みしてください。',null);return}
 let p=peer=new Peer(undefined,{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
 host=!code;
 let failed=()=>fail(p,'招待が終了したか、直接通信できませんでした。');
 timeout=setTimeout(failed,24000);
 p.on('error',e=>{if(p===peer&&!(host&&up&&e.type==='peer-unavailable'))failed()});
 p.on('open',()=>{
 if(peer!==p)return;
 if(host){clearTimeout(timeout);up=true;notify('0');hide();if(after)after();return}
 let a=conn[0]=p.connect(code,{reliable:true,metadata:{ticket}});
 a.on('open',()=>a.send('hello'));
 a.on('error',failed);a.on('close',()=>fail(p));
 a.on('data',s=>{
 if(p!==peer||typeof s!=='string'||s.length>42000)return;
 if(s==='full'){fail(p,'満員または対戦中です。');return}
 if(!s.startsWith('{'))return;
 try{
 const f=JSON.parse(s);
 if(![1,2].includes(f.seat)||!Array.isArray(f.names)||f.names.length!==3||f.names.some(n=>typeof n!=='string'||n.length>32))return;
 if(f.playing&&(!f.game||f.game.p?.length!==3||f.game.end?.length!==432||![-1,0,1,2].includes(f.game.winner)))return;
 if(f.playing&&!inGame)pauseNames();
 if(!f.playing&&inGame)resumeNames();
 if(!up){clearTimeout(timeout);up=true;hide()}stamp=Date.now();notify('3'+s)
 }catch{}
 })
 });
 p.on('connection',a=>{
 if(p!==peer||!host)return a.close();
 a.on('open',()=>{
 if(p!==peer)return a.close();
 const key=a.metadata?.ticket, pass=passes.get(key);
 if(inGame||!pass||pass.until<Date.now()||!book[pass.id])return a.close();
 passes.delete(key);
 let i=!conn[1]?1:!conn[2]?2:0;
 if(!i||playing){a.send('full');setTimeout(()=>a.close(),600);return}
 conn[i]=a;a.last=Date.now();
 function drop(){if(peer===p&&conn[i]===a){conn[i]=null;notify(String(i))}}
 a.on('close',drop);a.on('error',drop);
 a.on('data',s=>{
 if(peer!==p||conn[i]!==a||typeof s!=='string'||s.length>700)return;
 a.last=Date.now();if(s==='hello')return;
 try{let d=JSON.parse(s);if(typeof d.nick==='string'&&d.nick.length<=32&&d.move&&[d.move.x,d.move.z,d.move.yaw].every(Number.isFinite))notify(i+s)}catch{}
 })
 })
 })
}
window.floorCall=(op,value)=>{
 switch(op){
 case 6:editName(value);break;
 case 7:if(myName!==value)stopNames();myName=value;break;
 case 8:passes.clear();pauseNames();hide();break;
 case 9:resumeNames();break;
 case 10:found=null;searchText='';searchSeq++;friendsPanel();break;
 case 0:stop();resumeNames();break;
 case 4:if(up&&host){const f=JSON.parse(value);playing=f.playing;conn.forEach((a,i)=>{if(playing&&a&&f.present&&!f.present[i]){a.close();return}if(a?.open&&(a.bufferSize||0)<3){f.seat=i;a.send(JSON.stringify(f))}})}break;
 case 5:if(up&&!host&&conn[0]?.open)conn[0].send(value);break;
 }
};
$('close').onclick=()=>up?hide():stop();room.oncancel=e=>{e.preventDefault();$('close').click()};
setInterval(()=>{if(!up)return;if(!host&&Date.now()-stamp>20000)fail(peer);else if(host)conn.forEach(a=>{if(a&&Date.now()-a.last>20000)a.close()})},3000);

let myName='プレイヤー',inGame=false,book={},mail=null,uid='',enabled=false,connected=false,answer=null,composing=false;
const validID=v=>typeof v==='string'&&/^[0-9a-f]{24}$/.test(v);
const cleanName=v=>typeof v==='string'?v.normalize('NFC').replace(/[^\p{L}\p{N}ー々 　・_-]/gu,'').trim().slice(0,15):'';
const put=(key,value)=>{try{localStorage.setItem('fp.friends.'+key,JSON.stringify(value));return true}catch{return false}};
function read(key,fallback){try{return JSON.parse(localStorage.getItem('fp.friends.'+key))??fallback}catch{return fallback}}
function startup(){
 uid=read('id','');if(!validID(uid)){uid=crypto.randomUUID().replaceAll('-','').slice(0,24);put('id',uid)}
 book=read('contacts',{});enabled=read('enabled',false);
 if(enabled&&window.Peer)listen()
}
function el(parent,tag,text='',style=''){let e=document.createElement(tag);e.className=style;e.textContent=text;parent.append(e);return e}
function addButton(parent,label,fn,style=''){let b=el(parent,'button',label,style);b.onclick=fn;return b}
function line(style=''){return el($('friends'),'div','','line '+style)}
function editName(name){
 if(up||inGame)return;
 composing=false;
 panel('プレイヤー名','ひらがな・カタカナ・漢字・英数字などで15文字まで。本名は使わないでね。',name,'保存',()=>{
 if(composing)return;
 let n=cleanName(url.value);
 if(!n||n!==url.value.normalize('NFC').trim()){$('info').textContent='名前を1〜15文字で入力してください。絵文字や特殊記号は使えません。';return}
 notify('N'+n);hide()
 });
 url.setAttribute('aria-label','プレイヤー名');url.placeholder='例　ふわまる';url.maxLength=15;url.focus();url.select();
 let choices=$('friends'),keys=el(choices,'div','','kana');keys.hidden=true;
 function typeKana(ch){
 const end=url.selectionEnd,start=url.selectionStart;
 if(!ch&&start===end&&start>0)url.setSelectionRange(start-1,start);
 if(url.value.length-(url.selectionEnd-url.selectionStart)+ch.length<=15)url.setRangeText(ch,url.selectionStart,url.selectionEnd,'end');
 url.focus()
 }
 for(let ch of 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよわんらりるれろがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゃゅょっーぁぃぅぇぉをゔ')
 addButton(keys,ch,()=>typeKana(ch),'alt');
 let row=line(),toggle=addButton(row,'ひらがな表',()=>{keys.hidden=!keys.hidden;toggle.textContent=keys.hidden?'ひらがな表':'表を閉じる'},'alt');
 addButton(row,'１字消す',()=>typeKana(''),'alt');addButton(row,'全部消す',()=>{url.value='';url.focus()},'alt')
}
url.addEventListener('compositionstart',()=>composing=true);
url.addEventListener('compositionend',()=>composing=false);
room.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')e.stopPropagation()});
const baseClose=$('close').onclick;
function status(s){
 if(!room.open||$('heading').textContent!=='フレンド一覧')return;
 let out=$('friends').querySelector('output');
 if(out){out.textContent=s;out.scrollIntoView?.({block:'nearest'})}
}
function availability(){
 let e=$('friends').querySelector('b');
 if(e)e.textContent=!enabled?'招待の受信はオフです':connected?'招待を受け取れます　｜　'+myName+' #'+uid.slice(-6):'接続中です…'
}
let requestNames=false,searchText='',searchSeq=0,found=null;
function nameButton(){
 if(!enabled){
    enabled=true;put('enabled',true);friendsPanel()
 }
 if(!connected){requestNames=true;listen();status('接続したら名前の受付を開始します。');return}
 enableNames()
}
let resumeSearch=false,aliasPeer=null,aliasVersion=0,aliasState='',waitingName=false;
function nameKey(s){return s.trim().normalize('NFKC').toLowerCase()}
async function aliasId(s){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('floorpanic:name:v1:'+nameKey(s)));
 return 'fp-name-'+Array.from(new Uint8Array(hash).slice(0,16),x=>x.toString(16).padStart(2,'0')).join('')
}
function stopNames(){
 resumeSearch=false;requestNames=false;aliasVersion++;let old=aliasPeer;aliasPeer=null;aliasState='';waitingName=false;old?.destroy()
}
function pauseNames(){
 if(inGame)return;
 inGame=true;
 const wasOn=waitingName||requestNames;
 stopNames();resumeSearch=wasOn
}
function resumeNames(){
 inGame=false;
 if(!resumeSearch||!enabled)return;
 resumeSearch=false;
 if(connected)enableNames();else requestNames=true
}
function refreshNames(){
 if(room.open&&$('heading').textContent==='フレンド一覧')friendsPanel()
}
async function enableNames(){
 if(waitingName){stopNames();refreshNames();return}
 if(!connected)return status('フレンド通信の接続を待ってください。');
 if(!cleanName(myName)||myName==='プレイヤー')return status('先に設定で自分のニックネームを決めてください。');
 const version=++aliasVersion;
 waitingName=true;aliasState='受付を準備中…';refreshNames();
 function failed(text){if(version!==aliasVersion)return;stopNames();refreshNames();status(text)}
 try{
  let id=await aliasId(myName);
  if(version!==aliasVersion||!enabled)return;
  let p=aliasPeer=new Peer(id,{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
  p.on('error',e=>failed(e.type==='unavailable-id'?'同じ名前で受付中の人がいます。名前を変えるかコードを使ってください。':'名前の受付を開始できませんでした。'));
  p.on('disconnected',()=>failed('名前での受付が終了しました。'));
  p.on('open',()=>{
   if(p!==aliasPeer)return;
   aliasState='「'+myName+'」で受付中';refreshNames();
  });
  wireInbox(p,true)
 }catch{failed('名前での受付を開始できませんでした。コードでも登録できます。')}
}
let lastSearch=0;
async function addName(s){
 const term=cleanName(s);
 if(!enabled||!connected)return status('先に招待の受信をオンにして接続を待ってね。');
 if(!term)return status('検索する友だちの名前を入力してね。');
 if(nameKey(term)===nameKey(myName))return status('自分と同じ名前です。設定で別々の名前にしてね。');
 if(term===''||term!==s.trim().normalize('NFC')||nameKey(term)===nameKey(myName))return status('自分以外の友だちの名前を正しく入力してください。');
 if(Date.now()-lastSearch<3000)return status('少し待ってからもう一度お試しください。');
 lastSearch=Date.now();
 const seq=++searchSeq;found=null;searchText=s;
 $('friends').querySelector('.match')?.remove();
 try{let dest=await aliasId(term);if(seq===searchSeq&&enabled&&room.open&&$('heading').textContent==='フレンド一覧'){
    if(!connected)return status('受信をオンにしてください。');
    const a=mail.connect(dest,{reliable:true});if(!a)return status("未接続です。受信を一度オフにしてからオンにしてね。");
    let finished=false;
    function finish(){finished=true;a.close()}
    status('検索中…');
    setTimeout(()=>{if(!finished){finish();if(seq===searchSeq)status('見つかりません。友だちの画面に「受付中」と出ている間に、表示された名前を入力してね。つながらない時はフレンドコードでも申請できます。')}},15000);
    a.on('error',()=>{if(finished)return;finish();if(seq===searchSeq)status('相手に接続できません。受付中か確認して再検索してね。')});
    a.on('open',()=>a.send({kind:'find',target:term}));
    a.on('data',r=>{
      if(seq!==searchSeq||finished||!r||!validID(r.id)||nameKey(cleanName(r.name))!==nameKey(term))return;
      finish();
      if(!enabled||!room.open||$('heading').textContent!=='フレンド一覧')return;
      if(book[r.id])return status('すでに登録されています。');
      found={name:cleanName(r.name),id:r.id};friendsPanel();
      status('友だちと６文字のＩＤを確認してから申請してね。');
      $('friends').querySelector('.match')?.scrollIntoView?.({block:'center'})
    })
 }}
 catch{status('名前で申請できませんでした。コードでも登録できます。')}
}
function listen(){
 if(mail&&!mail.destroyed)return;
 if(!window.Peer){status('通信機能を読み込めませんでした');return}
 const p=mail=new Peer('fp3-'+uid,{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
 p.on('open',()=>{if(mail===p){connected=true;availability();refreshNames();if(requestNames){requestNames=false;enableNames()}}});
 p.on('disconnected',()=>{if(mail===p){connected=false;availability();setTimeout(()=>{if(mail===p&&p.disconnected&&!p.destroyed)p.reconnect()},3000)}});
 p.on('error',e=>{if(p!==mail)return;
 if(e.type==='peer-unavailable')return;
 if(e.type==='unavailable-id'){connected=false;availability();status('同じブラウザの別タブで受信中です。１つだけ開いてください。');return}
 status('フレンド通信に失敗しました。受信を一度オフにして再接続してください。')});
 wireInbox(p,false)
}
function wireInbox(p,byName){
 const current=()=>enabled&&(byName?p===aliasPeer:p===mail);
 p.on('connection',a=>{
 let id=a.peer.slice(4);
 if(!current()||!validID(id)||a.peer!=='fp3-'+id||id===uid)return a.close();
 let seen=false;a.on('error',()=>{});a.on('data',msg=>{
 if(seen||!current()||!msg||typeof msg!=='object')return;seen=true;
 if(!byName&&msg.kind==='presence'&&book[id]){
   a.send({state:inGame||peer?'対戦中':'オンライン'});setTimeout(()=>a.close(),700);return
 }
 if(byName&&msg.kind==='find'&&typeof msg.target==='string'&&nameKey(msg.target)===nameKey(myName)){
   a.send({name:myName,id:uid});setTimeout(()=>a.close(),700);return
 }
 if(byName&&(msg.kind!=='add'||typeof msg.target!=='string'||nameKey(msg.target)!==nameKey(myName)))return a.close();
 const reply=result=>{if(a.open)a.send(result==='yes'?{result,name:myName,id:uid}:{result});setTimeout(()=>a.close(),900)};
 if(inGame||((up||peer)&&!(up&&!playing&&msg.kind==='add'))||answer||room.open&&$('heading').textContent!=='フレンド一覧')return reply('busy');
 let name=cleanName(msg.name);if(!name)return reply('no');
 let add=msg.kind==='add';
 if(!add&&(msg.kind!=='invite'||!book[id]||!validID(msg.ticket)||typeof msg.key!=='string'||!/^[a-z0-9-]{12,80}$/i.test(msg.key)))return reply('no');
 if(add&&book[id])return reply('yes');
 let back=room.open,done=false;
 function finish(ok){
 if(done)return;done=true;clearTimeout(timer);answer=null;$('close').onclick=baseClose;
 if(ok&&add){book[id]=name;put('contacts',book)}
 reply(ok?'yes':'no');hide();
 if(ok&&!add)connect(msg.key,null,msg.ticket);else if(back)friendsPanel()
 }
 answer=finish;let timer=setTimeout(()=>finish(false),60000);
 panel(add?'フレンド申請':'対戦のお誘い',add?name+' さんから申請が届きました。友だちの画面にも「'+id.slice(-6)+'」と出ているか確認してね。':book[id]+' さんが招待しています。６０秒以内に参加してください。',null,add?'承認する':'参加する',()=>finish(true));
 $('close').textContent='断る';$('close').onclick=()=>finish(false);
 a.on('close',()=>finish(false))
 })
 })
}
function sendTo(id,kind,dest='',target=''){
 if(!connected||!mail){status('受信をオンにして接続を待ってください。');return}
 if(kind==='invite'&&!book[id])return;
 if(kind==='invite'&&!up){connect('',()=>{friendsPanel();sendTo(id,kind)});return}
 if(kind==='invite'&&(!host||playing||conn[1]&&conn[2])){status('今は招待できません。人数を確認してください。');return}
 const a=mail.connect(dest||'fp3-'+id,{reliable:true});if(!a){status('接続できませんでした。');return}
 let done=false,accepted=false,session=peer,ticket;
 function revoke(){if(ticket)passes.delete(ticket)}
 function end(s){if(done)return;done=true;clearTimeout(timer);if(ticket&&!accepted)revoke();status(s);a.close()}
 const timer=setTimeout(()=>end('応答がありません。相手がゲームを開いているか確認してください。'),68000);
 status('相手に接続中…');
 a.on('open',()=>{if(kind==='invite'&&(!up||peer!==session))return end('招待が終了しました。');
 if(kind==='invite'){
   for(const [key,p] of passes)if(p.until<Date.now()||p.id===id)passes.delete(key);
   ticket=crypto.randomUUID().replaceAll('-','').slice(0,24);
   passes.set(ticket,{id,until:Date.now()+85000});
   setTimeout(revoke,85000)
 }
 a.send({kind,ticket,target,name:myName,key:kind==='invite'?peer.id:''});status(kind==='add'?'申請を送りました。確認用の６文字は「'+uid.slice(-6)+'」です。':'招待を送りました。相手は６０秒以内に参加できます。')});
 a.on('data',r=>{
 if(done||!r)return;
 accepted=r.result==='yes';
 if(r.result==='yes'&&kind==='add'){
 if(dest){
   if(!validID(r.id)||r.id===uid||nameKey(cleanName(r.name))!==nameKey(target))return end('名前を確認できませんでした。');
   id=r.id
 }
 book[id]=cleanName(r.name)||'フレンド';put('contacts',book);
 if(room.open&&$('heading').textContent==='フレンド一覧')friendsPanel();
 end('登録しました。名前の横の「招待」で遊べます。')
 }else end(r.result==='yes'?'参加が承認されました。ロビーで待ってね。':r.result==='busy'?'相手は対戦中か、別の操作をしています。':'今回は見送りになりました。')
 });
 a.on('error',()=>end('接続できませんでした。'));a.on('close',()=>end('通信が切れました。'))
}
function friendsPanel(){
 panel('フレンド一覧','直接通信で相手にＩＰアドレスが伝わります。知っている友だちとだけ使い、本名は使わないでね。',null);
 let box=$('friends');el(box,'b');availability();
 const top=line('receive');
 addButton(top,waitingName?'受付をやめる':'名前で見つけてもらう',nameButton,waitingName?'alt':'');
 el(top,'small',aliasState||'このページを開いている間、待機中は名前で検索できます。「受付をやめる」で停止できます。');
 const row=line('receive');
 addButton(row,enabled?'受信をオフにする':'招待の受信をオンにする',()=>{
 found=null;searchText="";searchSeq++;enabled=!enabled;put('enabled',enabled);if(enabled)listen();else{stopNames();let old=mail;mail=null;connected=false;old?.destroy()}friendsPanel()
 },enabled?'alt':'');
 
 if(!enabled){el(box,'small','友だちを探す人は「招待の受信をオンにする」を押してね。');return}
 if(!connected&&(!mail||mail.destroyed))listen();
 let nameRow=line('receive'),who=el(nameRow,'input');who.placeholder='友だちの名前';who.setAttribute('aria-label','友だちの名前');who.autocomplete='off';who.maxLength=15;who.value=searchText;
 who.addEventListener('input',()=>{searchText=who.value;found=null;searchSeq++;box.querySelector('.match')?.remove()});
 who.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();addName(who.value)}});
 addButton(nameRow,'名前で検索',()=>addName(who.value));
 let options=el(box,'details');el(options,'summary','フレンドコードを使う');let mine=el(options,'div','','line'),mineText=el(mine,'input');mineText.value=uid;mineText.readOnly=true;mineText.setAttribute('aria-label','自分のフレンドコード');
 let cp=addButton(mine,'自分のコードをコピー',async()=>{try{await navigator.clipboard.writeText(uid);cp.textContent='コピーしました'}catch{mineText.select();status('選択したコードをコピーしてください。')}},'alt');
 let add=el(options,'div','','line'),field=el(add,'input');field.placeholder='友だちのコードを貼り付け';field.setAttribute('aria-label','友だちのコード');field.autocomplete='off';
 addButton(add,'申請する',()=>{let id=field.value.trim().toLowerCase();if(!validID(id)||id===uid||book[id])return status('未登録の友だちのコードを入力してください。');sendTo(id,'add')});
 el(box,'output','ゲームを開いている相手に届きます。登録はこのブラウザに保存されます。');
 for(let [id,name] of Object.entries(book)){
 if(!validID(id))continue;
 let r=line('who'),label=el(r,'span',name+'　#'+id.slice(-6));
 if(connected&&mail){
   let probe=mail.connect('fp3-'+id,{reliable:true});
   if(probe){
     let got=false;
     probe.on('open',()=>probe.send({kind:'presence'}));
     probe.on('data',v=>{got=true;label.textContent+=' ｜ '+(v?.state==='オンライン'?'オンライン':'対戦中');probe.close()});
     probe.on('error',()=>{});
     setTimeout(()=>{if(!got){label.textContent+=' ｜ 不在';probe.close()}},8000)
   }
 }
 addButton(r,'招待',()=>sendTo(id,'invite'));
 let del=addButton(r,'削除',()=>{if(del.textContent==='削除'){del.textContent='削除する';return}delete book[id];put('contacts',book);friendsPanel()},'remove')
 }
 if(found&&!book[found.id]){
    const r=found,result=line('who match');el(result,'span',r.name+'　#'+r.id.slice(-6));
    addButton(result,'申請する',()=>{found=null;friendsPanel();sendTo(r.id,'add')})
 }
}

/* Unity calls requestPointerLock without observing browser promise rejections. */
{
 const canvas=$('app'),lock=canvas.requestPointerLock?.bind(canvas);
 if(lock){
   let pending=false,last=0;
   const tip=document.createElement('div');
   tip.textContent='マウス固定が使えません。右ボタンを押しながら視点を動かせます。';
   tip.style.cssText='position:fixed;bottom:12%;left:50%;transform:translateX(-50%);background:#271855ed;padding:10px 16px;border-radius:18px;font-size:14px;pointer-events:none;max-width:90vw;text-align:center';
   tip.hidden=true;document.body.append(tip);
   canvas.requestPointerLock=function(options){
     if(pending||document.pointerLockElement===canvas)return;
     pending=true;
     const failed=err=>{
       pending=false;
       if(Date.now()-last<15000)return;
       last=Date.now();console.warn('Mouse capture unavailable',err?.name);
       tip.hidden=false;setTimeout(()=>tip.hidden=true,3400);
     };
     try{
       const promise=lock(options);
       if(promise?.then)return promise.then(()=>{pending=false;tip.hidden=true},failed);
       pending=false;
     }catch(e){failed(e)}
   };
   canvas.addEventListener('contextmenu',e=>e.preventDefault());
 }
}
