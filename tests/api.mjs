// Loopback built-Worker integration checks; never sends synthetic identities to a hosted Site.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const origin='http://127.0.0.1:8789';assert.equal(new URL(origin).hostname,'127.0.0.1');
const currentYear=new Date().getUTCFullYear(),futureYear=currentYear+1,pastYear=currentYear-1;
const prefix=`qa_${Date.now()}`,who=['host','viewer','reader','outsider'];
const ids=Object.fromEntries(who.map(k=>[k,prefix+'_'+k])),emails=Object.fromEntries(who.map(k=>[k,prefix+'_'+k+'@advent.test']));
let checks=0,calendarId,groupId,photoId;const groups=[],photos=[];
const eq=(a,b)=>{assert.equal(a,b);checks++;};
// Isolate loopback requests: Wrangler can retain a rejected upload stream on a reused connection.
async function call(user,path,method='GET',body,extra={}){
 const form=body instanceof FormData;
 const r=await fetch(`${origin}/api/${path}`,{method,headers:{Connection:"close","X-Advent-Time-Zone":"UTC",...(user?{'oai-authenticated-user-id':ids[user],'oai-authenticated-user-email':emails[user]}:{}),...(method!=='GET'?{Origin:origin}:{}),...(body&&!form?{'Content-Type':'application/json'}:{}),...extra},body:body?(form?body:JSON.stringify(body)):undefined});
 const data=(r.headers.get('content-type')||'').includes('json')?await r.json():await r.arrayBuffer();if(r.status===503)console.error('Local 503',path,typeof data==='object'&&data instanceof ArrayBuffer?new TextDecoder().decode(data).slice(0,2000):data);
 return {status:r.status,data,headers:r.headers};
}
function sql(query){writeFileSync('outputs/qa-local.sql',query);const r=spawnSync(process.execPath,['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--config','dist/server/wrangler.json','--persist-to','.wrangler/state','--file','outputs/qa-local.sql','--json'],{encoding:'utf8'});if(r.status!==0)throw new Error(r.stderr+'\n'+r.stdout);return JSON.parse(r.stdout)[0].results;}
const state=async(user='host',id=calendarId)=>(await call(user,`state?calendar=${id}`)).data;
async function create(nickname='あおい'){const r=await call('host','groups','POST',{nickname,year:2099,name:'Ignored'});eq(r.status,201);const s=await state('host',r.data.id);groups.push(s.calendar.groupId);return s;}
async function invite(user){const r=await call('host','invitations','POST',{groupId,email:emails[user]});eq(r.status,201);return{id:r.data.id,token:new URL(r.data.url).searchParams.get('invite')};}
const join=(user,token,nickname='はる')=>call(user,'join','POST',{token,nickname});
function form(title='秘密の写真',day=1,mime='image/png'){
 const f=new FormData();f.set('calendarId',calendarId);f.set('day',String(day));f.set('title',title);f.set('description','非公開の説明');
 const bytes=mime==='text/html'?Buffer.from('<svg>invalid</svg>'):Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7i8AAAAASUVORK5CYII=','base64');
 f.set('photo',new File([bytes],'test.png',{type:mime}));return f;
}
const sampleDrawing={width:640,height:420,strokes:[[[.1,.2],[.4,.5],[.8,.3]],[[.6,.7]]]};
const eqDrawing=(a,b)=>{assert.deepEqual(a,b);checks++;};
const drawingForm=value=>{const f=new FormData();f.set("calendarId",calendarId);f.set("day","1");f.set("title","更新した写真");f.set("description","落書き付きの写真");f.set("drawing",typeof value==="string"?value:JSON.stringify(value));return f;};
const reaction=(user,kind,active=true)=>call(user,`entries/${photoId}/reaction`,'POST',{kind,active});
const reactions=async(user='viewer')=>(await call(user,`entries/${photoId}/reactions`)).data;
try{
 eq((await call(null,'state')).status,401);
 for(const zone of ['Invalid/Zone','+09:00',''])eq((await call('host','state','GET',undefined,{'X-Advent-Time-Zone':zone})).status,400);
 let s=await create();calendarId=s.calendar.id;groupId=s.calendar.groupId;
 eq(s.timeZone,'UTC');
 const fallback=await fetch(`${origin}/api/state?calendar=${calendarId}`,{headers:{Connection:'close','oai-authenticated-user-id':ids.host,'oai-authenticated-user-email':emails.host}});
 eq(fallback.status,200);eq((await fallback.json()).timeZone,'UTC');
 for(const zone of ['Asia/Tokyo','Pacific/Honolulu','US/Eastern']){
  const regional=(await call('host',`state?calendar=${calendarId}`,'GET',undefined,{'X-Advent-Time-Zone':zone})).data;
  eq(regional.timeZone,zone);eq(regional.calendar.id,calendarId);eq(regional.calendar.year,s.calendar.year);
 }
 eq(s.members.length,1);eq(s.calendar.year,currentYear);eq(s.calendar.name,`あおいのアドベントカレンダー${s.calendar.year}`);
 const first=await invite('viewer');eq((await join('outsider',first.token)).status,403);
 const replaced=await invite('reader');eq((await join('viewer',first.token)).status,410);
 eq((await call('host',`invitations/${replaced.id}`,'DELETE')).status,200);eq((await join('reader',replaced.token)).status,410);
 const current=await invite('viewer');eq((await join('viewer',current.token)).status,200);eq((await join('viewer',current.token)).status,200);
 eq((await call('host','invitations','POST',{groupId,email:emails.reader})).status,409);
 // A still-live invitation from an older release cannot add a third member.
 sql(`UPDATE invitations SET revoked=0 WHERE id='${replaced.id}';`);eq((await join('reader',replaced.token,'ゆう')).status,409);
 s=await state();eq(s.members.length,2);eq(s.calendar.name,`あおいとはるのアドベントカレンダー${s.calendar.year}`);
 eq((await call('reader',`state?calendar=${calendarId}`)).status,404);eq((await call('outsider',`state?calendar=${calendarId}`)).status,404);
 eq((await call('viewer','nickname','POST',{calendarId,nickname:'はるちゃん'})).status,200);eq((await state()).members.find(m=>m.id===ids.viewer).name,'はるちゃん');await call('viewer','nickname','POST',{calendarId,nickname:'はる'});
 // Both members may rename; clearing the override restores live automatic naming.
 eq(s.calendar.customName,null);
 eq((await call('outsider',`calendars/${calendarId}/name`,'POST',{name:'無断変更'})).status,404);
 eq((await call('host',`calendars/${calendarId}/name`,'POST',{name:'  冬の写真  '})).status,200);
 s=await state();eq(s.calendar.name,'冬の写真');eq(s.calendar.customName,'冬の写真');
 eq((await state('viewer')).calendar.name,'冬の写真');
 eq((await call('viewer','nickname','POST',{calendarId,nickname:'はるちゃん'})).status,200);
 eq((await state()).calendar.name,'冬の写真');
 eq((await call('viewer',`calendars/${calendarId}/name`,'POST',{name:'新しい名前'})).status,200);
 eq((await state()).calendars.find(c=>c.id===calendarId).name,'新しい名前');
 eq((await call('host',`calendars/${calendarId}/name`,'POST',{name:'x'.repeat(101)})).status,400);
 eq((await call('host',`calendars/${calendarId}/name`,'POST',{name:123})).status,400);
 eq((await call('host',`calendars/${calendarId}/name`,'POST',{name:'CSRF'},{Origin:'https://other.test'})).status,403);
 eq((await call('viewer',`calendars/${calendarId}/name`,'POST',{name:'  '})).status,200);
 s=await state();eq(s.calendar.customName,null);eq(s.calendar.name,`あおいとはるちゃんのアドベントカレンダー${s.calendar.year}`);
 await call('viewer','nickname','POST',{calendarId,nickname:'はる'});
 eq((await call('host','groups','POST',{nickname:'CSRF'},{Origin:'https://other.test'})).status,403);
 eq((await call('host','entries','POST',form('無効日',25))).status,400);eq((await call('host','entries','POST',form('無効画像',1,'text/html'))).status,400);
 // Keep privacy checks before release regardless of the date the suite runs.
 sql(`UPDATE calendars SET year=${futureYear} WHERE id='${calendarId}';`);
 const firstPhoto=form();firstPhoto.set('drawing',JSON.stringify(sampleDrawing));eq((await call('host','entries','POST',firstPhoto)).status,201);s=await state();photoId=s.entries[0].id;photos.push(photoId);eq(s.entries[0].title,'秘密の写真');eqDrawing(s.entries[0].drawing,sampleDrawing);eq((await call('host',`photos/${photoId}`)).status,200);
 eq(s.entries[0].partnerOpened,false);eq((await call('host',`entries/${photoId}/open`,'POST',{})).status,200);eq((await state()).entries[0].partnerOpened,false);
 const future=(await state('viewer')).entries[0];eq(future.partnerOpened,undefined);eq(future.available,false);eq(future.title,undefined);eq(future.description,undefined);eq(future.image,undefined);eq(future.objectKey,undefined);eq(future.drawing,undefined);eq(future.recipientDrawing,undefined);eq(future.photoVersion,undefined);
 eq((await call('viewer',`entries/${photoId}/drawing`,'POST',{drawing:sampleDrawing,photoVersion:s.entries[0].photoVersion})).status,403);
 eq((await call('viewer',`photos/${photoId}`)).status,403);eq((await call('viewer',`entries/${photoId}/open`,'POST',{})).status,403);
 eq((await call('viewer',`entries/${photoId}/open`,'POST',{now:Date.parse('2099-12-24T00:00:00Z'),timeZone:'Pacific/Kiritimati'},{'X-Advent-Time-Zone':'Pacific/Kiritimati'})).status,403);
 eq((await call('outsider',`photos/${photoId}`,'GET',undefined,{'X-Advent-Time-Zone':'Asia/Tokyo'})).status,404);
 eq((await call('viewer',`entries/${photoId}/reactions`)).status,403);eq((await reaction('viewer','joy')).status,403);eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'非公開'})).status,403);
 eq((await call('outsider',`photos/${photoId}`)).status,404);eq((await reaction('outsider','joy')).status,404);eq((await call('viewer',`entries/${photoId}`,'DELETE')).status,403);
 eq((await call('host','entries','POST',form('更新した写真'))).status,200);s=await state();eq(s.entries.length,1);eq(s.entries[0].id,photoId);
 eq(s.entries[0].drawing,null); // Replacing the image clears marks anchored to the old image.
 for(const bad of ['{', '<svg onload=alert(1)>', {width:640,height:420,strokes:[[[1.1,.2]]]}, {width:0,height:420,strokes:[]}, {width:640,height:420,strokes:Array.from({length:101},()=>[[.1,.2]])}, {width:640,height:420,strokes:[Array.from({length:6001},()=>[.1,.2])]}, 'x'.repeat(150001)]){
   eq((await call('host','entries','POST',drawingForm(bad))).status,400);
 }
 eq((await state()).entries[0].drawing,null);
 eq((await call('outsider','entries','POST',drawingForm(sampleDrawing))).status,404);
 eq((await call('viewer','entries','POST',drawingForm(sampleDrawing))).status,400);
 eq((await call('host','entries','POST',drawingForm(sampleDrawing),{Origin:'https://other.test'})).status,403);
 eq((await call('host','entries','POST',drawingForm(sampleDrawing))).status,200);eqDrawing((await state()).entries[0].drawing,sampleDrawing);
 const titleOnly=new FormData();titleOnly.set('calendarId',calendarId);titleOnly.set('day','1');titleOnly.set('title','更新した写真');titleOnly.set('description','落書きを保った説明');
 eq((await call('host','entries','POST',titleOnly)).status,200);eqDrawing((await state()).entries[0].drawing,sampleDrawing);

 sql(`UPDATE calendars SET year=${pastYear} WHERE id='${calendarId}';`);
 eq((await state('viewer')).entries[0].available,true);eq((await state('viewer')).entries[0].title,undefined);eq((await reaction('viewer','joy')).status,403);
 eq((await call('viewer',`entries/${photoId}/open`,'POST',{})).status,200);eq((await state('viewer')).entries[0].title,'更新した写真');eqDrawing((await state('viewer')).entries[0].drawing,sampleDrawing);eq((await state()).entries[0].partnerOpened,true);
 const image=await call('viewer',`photos/${photoId}`);eq(image.status,200);assert(image.headers.get('cache-control').includes('no-store'));checks++;
 eq((await reaction('host','joy')).status,400);eq((await reaction('viewer','invalid')).status,400);eq((await reaction('viewer','joy','yes')).status,400);
 // Existing hearts remain available and are toggled by both API versions.
 eq((await call('viewer',`entries/${photoId}/heart`,'POST',{liked:true})).status,200);eq((await reactions()).counts.heart,1);
 eq((await reaction('viewer','heart',false)).status,200);eq((await reactions()).heartCount,0);
 eq((await reaction('viewer','heart')).status,200);eq((await reactions()).liked,true);
 for(const kind of ['joy','laugh','moved','wow','love','clap','celebrate']){
  eq((await reaction('viewer',kind)).status,200);eq((await reaction('viewer',kind)).status,200);
  const r=await reactions();eq(r.counts[kind],1);assert(r.selected.includes(kind));checks++;
 }
 let r=await reactions();eq(r.selected.length,8);eq(Object.keys(r.counts).length,8);eq((await reactions('host')).counts.joy,1);eq((await reactions('host')).selected.length,0);
 eq((await reaction('viewer','joy',false)).status,200);r=await reactions();eq(r.counts.joy,0);eq(r.counts.laugh,1);eq(r.selected.length,7);
 // Keep only the recipient's latest visible comment; edits keep one slot.
 sql(`INSERT INTO comments (id,entry_id,user_id,body,created_at) VALUES ('${prefix}_old1','${photoId}','${ids.viewer}','古いコメント',1000);INSERT INTO comments (id,entry_id,user_id,body,created_at) VALUES ('${prefix}_old2','${photoId}','${ids.viewer}','最後の旧コメント',2000);INSERT INTO photo_comments (id,entry_id,user_id,body,created_at) VALUES ('${prefix}_single','${photoId}','${ids.viewer}','以前の1件コメント',3000);INSERT INTO comments (id,entry_id,user_id,body,created_at) VALUES ('${prefix}_author_old','${photoId}','${ids.host}','以前の投稿者コメント',4000);`);
 r=await reactions();eq(r.comments.length,1);eq(r.comments[0].body,'以前の1件コメント');
 eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'素敵な写真！'})).status,201);
 r=await reactions();eq(r.comments.length,1);eq(r.comments[0].body,'素敵な写真！');eq(r.comments[0].name,'はる');const commentId=r.comments[0].id;
 eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'やっぱりすてきな写真！'})).status,201);
 r=await reactions();eq(r.comments.length,1);eq(r.comments[0].id,commentId);eq(r.comments[0].body,'やっぱりすてきな写真！');
 const saved=await Promise.all(['更新A','更新B'].map(body=>call('viewer',`entries/${photoId}/comments`,'POST',{body})));
 saved.forEach(x=>eq(x.status,201));r=await reactions();eq(r.comments.length,1);assert(['更新A','更新B'].includes(r.comments[0].body));checks++;
 eq((await call('host',`entries/${photoId}/comments`,'POST',{body:'ありがとう！'})).status,400);eq((await reactions()).comments.length,1);
 eq((await call('host',`entries/${photoId}/comments/${commentId}`,'DELETE')).status,403);
 eq((await call('viewer',`entries/${photoId}/comments/${commentId}`,'DELETE')).status,200);eq((await reactions()).comments.length,0);
 // Deleting the latest message must not reveal an older historical message.
 eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'また残します'})).status,201);r=await reactions();eq(r.comments.length,1);eq(r.comments[0].body,'また残します');
 // Removing only the drawing preserves the photo, feedback, and recipient opening.
 const clearDrawing=drawingForm(null);eq((await call('host','entries','POST',clearDrawing)).status,200);
 eq((await state()).entries[0].drawing,null);eq((await state()).entries[0].partnerOpened,true);eq((await reactions()).comments.length,1);
 // A photo update replaces the single description and preserves opening status and feedback.
 const editForm=new FormData();editForm.set('calendarId',calendarId);editForm.set('day','1');editForm.set('title','その場で編集した写真');editForm.set('description','説明文はこれひとつ');
 eq((await call('host','entries','POST',editForm)).status,200);s=await state();eq(s.entries.length,1);eq(s.entries[0].description,'説明文はこれひとつ');eq(s.entries[0].partnerOpened,true);eq((await reactions()).comments.length,1);
 eq((await state('viewer')).entries[0].title,'その場で編集した写真');eq((await state('viewer')).entries[0].description,'説明文はこれひとつ');
 eq((await call('host','entries','POST',form('写真も変更'))).status,200);eq((await state()).entries[0].partnerOpened,true);eq((await reactions()).comments[0].body,'また残します');
 const ownSummary=(await state()).entries[0].receivedReactions;eq(ownSummary.length,7);eq(ownSummary.includes('joy'),false);eq(ownSummary.includes('heart'),true);
 eq((await state('viewer')).entries[0].receivedReactions,undefined);
 // Reading feedback is author-only, persistent, and never consumes a later arrival.
 const unread=async()=>(await state()).entries.find(e=>e.id===photoId).unreadFeedback;
 const acknowledge=version=>call('host',`entries/${photoId}/feedback-read`,'POST',{version});
 eq(await unread(),true);
 let feedback=await reactions('host');const firstSeen=feedback.feedbackVersion;
 eq((await reactions('viewer')).feedbackVersion,undefined);
 eq((await state('viewer')).entries[0].unreadFeedback,undefined);
 eq((await call('viewer',`entries/${photoId}/feedback-read`,'POST',{version:firstSeen})).status,403);
 eq((await call('outsider',`entries/${photoId}/feedback-read`,'POST',{version:firstSeen})).status,404);
 for(const version of [-1,1.5,'1',firstSeen+1])eq((await acknowledge(version)).status,400);
 eq((await call('host',`entries/${photoId}/feedback-read`,'POST',{version:firstSeen},{Origin:'https://other.test'})).status,403);
 eq((await acknowledge(firstSeen)).status,200);eq(await unread(),false);eq(await unread(),false);
 // Retrying a selected reaction or an unchanged comment does not notify again.
 await reaction('viewer','laugh');eq(await unread(),false);
 await call('viewer',`entries/${photoId}/comments`,'POST',{body:'また残します'});eq(await unread(),false);
 // The first new version is displayed, but another comment arrives before its acknowledgement.
 await reaction('viewer','joy');eq(await unread(),true);feedback=await reactions('host');
 await call('viewer',`entries/${photoId}/comments`,'POST',{body:'新しいコメント'});
 eq((await acknowledge(feedback.feedbackVersion)).status,200);eq(await unread(),true);
 const newest=(await reactions('host')).feedbackVersion;eq(newest>feedback.feedbackVersion,true);
 eq((await acknowledge(newest)).status,200);eq(await unread(),false);
 eq((await acknowledge(firstSeen)).status,200);eq(await unread(),false);
 await call('host','entries','POST',form('タイトル更新では通知しない'));eq(await unread(),false);
 await call('viewer',`entries/${photoId}/comments`,'POST',{body:'編集したコメント'});eq(await unread(),true);
 eq((await acknowledge((await reactions('host')).feedbackVersion)).status,200);eq(await unread(),false);
 // Removing/re-adding a reaction is a new arrival; duplicate concurrent adds create one version.
 await reaction('viewer','joy',false);const beforeAdds=(await reactions('host')).feedbackVersion;
 const repeated=await Promise.all([reaction('viewer','joy'),reaction('viewer','joy')]);repeated.forEach(r=>eq(r.status,200));
 eq((await reactions('host')).feedbackVersion,beforeAdds+1);eq(await unread(),true);
 eq((await acknowledge((await reactions('host')).feedbackVersion)).status,200);eq(await unread(),false);

 eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:' '})).status,400);eq((await call('viewer',`entries/${photoId}/comments`,'POST',{body:'x'.repeat(501)})).status,400);
 // Each participant can update only their layer; both are shared and rendered together.
 const peerDrawing={width:640,height:420,strokes:[[[.8,.8],[.2,.1]]]};
 let version=(await state()).entries[0].photoVersion;
 const draw=(user,drawing,photoVersion=version,extra={})=>call(user,`entries/${photoId}/drawing`,'POST',{drawing,photoVersion,...extra});
 eq((await draw('outsider',peerDrawing)).status,404);
 eq((await call(null,`entries/${photoId}/drawing`,'POST',{drawing:peerDrawing,photoVersion:version})).status,401);
 eq((await call('viewer',`entries/${photoId}/drawing`,'POST',{drawing:peerDrawing,photoVersion:version},{Origin:'https://other.test'})).status,403);
 eq((await draw('viewer',{width:640,height:420,strokes:[[[2,0]]]})).status,400);
 eq((await draw('viewer',peerDrawing,'stale')).status,409);
 eq((await draw('host',sampleDrawing)).status,200);
 eq((await draw('viewer',peerDrawing,version,{userId:ids.host,layer:'drawing'})).status,200);
 let layers=(await state()).entries[0];eqDrawing(layers.drawing,sampleDrawing);eqDrawing(layers.recipientDrawing,peerDrawing);
 const peerLayers=(await state('viewer')).entries[0];eqDrawing(peerLayers.drawing,sampleDrawing);eqDrawing(peerLayers.recipientDrawing,peerDrawing);eq(layers.unreadFeedback,true);
 const feedbackWithDrawing=await reactions('host');eqDrawing(feedbackWithDrawing.recipientDrawing,peerDrawing);const readLayerVersion=feedbackWithDrawing.feedbackVersion;await acknowledge(readLayerVersion);
 await draw('viewer',peerDrawing);eq(await unread(),false);eq((await reactions('host')).feedbackVersion,readLayerVersion);
 // Clearing a layer never clears the other person's work.
 eq((await draw('host',null)).status,200);layers=(await state()).entries[0];eq(layers.drawing,null);eqDrawing(layers.recipientDrawing,peerDrawing);
 await draw('host',sampleDrawing);eq((await draw('viewer',null)).status,200);layers=(await state()).entries[0];eqDrawing(layers.drawing,sampleDrawing);eq(layers.recipientDrawing,null);
 const together=await Promise.all([draw('host',sampleDrawing),draw('viewer',peerDrawing)]);together.forEach(r=>eq(r.status,200));layers=(await state()).entries[0];eqDrawing(layers.drawing,sampleDrawing);eqDrawing(layers.recipientDrawing,peerDrawing);
 // Normal author edits preserve the other layer and the stable image token.
 const layerEdit=new FormData();layerEdit.set('calendarId',calendarId);layerEdit.set('day','1');layerEdit.set('title','重なる落書き');layerEdit.set('description','重ねた線');layerEdit.set('drawing',JSON.stringify(sampleDrawing));layerEdit.set('recipientDrawing','null');
 eq((await call('host','entries','POST',layerEdit)).status,200);layers=(await state()).entries[0];eq(layers.photoVersion,version);eqDrawing(layers.recipientDrawing,peerDrawing);
 const oldVersion=version;
 const replacing=await Promise.all([call('host','entries','POST',form('写真を差し替え')),draw('viewer',peerDrawing,oldVersion)]);eq(replacing[0].status,200);eq([200,409].includes(replacing[1].status),true);
 layers=(await state()).entries[0];eq(layers.drawing,null);eq(layers.recipientDrawing,null);eq(layers.photoVersion!==oldVersion,true);version=layers.photoVersion;
 eq((await draw('viewer',peerDrawing,oldVersion)).status,409);eq((await draw('viewer',peerDrawing)).status,200);
 // Opened photos stay readable/editable after a timezone change or a future release boundary.
 sql(`UPDATE calendars SET year=${futureYear} WHERE id='${calendarId}';`);
 eq((await draw('viewer',peerDrawing)).status,200);const openedLayers=(await state('viewer')).entries[0];eq(openedLayers.available,false);eq(openedLayers.opened,true);eqDrawing(openedLayers.recipientDrawing,peerDrawing);eq(openedLayers.photoVersion,version);
 eq((await call('viewer',`photos/${photoId}`,'GET',undefined,{'X-Advent-Time-Zone':'Pacific/Honolulu'})).status,200);
 eq((await call('viewer',`entries/${photoId}/open`,'POST',{}, {'X-Advent-Time-Zone':'America/New_York'})).status,200);
 eq((await call('viewer',`entries/${photoId}/reactions`)).status,200);
 // Keeping opened photos visible must not reveal another photo which has never been opened.
 eq((await call('host','entries','POST',form('まだ開封していない写真',2))).status,201);
 const neverOpened=(await state()).entries.find(e=>e.day===2);photos.push(neverOpened.id);
 const hidden=(await state('viewer')).entries.find(e=>e.id===neverOpened.id);eq(hidden.opened,false);eq(hidden.image,undefined);eq(hidden.title,undefined);
 eq((await call('viewer',`entries/${neverOpened.id}/open`,'POST',{})).status,403);eq((await call('viewer',`photos/${neverOpened.id}`)).status,403);
 eq((await call('host',`entries/${neverOpened.id}`,'DELETE')).status,200);photos.splice(photos.indexOf(neverOpened.id),1);
 sql(`UPDATE calendars SET year=${pastYear} WHERE id='${calendarId}';`);
 const next=await create('別名');eq(next.members.length,1);eq((await call('viewer',`state?calendar=${next.calendar.id}`)).status,404);eq((await state()).entries.length,1);
 // Two outstanding legacy invitations racing for one seat never admit three.
 const race=await create('競合テスト');groupId=race.calendar.groupId;
 const a=await invite('viewer'),b=await invite('reader');sql(`UPDATE invitations SET revoked=0 WHERE id='${a.id}';`);
 const joined=await Promise.all([join('viewer',a.token),join('reader',b.token,'ゆう')]);eq(joined.filter(x=>x.status===200).length,1);eq(joined.filter(x=>x.status===409).length,1);eq((await state('host',race.calendar.id)).members.length,2);
 eq((await call('host',`entries/${photoId}`,'DELETE')).status,200);photos.splice(0,1);eq((await state()).entries.length,0);
 // Calendar deletion requires the owner, exact current name, and explicit acknowledgement.
 const doomed=await create('削除テスト');calendarId=doomed.calendar.id;groupId=doomed.calendar.groupId;
 const deletionInvite=await invite('viewer');eq((await join('viewer',deletionInvite.token)).status,200);
 eq((await call('host','entries','POST',form('主催者の写真'))).status,201);let doomedState=await state();const hostPhoto=doomedState.entries[0].id;photos.push(hostPhoto);
 eq((await call('viewer','entries','POST',form('相手の写真'))).status,201);doomedState=await state();const peerPhoto=doomedState.entries.find(e=>e.authorId===ids.viewer).id;photos.push(peerPhoto);
 sql(`UPDATE calendars SET year=${pastYear} WHERE id='${calendarId}';`);
 await call('viewer',`entries/${hostPhoto}/open`,'POST',{});await call('host',`entries/${peerPhoto}/open`,'POST',{});
 await call('viewer',`entries/${hostPhoto}/reaction`,'POST',{kind:'heart',active:true});await call('viewer',`entries/${hostPhoto}/reaction`,'POST',{kind:'joy',active:true});await call('viewer',`entries/${hostPhoto}/comments`,'POST',{body:'残していたコメント'});
 const deletionName=(await state()).calendar.name,deleteBody={confirmationName:deletionName,confirm:true};
 eq((await call('viewer',`calendars/${calendarId}`,'DELETE',deleteBody)).status,403);
 eq((await call('outsider',`calendars/${calendarId}`,'DELETE',deleteBody)).status,404);
 eq((await call('host',`calendars/${calendarId}`,'DELETE',{...deleteBody,confirm:false})).status,400);
 eq((await call('host',`calendars/${calendarId}`,'DELETE',{...deleteBody,confirmationName:deletionName+'x'})).status,400);
 eq((await call('host',`calendars/${calendarId}`,'DELETE',deleteBody,{Origin:'https://other.test'})).status,403);
 eq((await state()).entries.length,2);eq((await call('viewer',`photos/${hostPhoto}`)).status,200);eq((await call('host',`photos/${peerPhoto}`)).status,200);
 await call('host',`calendars/${calendarId}/name`,'POST',{name:'削除確認用'});
 eq((await call('host',`calendars/${calendarId}`,'DELETE',deleteBody)).status,400);
 eq((await call('host',`calendars/${calendarId}`,'DELETE',{confirmationName:'削除確認用',confirm:true})).status,200);
 eq((await call('host',`state?calendar=${calendarId}`)).status,404);eq((await call('viewer',`state?calendar=${calendarId}`)).status,404);
 eq((await call('host',`photos/${hostPhoto}`)).status,404);eq((await call('viewer',`photos/${peerPhoto}`)).status,404);eq((await join('viewer',deletionInvite.token)).status,410);
 const gone=sql(`SELECT (SELECT count(*) FROM entries WHERE calendar_id='${calendarId}') AS entries,(SELECT count(*) FROM groups WHERE id='${groupId}') AS groups,(SELECT count(*) FROM members WHERE group_id='${groupId}') AS members,(SELECT count(*) FROM invitations WHERE group_id='${groupId}') AS invitations,(SELECT count(*) FROM calendar_deletion_jobs WHERE calendar_id='${calendarId}') AS jobs;`)[0];
 Object.values(gone).forEach(value=>eq(value,0));eq((await call('host',`state?calendar=${next.calendar.id}`)).status,200);
 for(const id of [hostPhoto,peerPhoto])photos.splice(photos.indexOf(id),1);
 // Legacy groups with more than one calendar retain the other calendar and its access.
 const shared=await create('過去の年度'),otherId=crypto.randomUUID();
 sql(`INSERT INTO calendars (id,group_id,year) VALUES ('${otherId}','${shared.calendar.groupId}',2024);`);
 eq((await call('host',`calendars/${shared.calendar.id}`,'DELETE',{confirmationName:shared.calendar.name,confirm:true})).status,200);
 const kept=await state('host',otherId);eq(kept.calendar.id,otherId);eq(kept.members.length,1);
 eq((await call('host',`calendars/${otherId}`,'DELETE',{confirmationName:kept.calendar.name,confirm:true})).status,200);
 calendarId=next.calendar.id;
 console.log(`PASS: ${checks} Worker API checks: two-person invite capacity and races, date/open privacy and recipient opening status, eight independent reactions, legacy hearts, one editable comment with concurrent saves and legacy deletion, legacy comments, nicknames, custom calendar names and reset, separate calendars, guarded full calendar deletion with storage cleanup, and persistent author-only unread badges with race-safe acknowledgements, and private validated drawings with image replacement and clearing, layered participant drawings, per-layer ownership, unread updates, and stale-photo races.`);
}finally{
 for(const id of photos)await call('host',`entries/${id}`,'DELETE');
 for(const g of groups)sql(`DELETE FROM invitations WHERE group_id='${g}';DELETE FROM members WHERE group_id='${g}';DELETE FROM calendars WHERE group_id='${g}';DELETE FROM groups WHERE id='${g}';`);
 sql(`DELETE FROM calendar_deletion_jobs WHERE owner_id LIKE '${prefix}%';DELETE FROM people WHERE id LIKE '${prefix}%';`);
}
