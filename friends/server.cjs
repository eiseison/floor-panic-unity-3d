'use strict'
const http=require('node:http'),{WebSocketServer}=require('ws')
const app=http.createServer((req,res)=>{res.writeHead(req.url==='/healthz'?200:404);res.end('Floor Panic Friends')})
const ws=new WebSocketServer({server:app,path:'/friends',maxPayload:2048,perMessageDeflate:false})
const people=new Map(), pins=new Map(), names=new Map(), routes=new Map()
const valid=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x)
const nameOK=x=>typeof x==='string'&&x.length<=15&&/^[\p{L}\p{N}ー々 　・_-]+$/u.test(x)&&x.trim()
const normalize=x=>x.normalize('NFKC').toLowerCase().replace(/\s+/gu,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
function send(s,data){if(s?.readyState===1&&s.bufferedAmount<32768)s.send(JSON.stringify(data))}
function unlist(s){
 if(names.get(s.alias)===s)names.delete(s.alias)
 s.alias=null
}
function clear(s){
 unlist(s)
 if(people.get(s.id)===s)people.delete(s.id)
 for(const [key,r] of routes)if(r.from===s||r.to===s){routes.delete(key);send(r.from===s?r.to:r.from,{op:'gone',key})}
}
ws.on('connection',(s,req)=>{
 if(req.headers.origin!=='https://floor-panic-unity-3d.onrender.com'||ws.clients.size>200)return s.close(1008)
 s.alive=true;s.credit=50;s.on('pong',()=>s.alive=true);s.on('error',()=>s.terminate());s.on('close',()=>clear(s))
 s.on('message',raw=>{
  if(--s.credit<0)return s.close(1008)
  let m;try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m!=='object')return
  if(!s.id){
   if(m.op!=='hello'||!valid(m.id)||typeof m.pin!=='string'||!/^[a-f0-9-]{36}$/.test(m.pin))return s.close(1008)
   if(people.has(m.id))return s.close(4001)
   if(pins.has(m.id)&&pins.get(m.id)!==m.pin)return s.close(4002)
   if(pins.size>=10000&&!pins.has(m.id))return s.close(1013)
   pins.set(m.id,m.pin);s.id=m.id;people.set(s.id,s);return send(s,{op:'ready'})
  }
  if(m.op==='list'){
   unlist(s)
   if(!nameOK(m.name))return
   const n=normalize(m.name)
   if(names.has(n))return send(s,{op:'taken'})
   s.name=m.name;s.alias=n;names.set(n,s);return send(s,{op:'listed'})
  }
  const key=m.key
  if(typeof key!=='string'||!/^[0-9a-f-]{36}$/.test(key))return
  if(m.op==='find'&&nameOK(m.name)){
   if(Date.now()-(s.last||0)<1200)return send(s,{op:'wait',key})
   s.last=Date.now()
   const t=names.get(normalize(m.name))
   return send(s,t?{op:'data',key,data:{id:t.id,name:t.name}}:{op:'missing',key})
  }
  if(m.op==='request'&&valid(m.id)&&!routes.has(key)&&s.id!==m.id){
   const t=people.get(m.id),d=m.data
   if(!t||routes.size>2000)return send(s,{op:'gone',key})
   if(!d||!['invite','add','presence'].includes(d.kind))return
   if(d.kind!=='presence'&&!nameOK(d.name))return
   if(d.kind==='invite'&&(!valid(d.ticket)||typeof d.key!=='string'||!/^[a-z0-9-]{12,80}$/i.test(d.key)))return
   routes.set(key,{from:s,to:t,until:Date.now()+70000})
   return send(t,{op:'request',key,id:s.id,data:{kind:d.kind,name:d.name,key:d.key,ticket:d.ticket}})
  }
  const r=routes.get(key)
  if(!r)return
  if(m.op==='reply'&&r.to===s&&m.data){
   const d=m.data
   routes.delete(key)
   const data=d.state?{state:d.state==='オンライン'?'オンライン':'対戦中'}:{result:['yes','no','busy'].includes(d.result)?d.result:'no',name:nameOK(d.name)?d.name:'',id:s.id}
   send(r.from,{op:'data',key,data})
  }else if(m.op==='end'&&(s===r.from||s===r.to)){
   routes.delete(key);send(r.from===s?r.to:r.from,{op:'gone',key})
  }
 })
})
setInterval(()=>{for(const s of ws.clients)s.credit=Math.min(50,s.credit+6)},1000)
setInterval(()=>{
 for(const s of ws.clients){if(!s.id||!s.alive){s.terminate();continue} s.alive=false;s.ping()}
 for(const [k,r] of routes)if(r.until<Date.now())routes.delete(k)
},25000)
app.listen(process.env.PORT||10000,'0.0.0.0')

