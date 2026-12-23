'use strict';
const $=id=>document.getElementById(id),room=$('room'),url=$('url'),action=$('action');
let invited=location.hash.slice(1).replace(/^join=/,''),unity,peer,conn=[],host=false,up=false,stamp=0,timeout,playing=false;
if(location.hash)history.replaceState(null,'',location.pathname);
function notify(s){if(unity)unity.SendMessage('Floor Panic','ReceiveWeb',s)}
function hide(){room.close();$('app').focus()}
function panel(title,info,val,button,fn){
 $('heading').textContent=title;$('info').textContent=info;url.hidden=val===null;url.value=val||'';url.readOnly=title==='招待リンク';action.hidden=!button;action.textContent=button;action.onclick=fn;if(!room.open)room.showModal()
}
function stop(){
 clearTimeout(timeout);let old=peer;peer=null;up=host=playing=false;conn=[];if(old)old.destroy();hide()
}
function fail(p,message='通信が切れました。部屋を作り直してください。'){
 if(p!==peer)return;let active=up;stop();notify(active?'9':'8');panel('接続のお知らせ',message,null)
}
function share(){
 if(!host||!up)return;
 panel('招待リンク','遊ぶ友だち２人だけに、このリンクを送ってください。',location.origin+location.pathname+'#join='+peer.id,'コピー',async()=>{
 try{await navigator.clipboard.writeText(url.value);action.textContent='コピーしました'}catch{url.select();document.execCommand('copy')}})
}
function connect(code){
 stop();panel('接続中…','部屋を準備しています。',null);
 if(!window.Peer){panel('接続できません','再読み込みしてください。',null);return}
 let p=peer=new Peer(undefined,{debug:0,config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}});
 host=!code;
 let failed=()=>fail(p,'部屋が見つからないか、直接接続できない回線です。招待リンクと接続を確認してください。');
 timeout=setTimeout(failed,24000);
 p.on('error',e=>{if(p===peer&&!(host&&up&&e.type==='peer-unavailable'))failed()});
 p.on('open',()=>{
 if(peer!==p)return;
 if(host){clearTimeout(timeout);up=true;notify('0');share();return}
 let a=conn[0]=p.connect(code,{reliable:true});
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
 if(!up){clearTimeout(timeout);up=true;hide()}stamp=Date.now();notify('3'+s)
 }catch{}
 })
 });
 p.on('connection',a=>{
 if(p!==peer||!host)return a.close();
 a.on('open',()=>{
 if(p!==peer)return a.close();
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
 case 0:stop();break;
 case 1:connect('');break;
 case 2:panel('招待から参加','知っている友だちのリンクだけを使ってね。直接通信では相手にＩＰアドレスが伝わります。',invited,'参加する',()=>{
 let key=url.value.trim().split('#join=').pop();
 if(!/^[a-z0-9-]{12,80}$/i.test(key)){$('info').textContent='招待リンクを確認してください。';return}
 connect(key)});break;
 case 3:share();break;
 case 4:if(up&&host){const f=JSON.parse(value);playing=f.playing;conn.forEach((a,i)=>{if(a?.open&&(a.bufferSize||0)<3){f.seat=i;a.send(JSON.stringify(f))}})}break;
 case 5:if(up&&!host&&conn[0]?.open)conn[0].send(value);break;
 }
};
$('close').onclick=()=>up?hide():stop();room.oncancel=e=>{e.preventDefault();$('close').click()};
setInterval(()=>{if(!up)return;if(!host&&Date.now()-stamp>20000)fail(peer);else if(host)conn.forEach(a=>{if(a&&Date.now()-a.last>20000)a.close()})},3000);

