'use strict';
const $=id=>document.getElementById(id),room=$('room'),url=$('url'),action=$('action');
const passes=new Map(),pendingInvites=new Set();
let unity,peer,conn=[],host=false,up=false,stamp=0,timeout,playing=false;
if(location.hash)history.replaceState(null,'',location.pathname);
function notify(s){if(unity)unity.SendMessage('Floor Panic','ReceiveWeb',s)}
function hide(){room.close();$('app').focus()}
function panel(title,info,val,button,fn){
 $('friends').replaceChildren();$('close').textContent='閉じる';url.maxLength=300;url.placeholder='';url.setAttribute('aria-label','ニックネーム');
 $('heading').textContent=title;$('info').textContent=info;url.hidden=val===null;url.value=val||'';url.readOnly=false;action.hidden=!button;action.textContent=button;action.onclick=fn;if(!room.open)room.showModal()
}
function stop(){
 pendingInvites.clear();passes.clear();clearTimeout(timeout);let old=peer;peer=null;up=host=playing=false;conn=[];if(old)old.destroy();hide()
}
function fail(p,message='通信が切れました。もう一度招待してください。'){
 if(p!==peer)return;let active=up;stop();notify(active?'9':'8');panel('接続のお知らせ',message,null)
}
function connect(code,after,ticket){
 stop();panel('接続中…','フレンドとの接続を準備しています。',null);
 if(!window.Peer){panel('接続できません','再読み込みしてください。',null);return}
 let p=peer=new Peer(crypto.randomUUID(),{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
 host=!code;
 let failed=()=>fail(p,'招待が終了したか、直接通信できませんでした。');
 timeout=setTimeout(failed,24000);
 p.on('error',e=>{if(p===peer&&!(host&&up&&e.type==='peer-unavailable'))failed()});
 p.on('open',()=>{
 if(peer!==p)return;
 if(host){clearTimeout(timeout);up=true;notify('0');hide();if(after)after();return}
 let a=conn[0]=p.connect(code,{reliable:true,metadata:{ticket,version:15}});
 a.on('open',()=>a.send('hello'));
 a.on('error',failed);a.on('close',()=>fail(p));
 a.on('data',s=>{
 if(p!==peer||typeof s!=='string'||s.length>42000)return;
 if(s==='update'){fail(p,'全員が最新版の Ghost Party を開いてから招待し直してください。');return}
 if(s==='full'){fail(p,'満員または対戦中です。');return}
 if(!s.startsWith('{'))return;
 try{
 const f=JSON.parse(s);
 if(f.choice===undefined||f.format===undefined){fail(p,"招待した人のバージョンが古いようです。全員が最新版を開いてください。");return}
 if(![1,2,3,4,5].includes(f.seat)||!Array.isArray(f.names)||f.names.length!==6||f.names.some(n=>typeof n!=='string'||n.length>32))return;
 if(f.playing&&(!f.game||f.game.p?.length!==6||f.game.end?.length!==432||![-1,0,1,2,3,4,5].includes(f.game.winner)))return;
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
 if(a.metadata.version!==15){
   if(!answer)panel('更新が必要です','相手のゲームが古いようです。最新版を読み込んでから招待し直してね。',null);
   setTimeout(()=>a.close(),500);return
 }
 let i=[1,2,3,4,5].find(n=>!conn[n]);
 if(!i||playing){a.send('full');setTimeout(()=>a.close(),600);return}
 conn[i]=a;a.last=Date.now();a.friendId=pass.id;
 if(room.open&&$('heading').textContent==='フレンド一覧')hide();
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
 case 7:myName=value;listMe();break;
 case 8:passes.clear();pauseNames();hide();break;
 case 9:resumeNames();break;
 case 10:wake();found=[];searchText='';searchSeq++;friendsPanel();break;
 case 0:stop();resumeNames();break;
 case 4:if(up&&host){const f=JSON.parse(value);playing=f.playing;conn.forEach((a,i)=>{if(playing&&a&&f.present&&!f.present[i]){a.close();return}if(a?.open&&(a.bufferSize||0)<3){f.seat=i;a.send(JSON.stringify(f))}})}break;
 case 5:if(up&&!host&&conn[0]?.open)conn[0].send(value);break;
 }
};
$('close').onclick=()=>{queued=null;up?hide():stop()};room.oncancel=e=>{e.preventDefault();$('close').click()};
setInterval(()=>{if(!up)return;if(!host&&Date.now()-stamp>20000)fail(peer);else if(host)conn.forEach(a=>{if(a&&Date.now()-a.last>20000)a.close()})},3000);

let myName='プレイヤー',inGame=false,book={},mail=null,uid='',connected=false,answer=null,composing=false;
const validID=v=>typeof v==='string'&&/^[0-9a-f]{24}$/.test(v);
const cleanName=v=>typeof v==='string'?v.normalize('NFC').replace(/[^\p{L}\p{N}ー々 　・_-]/gu,'').trim().slice(0,15):'';
const put=(key,value)=>{try{localStorage.setItem('fp.friends.'+key,JSON.stringify(value));return true}catch{return false}};
function read(key,fallback){try{return JSON.parse(localStorage.getItem('fp.friends.'+key))??fallback}catch{return fallback}}
function startup(){
 uid=read('id','');if(!validID(uid)){uid=crypto.randomUUID().replaceAll('-','').slice(0,24);put('id',uid)}
 book=read('contacts',{});privateName=read('privateName',false);listen(!document.hidden)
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
function friendNote(s){
 if(!room.open||$('heading').textContent!=='フレンド一覧')return;
 let out=$('friends').querySelector('output');
 if(out){out.textContent=s;out.scrollIntoView?.({block:'nearest'})}
}
function availability(){
 let e=$('friends').querySelector('b');
 if(e)e.textContent=connected?'オンライン　｜　'+myName+' #'+uid.slice(-6):networkNote||'接続中です…'
}
let searchText='',searchSeq=0,found=[],lastSearch=0,relayPin='',networkNote='',queued=null;
let privateName=false,otherTab=false,attempt=0;
function nameKey(s){return s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))}
function listMe(){
 if(connected)mail.send({op:'list',name:privateName||myName==='プレイヤー'?'':cleanName(myName)})
}
function pauseNames(){inGame=true;queued=null}
function resumeNames(){inGame=false}
function refreshNames(){
 if(room.open&&$('heading').textContent==='フレンド一覧')friendsPanel()
}
function activeMail(){return connected&&mail?.online()}
function wake(){
 if(activeMail())return;
 if(mail&&!mail.destroyed&&mail.opening())return;
 connected=false;otherTab=false;listen(true);availability()
}
function deferAction(label,fn){
 if(activeMail())return false;
 const q=queued={fn,until:Date.now()+95000};
 wake();friendNote(label+'のため接続中… つながったら自動で続けます。');
 setTimeout(()=>{if(queued===q){queued=null;friendNote('接続がタイムアウトしました。回線を確認してもう一度押してね。')}},95000);
 return true
}
function addName(s){
 const term=cleanName(s);
 if(!term||term!==s.trim().normalize('NFC'))return friendNote('友だちのニックネームを入力してね。');
 if(deferAction('検索',()=>addName(s)))return;
 if(Date.now()-lastSearch<1300)return friendNote('少し待ってからもう一度お試しください。');
 lastSearch=Date.now();
 const seq=++searchSeq;found=[];searchText=s;
 for(const el of $('friends').querySelectorAll('.match'))el.remove();
 friendNote('検索中…');
 mail.find(term,(m)=>{
   if(seq!==searchSeq||!room.open||$('heading').textContent!=='フレンド一覧')return;
   if(m.op==='missing')return friendNote('「'+term+'」は見つかりません。友だちも通信版13を開いているか確認してね。');
   if(m.op==='wait')return friendNote('少し待ってから検索してね。');
   found=(m.matches||[m.data]).filter(r=>r&&validID(r.id)&&r.id!==uid&&nameKey(cleanName(r.name))===nameKey(term));
   if(!found.length)return friendNote('検索できませんでした。もう一度試してね。');
   friendsPanel();friendNote(found.length+'人見つかりました。６文字のＩＤを友だちと確認してね。');
   $('friends').querySelector('.match')?.scrollIntoView?.({block:'nearest'})
 })
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!activeMail()&&!otherTab)wake()});
window.addEventListener('online',()=>{if(!otherTab)wake()});
window.addEventListener('pageshow',e=>{if(e.persisted)wake()});
function listen(focus=false){
 if(mail&&!mail.destroyed){if(mail.opening()||activeMail())return;mail.destroy()}
 relayPin=relayPin||read('relayPin','')||crypto.randomUUID();put('relayPin',relayPin);
 networkNote='フレンドサーバーに接続中… 初回は少し時間がかかります。';
 const socket=new WebSocket('wss://floor-panic-friends.onrender.com/friends');
 const calls=new Map(),lookups=new Map();
 let incoming;
 function send(m){if(socket.readyState===1)socket.send(JSON.stringify(m))}
 function channel(id,key,guest){
    const handlers={};
    const a={peer:'fp3-'+id,open:true,on:(k,f)=>handlers[k]=f,
      emit:(k,x)=>handlers[k]?.(x),
      send:data=>{if(a.open)send({op:guest?'reply':'request',key,id,data})},
      close:()=>{if(!a.open)return;send({op:'end',key});a.finish()},
      finish:()=>{if(!a.open)return;a.open=false;calls.delete(key);a.emit('close')}
    };
    calls.set(key,a);return a
 }
 const p=mail={send,opening:()=>socket.readyState===0||socket.readyState===1&&!connected,online:()=>socket.readyState===1,destroyed:false,destroy(){p.destroyed=true;socket.close()},
   on(k,f){if(k==='connection')incoming=f},
   find(name,cb){
     const key=crypto.randomUUID();lookups.set(key,cb);send({op:'find',name,key});
     setTimeout(()=>{if(lookups.delete(key))cb({op:'timeout'})},8000)
   },
   connect(dest){
     const a=channel(dest.slice(4),crypto.randomUUID(),false);
     queueMicrotask(()=>{if(a.open)a.emit('open')});return a
   }
 };
 wireInbox(p);
 let last=Date.now();
 const heart=setInterval(()=>{
   if(mail!==p||p.destroyed){clearInterval(heart);return}
   if(Date.now()-last>(connected?55000:85000)){socket.close();return}
   if(connected&&!document.hidden)send({op:'ping'})
 },22000);
 socket.onopen=()=>send({op:'hello',id:uid,pin:relayPin,focus:focus||!!queued});
 socket.onmessage=e=>{
   if(mail!==p)return;
   last=Date.now();const m=JSON.parse(e.data),k=m.key;
   if(m.op==='ready'){
      connected=true;attempt=0;otherTab=false;networkNote='';listMe();refreshNames();
      const job=queued;queued=null;
      if(job&&Date.now()<job.until&&!inGame&&room.open&&$('heading').textContent==='フレンド一覧')job.fn()
   }else if(lookups.has(k)){
      const cb=lookups.get(k);lookups.delete(k);cb(m)
   }else if(m.op==='request'){
      const a=channel(m.id,k,true);incoming(a);a.emit('data',m.data)
   }else if(m.op==='data'){
      let a=calls.get(k);a?.emit('data',m.data);a?.finish()
   }else if(m.op==='gone')calls.get(k)?.finish()
 };
 socket.onclose=e=>{
   clearInterval(heart);p.destroyed=true;
   if(mail===p)connected=false;
   for(const a of calls.values())a.finish();
   if(mail!==p)return;
   otherTab=e.code===4001||e.code===4002;
   networkNote=e.code===4002?'登録情報が一致しません。元のブラウザで開いてください。':otherTab?'別のタブで接続中。招待を押すとこちらで接続します。':'自動で再接続しています…';
   refreshNames();
   if(!otherTab||queued&&e.code===4001)setTimeout(()=>{if(mail===p)listen(!!queued)},Math.min(8000,800*2**Math.min(4,attempt++)))
 }
}
function wireInbox(p){
 const current=()=>p===mail;
 p.on('connection',a=>{
 let id=a.peer.slice(4);
 if(!current()||!validID(id)||a.peer!=='fp3-'+id||id===uid)return a.close();
 let seen=false;a.on('error',()=>{});a.on('data',msg=>{
 if(seen||!current()||!msg||typeof msg!=='object')return;seen=true;
 if(msg.kind==='presence'&&book[id]){
   a.send({state:inGame||peer?'対戦中':'オンライン'});setTimeout(()=>a.close(),700);return
 }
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
 if(deferAction(kind==='invite'?'招待':'申請',()=>sendTo(id,kind,dest,target)))return;
 if(kind==='invite'&&!book[id])return;
 if(kind==='invite'&&conn.some(a=>a?.friendId===id))return friendNote('すでに同じロビーにいます。');
 if(kind==='invite'&&pendingInvites.has(id))return friendNote('招待済みです。相手の参加を待っています。');
 if(kind==='invite'&&!up){connect('',()=>{friendsPanel();sendTo(id,kind)});return}
 if(kind==='invite'&&(!host||playing||[1,2,3,4,5].every(n=>conn[n]))){friendNote('今は招待できません。人数を確認してください。');return}
 const a=mail.connect(dest||'fp3-'+id,{reliable:true});if(!a){friendNote('接続できませんでした。');return}
 let done=false,accepted=false,session=peer,ticket;
 if(kind==='invite')pendingInvites.add(id);
 function revoke(){if(ticket)passes.delete(ticket)}
 function end(s){if(done)return;done=true;if(kind==='invite')pendingInvites.delete(id);clearTimeout(timer);if(ticket&&!accepted)revoke();friendNote(s);a.close()}
 const timer=setTimeout(()=>end('応答がありません。相手がゲームを開いているか確認してください。'),68000);
 friendNote('相手に接続中…');
 a.on('open',()=>{if(kind==='invite'&&(!up||peer!==session))return end('招待が終了しました。');
 if(kind==='invite'){
   for(const [key,p] of passes)if(p.until<Date.now()||p.id===id)passes.delete(key);
   ticket=crypto.randomUUID().replaceAll('-','').slice(0,24);
   passes.set(ticket,{id,until:Date.now()+85000});
   setTimeout(revoke,85000)
 }
 a.send({kind,ticket,target,name:myName,key:kind==='invite'?peer.id:''});friendNote(kind==='add'?'申請を送りました。確認用の６文字は「'+uid.slice(-6)+'」です。':'招待を送りました。相手は６０秒以内に参加できます。')});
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
 a.on('error',()=>end('接続できませんでした。'));a.on('close',()=>end('相手がオフラインです。ゲームを開いてもらってね。'))
}
function friendsPanel(){
 panel('フレンド一覧','通信版13 ｜ 対戦時は直接通信で相手にＩＰアドレスが伝わります。知っている友だちとだけ使い、本名は使わないでね。',null);
 let box=$('friends');el(box,'b');availability();
 const top=line('privacy');
 addButton(top,privateName?'検索に表示する':'検索から隠す',()=>{privateName=!privateName;put('privateName',privateName);listMe();friendsPanel()},'alt');
 el(top,'small',privateName?'検索には出ません。フレンドからの招待は届きます。':myName==='プレイヤー'?'設定で名前を決めると検索に表示されます。':'同じ名前を検索した人にニックネームと短いＩＤが表示されます。');
 let nameRow=line('receive'),who=el(nameRow,'input');who.placeholder='友だちの名前';who.setAttribute('aria-label','友だちの名前');who.autocomplete='off';who.maxLength=15;who.value=searchText;
 who.addEventListener('input',()=>{searchText=who.value;found=[];searchSeq++;for(const node of box.querySelectorAll('.match'))node.remove()});
 who.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();addName(who.value)}});
 addButton(nameRow,'名前で検索',()=>addName(who.value));
 let options=el(box,'details');el(options,'summary','フレンドコードを使う');let mine=el(options,'div','','line'),mineText=el(mine,'input');mineText.value=uid;mineText.readOnly=true;mineText.setAttribute('aria-label','自分のフレンドコード');
 let cp=addButton(mine,'自分のコードをコピー',async()=>{try{await navigator.clipboard.writeText(uid);cp.textContent='コピーしました'}catch{mineText.select();friendNote('選択したコードをコピーしてください。')}},'alt');
 let add=el(options,'div','','line'),field=el(add,'input');field.placeholder='友だちのコードを貼り付け';field.setAttribute('aria-label','友だちのコード');field.autocomplete='off';
 addButton(add,'申請する',()=>{let id=field.value.trim().toLowerCase();if(!validID(id)||id===uid||book[id])return friendNote('未登録の友だちのコードを入力してください。');sendTo(id,'add')});
 el(box,'output','友だちを１人か２人招待しよう。参加したらロビーでスタート！');
 for(let [id,name] of Object.entries(book)){
 if(!validID(id))continue;
 let r=line('who saved'),label=el(r,'span',name+'　#'+id.slice(-6));
 if(activeMail()){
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
 for(const r of found){
    const result=line('who match');el(result,'span',r.name+'　#'+r.id.slice(-6));
    if(book[r.id])addButton(result,'招待',()=>sendTo(r.id,'invite'));else addButton(result,'申請する',()=>{found=[];friendsPanel();sendTo(r.id,'add')})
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

