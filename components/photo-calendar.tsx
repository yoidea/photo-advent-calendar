"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Gift, Heart, LockKeyhole, MessageCircle, Plus, Send, Trash2, X } from "lucide-react";
import { dateLabel, isReleased } from "@/lib/advent";
import type { Entry, Reactions } from "@/lib/advent";
import { Illustration } from "./advent-art";
export const DAYS = Array.from({length:24},(_,i)=>i+1);
const COLORS=["paper","berry","pine","paper","pine","berry","pine","paper","berry","pine","paper","berry","berry","pine","paper","berry","pine","paper","paper","berry","pine","paper","berry","gold"];
const MOTIFS=["tree","gift","star","stocking","house","bell","snow","wreath"];
export function Modal({title,children,close,busy=false,wide=false}:{title:string;children:React.ReactNode;close:()=>void;busy?:boolean;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close();},[]);
  return <dialog ref={ref} className={`modal ${wide?"wide":""}`} aria-labelledby="dialog-title" onCancel={e=>{e.preventDefault();if(!busy)close();}} onClick={e=>{if(e.target===e.currentTarget&&!busy)close();}}><div className="modal-body"><div className="modal-heading"><h2 id="dialog-title">{title}</h2><button className="icon-btn" aria-label="閉じる" disabled={busy} onClick={close}><X size={21}/></button></div>{children}</div></dialog>;
}
export function CalendarGrid({entries,year,now,editable=false,onSelect,days=DAYS,loading=false}:{entries:Entry[];year:number;now:number;editable?:boolean;onSelect:(day:number)=>void;days?:number[];loading?:boolean}){
  return <div className={`calendar-grid ${days.length===1?"single-day":""}`} aria-busy={loading}>{days.map((day,i)=>{
    const e=entries.find(e=>e.day===day), visible=!!e?.image, available=isReleased(year,day,now), ready=!!e&&available&&!e.opened&&!e.isMine;
    const label=editable?e?"編集する":"登録する":visible?"写真を見る":!available?"公開前":ready?"開封する":e?"開封済み":"未登録";
    return <button key={day} className={`day-card ${COLORS[day-1]} pattern-${i%4} ${visible?"has-photo":""} ${ready?"ready":""}`} onClick={()=>onSelect(day)} disabled={loading} aria-label={`${dateLabel(day)}、${label}`}>
      {visible&&<img className="day-photo" src={e.image} alt={e.title} loading="lazy"/>}<span className="card-border"/><div className="day-top"><span className="day-number">{String(day).padStart(2,"0")}</span>{visible?<Check size={15}/>:editable?<Plus size={16}/>:ready?<Gift size={16}/>:<LockKeyhole size={14}/>}</div>
      {!visible&&<Illustration type={day===24?"gift":MOTIFS[(Math.max(day,1)-1)%8]} className="day-illustration"/>}<div className="day-bottom">{visible?<><span className="photo-caption">{e.title}</span>{editable&&<span className="photo-action">編集</span>}</>:label}</div>
    </button>;
  })}</div>;
}
export function OpeningAnimation(){
  return <div className="unwrapping" role="status" aria-label="開封中"><div className="gift-unwrapping"><Illustration type="gift"/></div>{Array.from({length:22},(_,i)=><i key={i} style={{"--x":`${Math.cos(i)*160}px`,"--y":`${Math.sin(i)*140}px`,"--r":`${i*33}deg`,animationDelay:`${i%4*.1}s`} as React.CSSProperties}/>)}</div>;
}
export type ReactionActions={load:(before?:string)=>Promise<Reactions>;heart:(liked:boolean)=>Promise<void>;comment:(body:string)=>Promise<void>;remove:(id:string)=>Promise<void>};
export function PhotoContent({entry,author,viewerId,year,actions}:{entry:Entry;author:string;viewerId:string;year:number;actions:ReactionActions}){
  const [data,setData]=useState<Reactions|null>(null),[text,setText]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[deleteId,setDeleteId]=useState("");
  useEffect(()=>{let active=true;setData(null);setText("");setError("");actions.load().then(d=>{if(active)setData(d);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[entry.id,viewerId]);
  const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"更新に失敗しました。");}finally{setBusy(false);}};
  const refresh=async()=>setData(await actions.load());
  return <article className="photo-content"><div className="photo-frame"><img src={entry.image} alt={entry.title}/></div><div className="photo-meta"><span>{author}</span><span>{year}年 {dateLabel(entry.day)}</span></div>{entry.description&&<p className="photo-description">{entry.description}</p>}
    <div className="reactions"><div className="reaction-toolbar"><button className={`heart-button ${data?.liked?"liked":""}`} aria-pressed={data?.liked??false} aria-label={data?.liked?"ハートを取り消す":"ハートを付ける"} disabled={busy||!data||entry.authorId===viewerId} onClick={()=>run(async()=>{await actions.heart(!data!.liked);await refresh();})}><Heart size={21} fill={data?.liked?"currentColor":"none"}/><span>{data?.heartCount??0}</span></button><span className="comment-label"><MessageCircle size={18}/>コメント</span></div>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {data?.nextCursor&&<button className="text-button load-comments" disabled={busy} onClick={()=>run(async()=>{const older=await actions.load(data.nextCursor!);setData({...older,comments:[...older.comments,...data.comments]});})}>以前のコメントを表示</button>}
    <div className="comment-list">{data?.comments.map(c=><div className="comment-item" key={c.id}><div className="comment-heading"><span>{c.name}</span><time dateTime={new Date(c.createdAt).toISOString()}>{new Date(c.createdAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}</time>{c.userId===viewerId&&<button className="icon-btn small" aria-label="コメントを削除" disabled={busy} onClick={()=>setDeleteId(deleteId===c.id?"":c.id)}><Trash2 size={14}/></button>}</div><p>{c.body}</p>{deleteId===c.id&&<div className="delete-confirm"><span>削除しますか？</span><button disabled={busy} onClick={()=>run(async()=>{await actions.remove(c.id);setDeleteId("");await refresh();})}>削除する</button><button onClick={()=>setDeleteId("")}>キャンセル</button></div>}</div>)}</div>
    <form className="comment-form" onSubmit={e=>{e.preventDefault();run(async()=>{await actions.comment(text);setText("");await refresh();});}}><label htmlFor="photo-comment">コメントを入力</label><textarea id="photo-comment" required maxLength={500} rows={2} value={text} onChange={e=>setText(e.target.value)} placeholder="コメント" disabled={busy}/><button className="btn primary" disabled={busy||!data||!text.trim()}><Send size={15}/>投稿する</button></form></div>
  </article>;
}
