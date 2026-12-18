import test from 'node:test';
import assert from 'node:assert/strict';
import {DownloadBridge} from '../worker/downloads.js';
const origin='https://example.com',password='test-admin-only-123456';
function fixture(){
  const map=new Map(),storage={get:async k=>map.get(k),put:async(k,v)=>map.set(k,v),delete:async k=>map.delete(k),setAlarm:async()=>{},transaction:async fn=>fn(storage),list:async({prefix})=>new Map([...map].filter(([k])=>k.startsWith(prefix)))};
  const bridge=new DownloadBridge({storage,getWebSockets:()=>[]},{DOWNLOAD_ACCESS_CODE:'permanent',TOOLS_FRIEND_ADMIN_PASSWORD:password});
  bridge.agentOnline=()=>true;bridge.agent=async()=>({url:'https://a.baidupcs.com/demo'});
  const post=(path,body,headers)=>bridge.fetch(new Request(origin+'/api/tools/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)}));
  const admin=(op,body={},pass=password,site=origin)=>post('friend-codes/'+op,body,{Authorization:'Bearer '+encodeURIComponent(pass),Origin:site});
  const use=(code,op='status')=>post('downloads/'+op,{path:'/demo',kind:'file'},{'X-Download-Code':code});
  const file=task=>bridge.fetch(new Request(origin+task.endpoint+'?'+new URLSearchParams({task:task.token,path:'/demo'})));
  return {bridge,map,admin,use,file};
}
test('friend code administration requires a separate password and a same-origin POST',async()=>{
  const {bridge,admin}=fixture();
  assert.equal((await admin('list',{},'permanent')).status,401);
  assert.equal((await admin('list',{},password,'https://other.example')).status,403);
  for(const hours of [0,1.5,169,'3'])assert.equal((await admin('create',{hours})).status,400);
  bridge.env.TOOLS_FRIEND_ADMIN_PASSWORD='';assert.equal((await admin('list')).status,503);
});
test('friend admin accepts a one-character password but still requires an independent secret',async()=>{
  const {bridge,admin}=fixture();
  delete bridge.env.TOOLS_FRIEND_ADMIN_PASSWORD;
  assert.equal((await admin('list')).status,503);
  bridge.env.TOOLS_FRIEND_ADMIN_PASSWORD='permanent';
  assert.equal((await admin('list',{},'permanent')).status,503);
  bridge.env.TOOLS_FRIEND_ADMIN_PASSWORD='短';
  assert.equal((await admin('list',{},'')).status,401);
  assert.equal((await admin('create',{hours:3},'短')).status,200);
});
test('friend admin rate limits consecutive failed logins even with a short password',async()=>{
  const {bridge,admin}=fixture();
  bridge.env.TOOLS_FRIEND_ADMIN_PASSWORD='x';
  for(let i=0;i<8;i++)assert.equal((await admin('list',{},'wrong')).status,401);
  assert.equal((await admin('list',{},'x')).status,429);
});
test('temporary friends get a single disclosure, a capped task and automatic server-side expiry',async t=>{
  t.mock.timers.enable({apis:['Date'],now:1700000000000});
  const {map,admin,use,file}=fixture();
  const {issued}=await (await admin('create',{hours:3,label:'demo'})).json();
  assert.equal(issued.until,Date.now()+10800000);assert.ok(!JSON.stringify([...map]).includes(issued.code));
  const listing=await (await admin('list')).json();assert.equal(listing.items.length,1);assert.ok(!JSON.stringify(listing).includes(issued.code));
  assert.equal((await use(issued.code,'list')).status,200);
  t.mock.timers.tick(10799000);
  const task=await (await use(issued.code,'task')).json();assert.equal(task.expiresAt,issued.until);assert.equal((await file(task)).status,302);
  t.mock.timers.tick(1000);assert.equal((await use(issued.code)).status,401);assert.equal((await file(task)).status,410);
  assert.equal((await (await admin('list')).json()).items.length,0);assert.equal((await use('permanent')).status,200);
});
test('revocation also stops outstanding tasks, without touching other grants',async()=>{
  const {admin,use,file}=fixture();const {issued}=await (await admin('create',{hours:6})).json();
  const other=await (await admin('create',{hours:1})).json();const task=await (await use(issued.code,'task')).json();
  assert.equal((await file(task)).status,302);assert.equal((await admin('revoke',{id:issued.id})).status,200);
  assert.equal((await file(task)).status,410);assert.equal((await use(issued.code,'task')).status,401);assert.equal((await use(other.issued.code)).status,200);
});
