"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, FlaskConical, RotateCcw } from "lucide-react";
import { REACTION_OPTIONS, canReadEntry, isReleased } from "@/lib/advent";
import type { Drawing } from "@/lib/drawing";
import type { Entry, PhotoComment, Reactions, ReactionKind } from "@/lib/advent";
import { Illustration } from "@/components/advent-art";
import { CalendarGrid, Modal, OpeningAnimation, PhotoContent, PhotoManagerGrid, CalendarGuide, CalendarLegend, UnreadFeedbackBadge, DAYS } from "@/components/photo-calendar";
const PEOPLE=[{id:"sample-a",name:"あおい"},{id:"sample-b",name:"はる"}];
const PHOTOS=[{title:"冬の海",image:"/samples/sea.svg"},{title:"山の景色",image:"/samples/mountain.svg"},{title:"クリスマスツリー",image:"/samples/tree.svg"}];
const DEFAULT_TEST_DATE="2026-12-24T12:00";
type Demo={feedbackVersions:Record<string,number>;feedbackSeen:Record<string,number>;opened:Record<string,boolean>;reactions:Record<string,Partial<Record<ReactionKind,string[]>>>;comments:Record<string,PhotoComment[]>;photos:Record<string,{title:string;description:string;image:string;drawing?:Drawing|null}|null>};
const blank=():Demo=>({feedbackVersions:{},feedbackSeen:{},opened:{},reactions:{},comments:{},photos:{}});
export default function TestPage(){
  const count=2;
  const [testDate,setTestDate]=useState(DEFAULT_TEST_DATE);
  const testNow=Date.parse(`${testDate}+09:00`);
  const [viewer,setViewer]=useState("sample-a"),[view,setView]=useState<"calendar"|"manage">("calendar"),[day,setDay]=useState(1);
  const [sessions,setSessions]=useState<Record<number,Demo>>({2:blank()}),latest=useRef(sessions),photoUrls=useRef(new Set<string>());
  useEffect(()=>()=>{photoUrls.current.forEach(url=>URL.revokeObjectURL(url));},[]);
  const [dialog,setDialog]=useState<"guide"|"photo"|null>(null),[opening,setOpening]=useState(false),[query,setQuery]=useState("");
  const demo=sessions[count],people=PEOPLE.slice(0,count),author=view==="manage"?viewer:people.find(p=>p.id!==viewer)!.id,person=people.find(p=>p.id===author)!;
  useEffect(()=>{const id=new URLSearchParams(location.search).get("calendar");if(id)setQuery(`?calendar=${encodeURIComponent(id)}`);if(new URLSearchParams(location.search).get("view")==="manage")setView("manage");},[]);
  const entries:Entry[]=DAYS.flatMap(d=>{
    if(demo.photos[`${author}:${d}`]===null)return [];
    const available=isReleased(2026,d,testNow),id=`${author}:${d}`,opened=!!demo.opened[`${viewer}:${id}`],mine=author===viewer,photo=demo.photos[id]??{...PHOTOS[(d+PEOPLE.findIndex(p=>p.id===author))%3],description:"テスト用のサンプル写真です。",drawing:null};
    return [{id,authorId:author,day:d,available,isMine:mine,opened,...(canReadEntry(mine,opened,2026,d,testNow)?{title:photo.title,image:photo.image,description:photo.description,drawing:photo.drawing??null,...(mine?{partnerOpened:!!demo.opened[`${PEOPLE.find(p=>p.id!==author)!.id}:${id}`],feedbackVersion:demo.feedbackVersions[id]??0,unreadFeedback:(demo.feedbackVersions[id]??0)>(demo.feedbackSeen[id]??-1)&&(REACTION_OPTIONS.some(o=>(demo.reactions[id]?.[o.kind]??[]).length>0)||(demo.comments[id]??[]).length>0),receivedReactions:REACTION_OPTIONS.filter(option=>(demo.reactions[id]?.[option.kind]??[]).length>0).map(option=>option.kind)}:{})}:{})}];
  });
  const entry:Entry=entries.find(e=>e.day===day)??{id:`${author}:${day}`,authorId:author,day,isMine:author===viewer,opened:false,available:isReleased(2026,day,testNow)};
  const changeView=(next:"calendar"|"manage")=>{setView(next);const url=new URL(location.href);if(next==="manage")url.searchParams.set("view","manage");else url.searchParams.delete("view");history.replaceState(null,"",url.pathname+url.search);};
  const update=(fn:(d:Demo)=>Demo)=>{const next={...latest.current,[count]:fn(latest.current[count])};latest.current=next;setSessions(next);};
  const erasePhoto=(id:string)=>update(d=>({...d,photos:{...d.photos,[id]:null},opened:Object.fromEntries(Object.entries(d.opened).filter(([key])=>!key.endsWith(`:${id}`))),reactions:Object.fromEntries(Object.entries(d.reactions).filter(([key])=>key!==id)),comments:Object.fromEntries(Object.entries(d.comments).filter(([key])=>key!==id))}));
  const open=async(photo:Entry)=>{if(!isReleased(2026,photo.day,testNow))return;setDialog("photo");setOpening(true);await new Promise(r=>setTimeout(r,1100));update(d=>({...d,opened:{...d.opened,[`${viewer}:${photo.id}`]:true}}));setOpening(false);};
  const reactions=():Reactions=>{
    const d=latest.current[count], all=d.reactions[entry.id]??{};
    return {liked:(all.heart??[]).includes(viewer),heartCount:(all.heart??[]).length,counts:Object.fromEntries(REACTION_OPTIONS.map(option=>[option.kind,(all[option.kind]??[]).length])) as Record<ReactionKind,number>,selected:REACTION_OPTIONS.filter(option=>(all[option.kind]??[]).includes(viewer)).map(option=>option.kind),comments:d.comments[entry.id]??[],nextCursor:null,...(entry.isMine?{feedbackVersion:d.feedbackVersions[entry.id]??0}:{})};
  };
  const hasUnread=DAYS.some(day=>{const id=`${viewer}:${day}`;return (demo.feedbackVersions[id]??0)>(demo.feedbackSeen[id]??-1)&&(REACTION_OPTIONS.some(o=>(demo.reactions[id]?.[o.kind]??[]).length>0)||(demo.comments[id]??[]).length>0);});
  const changeDate=(value:string)=>{if(!value||!Number.isFinite(Date.parse(`${value}+09:00`)))return;setTestDate(value);setDialog(null);};
  return <div className={`app-shell ${view==="manage"?"register-mode":""}`}><header className="site-header"><a className="brand" aria-label="カレンダーへ戻る" href={`/${query}`}><Illustration type="tree"/><span className="header-calendar-name">あおいとはるのアドベントカレンダー2026</span></a><nav aria-label="メインメニュー"><a className={view==="calendar"?"active":""} aria-current={view==="calendar"?"page":undefined} href={`/test${query}`} onClick={e=>{e.preventDefault();changeView("calendar");}}>カレンダー</a><a className={view==="manage"?"active":""} aria-current={view==="manage"?"page":undefined} href={`/test${query}${query?"&":"?"}view=manage`} onClick={e=>{e.preventDefault();changeView("manage");}}>自分の写真{hasUnread&&<UnreadFeedbackBadge/>}</a><a href={`/${query}`}>テストを終了</a></nav></header>
    <main className="workspace test-workspace"><div className="page-heading"><div><h1>開封テスト</h1><div className="heading-meta">{new Date(testNow).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"long",day:"numeric",hour:"2-digit",minute:"2-digit"})}（日本時間）</div></div><span className="test-badge"><FlaskConical size={15}/>モックデータ</span></div>
      <div className="test-controls"><label>操作する参加者<div className="select-wrap"><select aria-label="操作する参加者" value={viewer} onChange={e=>setViewer(e.target.value)}>{people.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select><ChevronDown size={15}/></div></label><div className="test-date-control"><label htmlFor="test-date">テスト日時（日本時間）</label><input id="test-date" type="datetime-local" value={testDate} onInput={e=>changeDate(e.currentTarget.value)} onChange={e=>changeDate(e.target.value)}/><div className="test-date-presets"><button type="button" onClick={()=>changeDate("2026-11-30T23:59")}>公開前</button><button type="button" onClick={()=>changeDate("2026-12-01T00:00")}>12月1日</button><button type="button" onClick={()=>changeDate("2026-12-24T00:00")}>12月24日</button></div></div><button className="btn outline" onClick={()=>{erasePhoto(`${viewer}:1`);changeView("manage");setDay(1);setDialog(null);}}>未登録の枠を用意</button><button className="btn outline" onClick={()=>update(()=>blank())}><RotateCcw size={15}/>テストをリセット</button></div>

      {view==="calendar"?<><div className="section-heading"><h3>12月</h3><span>{person.name}のカレンダー</span></div><CalendarGrid entries={entries} year={2026} now={testNow} onSelect={d=>{setDay(d);const e=entries.find(e=>e.day===d)!;if(e.image)setDialog("photo");}} onOpen={e=>{setDay(e.day);void open(e);}}/></>:<PhotoManagerGrid entries={entries} onView={d=>{setDay(d);setDialog("photo");}} onEdit={d=>{setDay(d);setDialog("photo");}}/>}
      <section className="opening-matrix"><h3>開封済みの写真数</h3><div className="table-scroll"><table><thead><tr><th>見る人 / 投稿者</th>{people.map(p=><th key={p.id}>{p.name}</th>)}</tr></thead><tbody>{people.map(v=><tr key={v.id}><th>{v.name}</th>{people.map(a=>{const n=DAYS.filter(d=>demo.opened[`${v.id}:${a.id}:${d}`]).length;return <td key={a.id} className={n?"is-open":""}>{v.id===a.id?"自分の写真":`${n} / 24`}</td>;})}</tr>)}</tbody></table></div></section>
    </main>
    <footer><CalendarLegend/><div className="footer-links"><button onClick={()=>setDialog("guide")}>使い方</button></div></footer>
    {dialog&&<Modal title={dialog==="guide"?"使い方":opening?"開封中":entry.title??`12月${day}日`} wide={dialog==="photo"} presentation={dialog==="photo"?(opening?"effect":"photo"):"default"} busy={opening} close={()=>setDialog(null)}>{dialog==="guide"?<CalendarGuide/>:opening?<OpeningAnimation/>:<PhotoContent onSave={view==="manage"?async changes=>{let image=entry.image!;if(changes.photo){image=URL.createObjectURL(changes.photo);photoUrls.current.add(image);}update(d=>({...d,photos:{...d.photos,[entry.id]:{title:changes.title,description:changes.description,image,drawing:changes.drawing}}}));setDialog(null);}:undefined} key={`${count}:${viewer}:${entry.id}`} entry={entry} author={person.name} viewerId={viewer} year={2026} actions={{read:async version=>{update(d=>({...d,feedbackSeen:{...d.feedbackSeen,[entry.id]:Math.max(d.feedbackSeen[entry.id]??-1,version)}}));},load:async()=>reactions(),react:async (kind,active)=>{update(d=>{
      const all=d.reactions[entry.id]??{},others=(all[kind]??[]).filter(id=>id!==viewer);
      return {...d,feedbackVersions:{...d.feedbackVersions,[entry.id]:(d.feedbackVersions[entry.id]??0)+(active&&!(all[kind]??[]).includes(viewer)?1:0)},reactions:{...d.reactions,[entry.id]:{...all,[kind]:active?[...others,viewer]:others}}};
    });},comment:async body=>{update(d=>({...d,feedbackVersions:{...d.feedbackVersions,[entry.id]:(d.feedbackVersions[entry.id]??0)+((d.comments[entry.id]??[]).find(c=>c.userId===viewer)?.body!==body?1:0)},comments:{...d.comments,[entry.id]:[...(d.comments[entry.id]??[]).filter(c=>c.userId!==viewer),{id:(d.comments[entry.id]??[]).find(c=>c.userId===viewer)?.id??crypto.randomUUID(),userId:viewer,name:PEOPLE.find(p=>p.id===viewer)!.name,body,createdAt:testNow}]}}));},remove:async id=>{update(d=>({...d,comments:{...d.comments,[entry.id]:(d.comments[entry.id]??[]).filter(c=>c.id!==id||c.userId!==viewer)}}));}}}/>}</Modal>}
  </div>;
}
