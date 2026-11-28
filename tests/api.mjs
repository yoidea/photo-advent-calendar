// Runs exclusively against the built Worker on localhost, with synthetic identities.
// Never point this script at a hosted Site: dispatch owns production authentication.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const origin='http://127.0.0.1:8789';
assert.equal(new URL(origin).hostname,'127.0.0.1');
const prefix=`qa_${Date.now()}`;
const ids={host:prefix+'_host',viewer:prefix+'_viewer',reader:prefix+'_reader',outsider:prefix+'_outsider'};
const emails={host:prefix+'_host@advent.test',viewer:prefix+'_viewer@advent.test',reader:prefix+'_reader@advent.test',outsider:prefix+'_outsider@advent.test'};
let checks=0,calendarId,groupId,photoId;const cleanupGroups=[];
const eq=(a,b)=>{assert.equal(a,b);checks++;};
async function call(who,path,method='GET',body,extra={}){
  const form=body instanceof FormData;
  const r=await fetch(`${origin}/api/${path}`,{method,headers:{...(who?{'oai-authenticated-user-id':ids[who],'oai-authenticated-user-email':emails[who]}:{}),...(method!=='GET'?{Origin:origin}:{}),...(body&&!form?{'Content-Type':'application/json'}:{}),...extra},body:body?(form?body:JSON.stringify(body)):undefined});
  const type=r.headers.get('content-type')||'';
  const data=type.includes('json')?await r.json():await r.arrayBuffer();
  return {status:r.status,data,headers:r.headers};
}
function sql(query){const file='outputs/qa-local.sql';writeFileSync(file,query);const r=spawnSync(process.execPath,['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state','--file',file],{encoding:'utf8'});if(r.status!==0)throw new Error(r.stderr+'\n'+r.stdout);}
function form(title='Future private title',day=1,mime='image/png'){
  const f=new FormData();f.set('calendarId',calendarId);f.set('day',String(day));f.set('title',title);f.set('description','Private description must stay hidden');
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7i8AAAAASUVORK5CYII=','base64');
  f.set('photo',new File([mime==='text/html'?Buffer.from('<svg>invalid</svg>'):bytes],'test.png',{type:mime}));return f;
}
const invite=async(who)=>{const r=await call('host','invitations','POST',{groupId,email:emails[who]});eq(r.status,201);return {id:r.data.id,token:new URL(r.data.url).searchParams.get('invite')};};
try{
  eq((await call(null,'state')).status,401);
  const created=await call('host','groups','POST',{nickname:'あおい',year:2099,name:'Ignored name'});eq(created.status,201);calendarId=created.data.id;
  let state=(await call('host',`state?calendar=${calendarId}`)).data;groupId=state.calendar.groupId;cleanupGroups.push(groupId);eq(state.members.length,1);eq(state.calendar.year,new Date(Date.now()+9*3600000).getUTCFullYear());eq(state.calendar.name,`あおいのアドベントカレンダー${state.calendar.year}`);
  const first=await invite('viewer');
  eq((await call('outsider','join','POST',{token:first.token,nickname:'はる'})).status,403);
  eq((await call('viewer','join','POST',{token:first.token,nickname:'はる'})).status,200);
  eq((await call('viewer','join','POST',{token:first.token,nickname:'はる'})).status,200);
  eq((await call('outsider','join','POST',{token:first.token,nickname:'はる'})).status,410);
  let second=await invite('reader');eq((await call('host',`invitations/${second.id}`,'DELETE')).status,200);
  eq((await call('reader','join','POST',{token:second.token,nickname:'ゆう'})).status,410);
  second=await invite('reader');eq((await call('reader','join','POST',{token:second.token,nickname:'ゆう'})).status,200);
  eq((await call('outsider',`state?calendar=${calendarId}`)).status,404);
  state=(await call('host',`state?calendar=${calendarId}`)).data;eq(state.calendar.name,`あおいとはるとゆうのアドベントカレンダー${state.calendar.year}`);
  eq((await call('viewer','nickname','POST',{calendarId,nickname:'はるちゃん'})).status,200);eq((await call('host',`state?calendar=${calendarId}`)).data.members.find(m=>m.id===ids.viewer).name,'はるちゃん');
  await call('viewer','nickname','POST',{calendarId,nickname:'はる'});
  eq((await call('viewer','invitations','POST',{groupId,email:'unapproved@advent.test'})).status,403);
  eq((await call('host','groups','POST',{nickname:'CSRF'},{Origin:'https://other.test'})).status,403);
  eq((await call('host','entries','POST',form('Bad day',25))).status,400);
  eq((await call('host','entries','POST',form('Bad file',1,'text/html'))).status,400);
  eq((await call('host','entries','POST',form())).status,201);
  state=(await call('host',`state?calendar=${calendarId}`)).data;
  photoId=state.entries[0].id;eq(state.entries[0].title,'Future private title');eq(state.entries.length,1);
  eq((await call('host',`photos/${photoId}`)).status,200);
  const future=await call('viewer',`state?calendar=${calendarId}`);
  eq(future.status,200);eq(future.data.entries[0].available,false);eq(future.data.entries[0].title,undefined);eq(future.data.entries[0].description,undefined);eq(future.data.entries[0].image,undefined);eq(future.data.entries[0].objectKey,undefined);
  assert(!JSON.stringify(future.data).includes('Future private title'));checks++;
  eq((await call('viewer',`photos/${photoId}`)).status,403);
  eq((await call('viewer',`entries/${photoId}/reactions`)).status,403);
  eq((await call('viewer',`entries/${photoId}/heart`,'POST',{liked:true})).status,403);
  eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'hidden'})).status,403);
  eq((await call('viewer',`entries/${photoId}/open`,'POST',{})).status,403);
  eq((await call('outsider',`photos/${photoId}`)).status,404);
  eq((await call('outsider',`entries/${photoId}/open`,'POST',{})).status,404);
  eq((await call('viewer',`entries/${photoId}`,'DELETE')).status,403);
  eq((await call('host','entries','POST',form('Updated private title'))).status,200);
  state=(await call('host',`state?calendar=${calendarId}`)).data;eq(state.entries.length,1);eq(state.entries[0].id,photoId);eq(state.entries[0].title,'Updated private title');
  // Simulate a past season in the local database only. No production clock bypass exists.
  sql(`UPDATE calendars SET year=2025 WHERE id='${calendarId}';`);
  const past=(await call('viewer',`state?calendar=${calendarId}`)).data;
  eq(past.entries[0].available,true);eq(past.entries[0].opened,false);eq(past.entries[0].image,undefined);eq(past.entries[0].title,undefined);
  eq((await call('viewer',`photos/${photoId}`)).status,403);
  const opened=await call('viewer',`entries/${photoId}/open`,'POST',{});eq(opened.status,200);eq(opened.data.title,'Updated private title');eq(opened.data.opened,true);
  const image=await call('viewer',`photos/${photoId}`);eq(image.status,200);assert(image.headers.get('cache-control').includes('no-store'));checks++;
  const reader=(await call('reader',`state?calendar=${calendarId}`)).data;eq(reader.entries[0].opened,false);eq(reader.entries[0].title,undefined);eq((await call('reader',`photos/${photoId}`)).status,403);
  const reloaded=(await call('viewer',`state?calendar=${calendarId}`)).data;eq(reloaded.entries[0].opened,true);eq(reloaded.entries[0].title,'Updated private title');
  eq((await call('reader',`entries/${photoId}/reactions`)).status,403);
  eq((await call('outsider',`entries/${photoId}/reactions`)).status,404);
  eq((await call('host',`entries/${photoId}/heart`,'POST',{liked:true})).status,400);
  eq((await call('viewer',`entries/${photoId}/heart`,'POST',{liked:true})).status,200);
  eq((await call('viewer',`entries/${photoId}/heart`,'POST',{liked:true})).status,200);
  let reactions=(await call('viewer',`entries/${photoId}/reactions`)).data;eq(reactions.heartCount,1);eq(reactions.liked,true);
  eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'素敵な写真！'})).status,201);
  reactions=(await call('host',`entries/${photoId}/reactions`)).data;eq(reactions.comments.length,1);eq(reactions.comments[0].body,'素敵な写真！');eq(reactions.comments[0].name,'はる');
  const commentId=reactions.comments[0].id;
  eq((await call('host',`entries/${photoId}/comments/${commentId}`,'DELETE')).status,403);
  eq((await call('viewer',`entries/${photoId}/comments/${commentId}`,'DELETE')).status,200);
  eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:' '})).status,400);
  eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'a'.repeat(501)})).status,400);
  eq((await call('viewer',`entries/${photoId}/heart`,'POST',{liked:false})).status,200);
  eq((await call('viewer',`entries/${photoId}/reactions`)).data.heartCount,0);
  eq((await call('reader',`entries/${photoId}/open`,'POST',{})).status,200);
  eq((await call('reader',`entries/${photoId}/heart`,'POST',{liked:true})).status,200);
  eq((await call('viewer',`entries/${photoId}/heart`,'POST',{liked:true})).status,200);
  eq((await call('host',`entries/${photoId}/reactions`)).data.heartCount,2);
  eq((await call('reader',`entries/${photoId}/comments`,'POST',{body:'私も好きです'})).status,201);
  eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'ありがとう'})).status,201);
  eq((await call('host',`entries/${photoId}/comments`,'POST',{body:'また行こうね'})).status,201);
  eq((await call('viewer',`entries/${photoId}/reactions`)).data.comments.length,3);
  const next=await call('host','groups','POST',{nickname:'別名'});eq(next.status,201);const nextInfo=(await call('host',`state?calendar=${next.data.id}`)).data;cleanupGroups.push(nextInfo.calendar.groupId);eq(nextInfo.members.length,1);eq(nextInfo.calendar.year,new Date(Date.now()+9*3600000).getUTCFullYear());eq((await call('viewer',`state?calendar=${next.data.id}`)).status,404);
  const nextState=(await call('host',`state?calendar=${next.data.id}`)).data;eq(nextState.entries.length,0);eq(nextState.calendars.length,2);eq((await call('host',`state?calendar=${calendarId}`)).data.entries.length,1);
  eq((await call('host',`entries/${photoId}`,'DELETE')).status,200);photoId=null;eq((await call('viewer',`state?calendar=${calendarId}`)).data.entries.length,0);
  console.log(`PASS: ${checks} live Worker API checks: login, email-bound/revoked invitations, membership, uploads, pre-date and pre-open secrecy, private image delivery, viewer-specific openings, updates, deletion, and year isolation.`);
}finally{
  if(photoId)await call('host',`entries/${photoId}`,'DELETE');
  for(const g of cleanupGroups)sql(`DELETE FROM invitations WHERE group_id='${g}';DELETE FROM members WHERE group_id='${g}';DELETE FROM calendars WHERE group_id='${g}';DELETE FROM groups WHERE id='${g}';`);
  sql(`DELETE FROM people WHERE id LIKE '${prefix}%';`);
}
