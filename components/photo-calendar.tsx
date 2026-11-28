"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Gift, LockKeyhole, Plus, Send, SmilePlus, Pencil, Trash2, X } from "lucide-react";
import { dateLabel, isReleased, REACTION_OPTIONS } from "@/lib/advent";
import type { Entry, Reactions, ReactionKind } from "@/lib/advent";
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
export type ReactionActions={load:(before?:string)=>Promise<Reactions>;react:(kind:ReactionKind,active:boolean)=>Promise<void>;comment:(body:string)=>Promise<void>;remove:(id:string)=>Promise<void>};
export function ReceivedReactions({kinds,compact=false}:{kinds:ReactionKind[];compact?:boolean}){
  const options=REACTION_OPTIONS.filter(option=>kinds.includes(option.kind));
  if(!options.length)return null;
  return <div className={`received-reactions ${compact?"compact":""}`} aria-label="届いたリアクション">{!compact&&<h3>届いたリアクション</h3>}<div>{options.map(option=><span key={option.kind} className="received-emoji" title={option.label} aria-label={option.label}>{option.emoji}</span>)}</div></div>;
}
export function PhotoManagerGrid({entries,onView,onEdit,loading=false}:{entries:Entry[];onView:(day:number)=>void;onEdit?:(day:number)=>void;loading?:boolean}){
  return <div className="photo-manager-grid" aria-busy={loading}>{DAYS.map(day=>{
    const e=entries.find(e=>e.day===day);
    return <section className={`manage-photo ${e?"registered":""}`} key={day}>
      <h3>{dateLabel(day)}</h3>
      {e?.image?<button className="manage-photo-preview" aria-label={`${dateLabel(day)}の写真を見る`} disabled={loading} onClick={()=>onView(day)}><img src={e.image} alt={e.title} loading="lazy"/></button>:<button className="manage-photo-empty" aria-label={`${dateLabel(day)}に写真を登録`} disabled={loading||!onEdit} onClick={()=>onEdit?.(day)}><Plus size={25}/><span>登録する</span></button>}
      {e&&<div className="manage-photo-bottom"><span className="manage-photo-title">{e.title}</span>{onEdit&&<button className="manage-photo-edit" aria-label={`${dateLabel(day)}の写真を編集`} disabled={loading} onClick={()=>onEdit(day)}><Pencil size={14}/>編集</button>}</div>}
      <ReceivedReactions compact kinds={e?.receivedReactions??[]}/>
    </section>;
  })}</div>;
}
export function PhotoContent({entry,author,viewerId,year,actions,onEdit}:{entry:Entry;author:string;viewerId:string;year:number;actions:ReactionActions;onEdit?:()=>void}){
  const [data,setData]=useState<Reactions|null>(null),[text,setText]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[deleteId,setDeleteId]=useState("");
  const [pending,setPending]=useState<ReactionKind[]>([]),[pickerOpen,setPickerOpen]=useState(false),[sent,setSent]=useState(false);
  const input=useRef<HTMLTextAreaElement>(null),pendingRef=useRef(new Set<ReactionKind>()),picker=useRef<HTMLDivElement>(null);
  const isMine=entry.authorId===viewerId;
  useEffect(()=>{
    let active=true;setData(null);setText("");setError("");setPending([]);setPickerOpen(false);setSent(false);pendingRef.current.clear();
    actions.load().then(d=>{if(active)setData(d);}).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[entry.id,viewerId]);
  useEffect(()=>{if(!sent)return;const t=setTimeout(()=>setSent(false),2500);return()=>clearTimeout(t);},[sent]);
  useEffect(()=>{if(!pickerOpen)return;const close=(e:PointerEvent)=>{if(!picker.current?.contains(e.target as Node))setPickerOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setPickerOpen(false);}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",key,true);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key,true);};},[pickerOpen]);
  const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"更新に失敗しました。");}finally{setBusy(false);}};
  const react=async(kind:ReactionKind)=>{
    if(!data||pendingRef.current.has(kind)||isMine)return;
    const wasActive=data.selected.includes(kind),nextActive=!wasActive;
    pendingRef.current.add(kind);setPending([...pendingRef.current]);setError("");
    const apply=(d:Reactions,active:boolean,delta:number):Reactions=>({...d,counts:{...d.counts,[kind]:Math.max(0,d.counts[kind]+delta)},selected:active?[...d.selected.filter(k=>k!==kind),kind]:d.selected.filter(k=>k!==kind)});
    setData(d=>d?apply(d,nextActive,nextActive?1:-1):d);
    try{await actions.react(kind,nextActive);}catch(e){setData(d=>d?apply(d,wasActive,wasActive?1:-1):d);setError(e instanceof Error?e.message:"更新に失敗しました。");}
    finally{pendingRef.current.delete(kind);setPending([...pendingRef.current]);}
  };
  const saveComment=()=>run(async()=>{
    await actions.comment(text);
    const next=await actions.load();
    setData(d=>d?{...d,comments:next.comments,nextCursor:next.nextCursor}:next);
    setText("");setSent(true);input.current?.blur();
  });
  const received=REACTION_OPTIONS.filter(option=>(data?.counts[option.kind]??0)>0).map(option=>option.kind);
  return <article className="photo-content">{isMine&&onEdit&&<div className="viewer-actions"><button className="btn secondary" onClick={onEdit}><Pencil size={15}/>写真を編集</button></div>}<div className="photo-frame"><img src={entry.image} alt={entry.title}/></div><div className="photo-meta"><span>{author}</span><span>{year}年 {dateLabel(entry.day)}</span></div>{entry.description&&<p className="photo-description">{entry.description}</p>}
    <div className="reactions">{isMine?<ReceivedReactions kinds={received}/>:<div className="reaction-control" ref={picker}><div className="reaction-action-row"><button className="btn reaction-trigger" aria-expanded={pickerOpen} aria-controls="reaction-picker" disabled={!data} onClick={()=>setPickerOpen(!pickerOpen)}><SmilePlus size={19}/>リアクションする</button><div className="sent-reactions" aria-label="送ったリアクション">{REACTION_OPTIONS.filter(option=>data?.selected.includes(option.kind)).map(option=><span key={option.kind} title={option.label} aria-label={option.label}>{option.emoji}</span>)}</div></div>{pickerOpen&&<div id="reaction-picker" className="reaction-picker" role="group" aria-label="リアクションを選択">{REACTION_OPTIONS.map(option=>{
      const active=data?.selected.includes(option.kind)??false;
      return <button key={option.kind} className={`emotion-button ${active?"selected":""}`} aria-pressed={active} aria-label={`${option.label}のリアクション${active?"を取り消す":"を付ける"}`} title={option.label} disabled={!data||pending.includes(option.kind)} onClick={()=>react(option.kind)}><span className="reaction-emoji" aria-hidden="true">{option.emoji}</span></button>;
    })}</div>}</div>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {data?.nextCursor&&<button className="text-button load-comments" disabled={busy} onClick={()=>run(async()=>{const older=await actions.load(data.nextCursor!);setData(d=>d?{...d,nextCursor:older.nextCursor,comments:[...older.comments,...d.comments]}:older);})}>以前のコメントを表示</button>}
    <div className="comment-list">{data?.comments.map(c=><div className={`comment-item ${c.userId===viewerId?"is-mine":""}`} key={c.id}><div className="comment-heading"><span>{c.userId===viewerId?"自分":c.name}</span><time dateTime={new Date(c.createdAt).toISOString()}>{new Date(c.createdAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}</time>{c.userId===viewerId&&<button className="icon-btn small" aria-label="コメントを削除" disabled={busy} onClick={()=>setDeleteId(deleteId===c.id?"":c.id)}><Trash2 size={14}/></button>}</div><p>{c.body}</p>{deleteId===c.id&&<div className="delete-confirm"><span>削除しますか？</span><button type="button" disabled={busy} onClick={()=>run(async()=>{await actions.remove(c.id);setDeleteId("");const next=await actions.load();setData(d=>d?{...d,comments:next.comments,nextCursor:next.nextCursor}:next);})}>削除する</button><button type="button" onClick={()=>setDeleteId("")}>キャンセル</button></div>}</div>)}</div>
    <form className="comment-form" onSubmit={e=>{e.preventDefault();saveComment();}}><div className="comment-input-label"><label htmlFor="photo-comment">コメント</label>{sent&&<span className="comment-sent" role="status"><Check size={13}/>送信しました</span>}</div><div className="comment-composer"><textarea ref={input} id="photo-comment" required maxLength={500} rows={1} value={text} onChange={e=>setText(e.target.value)} onFocus={()=>setSent(false)} onKeyDown={e=>{if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)&&!e.nativeEvent.isComposing&&text.trim()){e.preventDefault();saveComment();}}} placeholder="コメントを追加" disabled={busy}/><button className="icon-btn comment-send" aria-label="コメントを送信" title="送信" disabled={busy||!data||!text.trim()}><Send size={19}/></button></div></form></div>
  </article>;
}
