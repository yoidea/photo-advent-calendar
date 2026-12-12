"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Gift, LockKeyhole, Plus, Send, SmilePlus, Pencil, Trash2, X, CheckCheck, PenLine } from "lucide-react";
import { dateLabel, isReleased, REACTION_OPTIONS } from "@/lib/advent";
import type { Entry, Reactions, ReactionKind } from "@/lib/advent";
import { Illustration } from "./advent-art";
import type { Drawing } from "@/lib/drawing";
import { DrawingEditor, DrawingOverlay } from "./photo-drawing";
import { OwnPhotoEditor } from "./own-photo-editor";
import type { PhotoChanges } from "./own-photo-editor";
import { calendarPlacement, calendarDayNumber, calendarDayLabel, DEFAULT_DISPLAY } from "@/lib/calendar-layout";
import type { CalendarDisplay, LunarMonthChange } from "@/lib/calendar-layout";
export const DAYS = Array.from({length:24},(_,i)=>i+1);
const COLORS=["paper","berry","pine","paper","pine","berry","pine","paper","berry","pine","paper","berry","berry","pine","paper","berry","pine","paper","paper","berry","pine","paper","berry","gold"];
const MOTIFS=["tree","gift","star","stocking","house","bell","snow","wreath"];
export function Modal({title,children,close,busy=false,wide=false,presentation="default"}:{title:string;children:React.ReactNode;close:()=>void;busy?:boolean;wide?:boolean;presentation?:"default"|"photo"|"effect"}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close();},[]);
  return <dialog ref={ref} className={`modal ${wide?"wide":""} ${presentation}-modal`} aria-labelledby="dialog-title" onCancel={e=>{e.preventDefault();if(!busy)close();}} onClick={e=>{if(e.target===e.currentTarget&&!busy)close();}}><div className="modal-body"><div className="modal-heading"><h2 className={presentation!=="default"?"sr-only":""} id="dialog-title">{title}</h2>{presentation!=="effect"&&<button className="icon-btn" aria-label="閉じる" disabled={busy} onClick={close}><X size={21}/></button>}</div>{children}</div></dialog>;
}
function CalendarBlank({change}:{change?:LunarMonthChange}) {
  return change ? <div className="day-tile calendar-month-tile" role="note" aria-label={change.description} title={change.description}><div className="day-card calendar-month-card"><span>{change.monthLabel}</span></div></div> : <span className="calendar-blank" aria-hidden="true"/>;
}
export function CalendarGrid({entries,year,now,onSelect,onOpen,days=DAYS,loading=false,display=DEFAULT_DISPLAY,timeZone="UTC"}:{timeZone?:string;display?:CalendarDisplay;entries:Entry[];year:number;now:number;onSelect:(day:number)=>void;onOpen:(entry:Entry)=>void;days?:number[];loading?:boolean}){
  const [selected,setSelected]=useState<number|null>(null),grid=useRef<HTMLDivElement>(null);
  useEffect(()=>{setSelected(null);},[entries[0]?.authorId]);
  useEffect(()=>{if(selected===null)return;const pointer=(e:PointerEvent)=>{if(!grid.current?.contains(e.target as Node))setSelected(null);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setSelected(null);};document.addEventListener("pointerdown",pointer);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",pointer);document.removeEventListener("keydown",key);};},[selected]);
  const placement=useMemo(()=>calendarPlacement(year,display,days),[year,display.view,display.scheme,days]);
  return <div className="calendar-scroll"><div ref={grid} className={`calendar-grid ${placement.columns?"is-calendar":display.view==="adaptive-small"?"is-compact":""} ${days.length===1?"single-day":""}`} style={{"--calendar-columns":placement.columns} as React.CSSProperties} aria-busy={loading}>
    {placement.headings.map(label=><span className={`calendar-column-heading ${label==="日"?"is-sunday":label==="土"?"is-saturday":""}`} key={label}>{label}</span>)}
    {placement.cells.map((day,i)=>{if(day===null)return <CalendarBlank key={`blank:${i}`} change={placement.monthChanges[i]}/>;
    const e=entries.find(e=>e.day===day), visible=!!e?.image, available=isReleased(year,day,now,timeZone), ready=!!e&&available&&!e.opened&&!e.isMine;
    const label=visible?"写真を見る":!available?"公開前":ready?"開封可能":e?"開封済み":"未登録",expanded=selected===day&&!visible;
    return <div key={day} className={`day-tile ${visible?"status-opened":ready?"status-ready":"status-locked"} ${expanded?"expanded":""}`}>
      <button className={`day-card ${COLORS[day-1]} pattern-${(day-1)%4} ${visible?"has-photo":""} ${ready?"ready":""}`} onClick={()=>visible?onSelect(day):setSelected(expanded?null:day)} disabled={loading} aria-label={`${calendarDayLabel(year,display,day)}、${label}`} aria-expanded={visible?undefined:expanded} aria-controls={expanded?`day-actions-${day}`:undefined}>
        {visible&&<><img className="day-photo" src={e.image} alt={e.title} loading="lazy"/><DrawingOverlay drawing={e.drawing} thumbnail/><DrawingOverlay drawing={e.recipientDrawing} thumbnail/></>}<span className="card-border"/><div className="day-top"><span className="day-number">{String(calendarDayNumber(year,display,day)).padStart(2,"0")}</span>{visible?<Check size={15}/>:ready?<Gift size={16}/>:<LockKeyhole size={14}/>}</div>
        {!visible&&<Illustration type={day===24?"gift":MOTIFS[(Math.max(day,1)-1)%8]} className="day-illustration"/>}<div className="day-bottom">{visible?<span className="photo-caption">{e.title}</span>:null}</div>
      </button>
      {expanded&&<div className="day-inline-panel" id={`day-actions-${day}`}>{ready&&e?<button className="inline-open" disabled={loading} onClick={()=>{setSelected(null);onOpen(e);}}><Gift size={18}/>開封</button>:<LockKeyhole className="locked-day-icon" size={30} aria-label={!available?`${dateLabel(day)} 0:00 公開`:"写真は未登録です"}/ >}</div>}
    </div>;
  })}</div></div>;
}
export function OpeningAnimation(){
  return <div className="unwrapping" role="status" aria-label="開封中"><div className="gift-unwrapping"><Illustration type="gift"/></div>{Array.from({length:22},(_,i)=><i key={i} style={{"--x":`${Math.cos(i)*160}px`,"--y":`${Math.sin(i)*140}px`,"--r":`${i*33}deg`,animationDelay:`${i%4*.1}s`} as React.CSSProperties}/>)}</div>;
}
export type ReactionActions={load:(before?:string)=>Promise<Reactions>;react:(kind:ReactionKind,active:boolean)=>Promise<void>;comment:(body:string)=>Promise<void>;remove:(id:string)=>Promise<void>;read?:(version:number)=>Promise<void>;draw?:(drawing:Drawing|null,photoVersion:string)=>Promise<void>};
export function ReceivedReactions({kinds,compact=false,overlay=false}:{kinds:ReactionKind[];compact?:boolean;overlay?:boolean}){
  const options=REACTION_OPTIONS.filter(option=>kinds.includes(option.kind));
  if(!options.length)return null;
  return <div className={`received-reactions ${compact?"compact":""} ${overlay?"reaction-overlay":""}`} aria-label="届いたリアクション">{!compact&&!overlay&&<h3>届いたリアクション</h3>}<div>{options.map((option,i)=><span key={option.kind} className="received-emoji" style={{"--reaction-delay":`${i*80}ms`} as React.CSSProperties} title={option.label} aria-label={option.label}>{option.emoji}</span>)}</div></div>;
}
export function UnreadFeedbackBadge(){
  return <span className="unread-feedback-badge" role="img" aria-label="未確認のコメント・リアクション・落書き" title="未確認のコメント・リアクション・落書き"/>;
}
export function PhotoManagerGrid({entries,onView,onEdit,loading=false,year,display=DEFAULT_DISPLAY}:{year:number;display?:CalendarDisplay;entries:Entry[];onView:(day:number)=>void;onEdit?:(day:number)=>void;loading?:boolean}){
  const placement=useMemo(()=>calendarPlacement(year,display,DAYS),[year,display.view,display.scheme]);
  return <div className="calendar-scroll"><div className={`calendar-grid own-photo-grid ${placement.columns?"is-calendar":display.view==="adaptive-small"?"is-compact":""}`} style={{"--calendar-columns":placement.columns} as React.CSSProperties} aria-busy={loading}>
    {placement.headings.map(label=><span className={`calendar-column-heading ${label==="日"?"is-sunday":label==="土"?"is-saturday":""}`} key={label}>{label}</span>)}
    {placement.cells.map((day,i)=>{if(day===null)return <CalendarBlank key={`blank:${i}`} change={placement.monthChanges[i]}/>;
    const e=entries.find(e=>e.day===day);
    return <div className={`day-tile own-photo-tile ${e?.image?"registered":""}`} key={day}>
      <button className={`day-card own-photo-card ${e?.image?"has-photo":""}`} aria-label={e?.image?`${calendarDayLabel(year,display,day)}の写真を見る`:`${calendarDayLabel(year,display,day)}に写真を登録`} disabled={loading||(!e?.image&&!onEdit)} onClick={()=>e?.image?onView(day):onEdit?.(day)}>
        {e?.image&&<><img className="day-photo" src={e.image} alt={e.title} loading="lazy"/><DrawingOverlay drawing={e.drawing} thumbnail/><DrawingOverlay drawing={e.recipientDrawing} thumbnail/></>}
        <div className="day-top"><span className="day-number">{String(calendarDayNumber(year,display,day)).padStart(2,"0")}</span></div>
        {!e?.image&&<Plus className="own-photo-add" size={26}/>}
        <div className="day-bottom">{e?.image?<span className="photo-caption">{e.title}</span>:null}</div>
        {e?.image&&e.unreadFeedback&&<UnreadFeedbackBadge/>}
        {e?.image&&e.partnerOpened&&<span className="own-opening-icon"><OpeningStatus opened={!!e.partnerOpened} compact/></span>}
        {e?.image&&<ReceivedReactions compact overlay kinds={(e.receivedReactions??[]).slice(0,3)}/>}
      </button>
    </div>;
  })}</div></div>;
}
export function OpeningStatus({opened,compact=false}:{opened:boolean;compact?:boolean}){
  if(!opened)return null;
  return <span className={`opening-status is-opened ${compact?"is-compact":""}`} aria-label="相手が開封済み" title="相手が開封済み"><CheckCheck size={compact?18:21} strokeWidth={1.7} aria-hidden="true"/></span>;
}
export function PhotoContent({entry,author,viewerId,year,actions,onSave}:{entry:Entry;author:string;viewerId:string;year:number;actions:ReactionActions;onSave?:(changes:PhotoChanges)=>Promise<void>}){
  const [data,setData]=useState<Reactions|null>(null),[text,setText]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[deleteId,setDeleteId]=useState("");
  const [pending,setPending]=useState<ReactionKind[]>([]),[pickerOpen,setPickerOpen]=useState(false),[sent,setSent]=useState(false),[editingComment,setEditingComment]=useState(false);
  const input=useRef<HTMLTextAreaElement>(null),pendingRef=useRef(new Set<ReactionKind>()),picker=useRef<HTMLDivElement>(null),reactionTrigger=useRef<HTMLButtonElement>(null);
  const [drawingSession,setDrawingSession]=useState<{src:string;version:string;drawing:Drawing|null;background:Drawing|null}|null>(null);
  const [bursts,setBursts]=useState<{id:number;kind:ReactionKind;delay?:number;x?:number}[]>([]),burstId=useRef(0);
  const isMine=entry.authorId===viewerId,readVersion=useRef(-1);
  useEffect(()=>{
    let active=true;readVersion.current=-1;setData(null);setText("");setError("");setPending([]);setPickerOpen(false);setSent(false);setEditingComment(false);setBursts([]);setDrawingSession(null);pendingRef.current.clear();
    actions.load().then(d=>{if(active){setData(d);if(isMine)setBursts(REACTION_OPTIONS.filter(o=>d.counts[o.kind]>0).map((o,i)=>({id:++burstId.current,kind:o.kind,delay:i*.09,x:25+(i*11)%55})));}}).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[entry.id,viewerId]);
  useEffect(()=>{
    if(!isMine||data?.feedbackVersion===undefined||!actions.read)return;
    const version=data.feedbackVersion,read=actions.read;
    const acknowledge=()=>{
      if(document.visibilityState==="hidden"||readVersion.current>=version)return;
      readVersion.current=version;
      void read(version).catch(()=>{readVersion.current=-1;setError("確認状態を保存できませんでした。写真を開き直してください。");});
    };
    acknowledge();document.addEventListener("visibilitychange",acknowledge);
    return()=>document.removeEventListener("visibilitychange",acknowledge);
  },[entry.id,viewerId,isMine,data?.feedbackVersion]);
  useEffect(()=>{if(!sent)return;const t=setTimeout(()=>setSent(false),2500);return()=>clearTimeout(t);},[sent]);
  useEffect(()=>{if(!pickerOpen)return;const close=(e:PointerEvent)=>{if(!picker.current?.contains(e.target as Node))setPickerOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setPickerOpen(false);}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",key,true);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key,true);};},[pickerOpen]);
  const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"更新に失敗しました。");}finally{setBusy(false);}};
  const react=async(kind:ReactionKind)=>{
    if(!data||pendingRef.current.has(kind)||isMine)return;
    setPickerOpen(false);reactionTrigger.current?.focus();
    const wasActive=data.selected.includes(kind),nextActive=!wasActive;
    if(nextActive)setBursts(b=>[...b,{id:++burstId.current,kind}]);
    pendingRef.current.add(kind);setPending([...pendingRef.current]);setError("");
    const apply=(d:Reactions,active:boolean,delta:number):Reactions=>({...d,counts:{...d.counts,[kind]:Math.max(0,d.counts[kind]+delta)},selected:active?[...d.selected.filter(k=>k!==kind),kind]:d.selected.filter(k=>k!==kind)});
    setData(d=>d?apply(d,nextActive,nextActive?1:-1):d);
    try{await actions.react(kind,nextActive);}catch(e){setData(d=>d?apply(d,wasActive,wasActive?1:-1):d);setError(e instanceof Error?e.message:"更新に失敗しました。");}
    finally{pendingRef.current.delete(kind);setPending([...pendingRef.current]);}
  };
  useEffect(()=>{if(editingComment)input.current?.focus();},[editingComment]);
  const saveComment=()=>run(async()=>{
    await actions.comment(text);
    const next=await actions.load();
    setData(d=>d?{...d,comments:next.comments,nextCursor:next.nextCursor}:next);
    setText("");setSent(true);setEditingComment(false);input.current?.blur();
  });
  const receivedDrawing=isMine&&data?.recipientDrawing!==undefined&&(data.feedbackVersion??0)>=(entry.feedbackVersion??0)?data.recipientDrawing:entry.recipientDrawing;
  const received=REACTION_OPTIONS.filter(option=>(data?.counts[option.kind]??0)>0).map(option=>option.kind);
  const myComment=data?.comments.find(c=>c.userId===viewerId);
  const burstEffects=<div className="reaction-bursts" aria-hidden="true">{bursts.map(b=><span className="reaction-burst" style={{"--burst-x":`${b.x??50}%`,animationDelay:`${b.delay??0}s`} as React.CSSProperties} key={b.id} onAnimationEnd={()=>setBursts(items=>items.filter(item=>item.id!==b.id))}>{REACTION_OPTIONS.find(o=>o.kind===b.kind)?.emoji}</span>)}</div>;
  return <article className="photo-content">
    {drawingSession?<DrawingEditor src={drawingSession.src} drawing={drawingSession.drawing} backgroundDrawing={drawingSession.background} busy={busy} doneLabel="保存" externalError={error} onCancel={()=>{setDrawingSession(null);setError("");}} onDone={next=>{void run(async()=>{await actions.draw!(next,drawingSession.version);setDrawingSession(null);setSent(true);});}}/>:isMine&&onSave?<OwnPhotoEditor entry={{...entry,recipientDrawing:receivedDrawing}} onSave={onSave} status={<OpeningStatus opened={!!entry.partnerOpened}/>} effects={burstEffects}/>:<div className="photo-frame partner-photo-frame"><img src={entry.image} alt={entry.title}/><DrawingOverlay drawing={entry.drawing}/><DrawingOverlay drawing={entry.recipientDrawing}/><span className="photo-date">{dateLabel(entry.day)}</span><div className="photo-overlay-title"><h2>{entry.title}</h2></div>{burstEffects}{!isMine&&actions.draw&&<button type="button" className="btn photo-draw" disabled={busy||!entry.photoVersion} onClick={()=>{setError("");setPickerOpen(false);setDrawingSession({src:entry.image!,version:entry.photoVersion!,drawing:entry.recipientDrawing??null,background:entry.drawing??null});}}><PenLine size={16}/>落書き</button>}{isMine&&<ReceivedReactions overlay kinds={data?received:entry.receivedReactions??[]}/>}</div>}
    <div className="photo-content-body">
      <div className="reactions">
        {isMine&&<ReceivedReactions compact kinds={data?received:entry.receivedReactions??[]}/>}
        {!isMine&&entry.description&&<div className="comment-item author-description"><p>{entry.description}</p></div>}
        {error&&<p className="form-error" role="alert">{error}</p>}
        {data?.nextCursor&&<button className="text-button load-comments" disabled={busy} onClick={()=>run(async()=>{const older=await actions.load(data.nextCursor!);setData(d=>d?{...d,nextCursor:older.nextCursor,comments:[...older.comments,...d.comments]}:older);})}>以前のコメントを表示</button>}
        <div className="comment-list">{data?.comments.map(c=><div className={`comment-item ${c.userId===viewerId?"is-mine":""}`} key={c.id}><div className="message-row"><p>{c.body}</p>{c.userId===viewerId&&!isMine&&<button className="icon-btn small message-edit" aria-label="コメントを編集" disabled={busy} onClick={()=>{setText(c.body);setEditingComment(true);setSent(false);}}><Pencil size={14}/></button>}{c.userId===viewerId&&<button className="icon-btn small message-delete" aria-label="コメントを削除" disabled={busy} onClick={()=>setDeleteId(deleteId===c.id?"":c.id)}><Trash2 size={14}/></button>}</div>{deleteId===c.id&&<div className="delete-confirm"><span>削除しますか？</span><button type="button" disabled={busy} onClick={()=>run(async()=>{await actions.remove(c.id);setDeleteId("");setEditingComment(false);setText("");const next=await actions.load();setData(d=>d?{...d,comments:next.comments,nextCursor:next.nextCursor}:next);})}>削除する</button><button type="button" onClick={()=>setDeleteId("")}>キャンセル</button></div>}</div>)}</div>
        {sent&&<span className="comment-sent" role="status"><Check size={13}/>保存しました</span>}
        {!isMine&&<div className="comment-actions-row">{(!myComment||editingComment)&&<form className="comment-form" onSubmit={e=>{e.preventDefault();saveComment();}}><div className="comment-composer"><textarea ref={input} id="photo-comment" aria-label="コメント" required maxLength={500} rows={1} value={text} onChange={e=>setText(e.target.value)} onFocus={()=>setSent(false)} onKeyDown={e=>{if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)&&!e.nativeEvent.isComposing&&text.trim()){e.preventDefault();saveComment();}}} placeholder={editingComment?"コメントを編集":"コメントを追加"} disabled={busy}/><button className="icon-btn comment-send" aria-label={editingComment?"コメントを保存":"コメントを送信"} title={editingComment?"保存":"送信"} disabled={busy||!data||!text.trim()}><Send size={19}/></button></div>{editingComment&&<button type="button" className="text-button comment-edit-cancel" onClick={()=>{setEditingComment(false);setText("");}}>キャンセル</button>}</form>}<div className="reaction-control" ref={picker}><div className="reaction-action-row"><button ref={reactionTrigger} className="icon-btn reaction-trigger" aria-label="リアクションする" title="リアクションする" aria-expanded={pickerOpen} aria-controls="reaction-picker" disabled={!data} onClick={()=>setPickerOpen(!pickerOpen)}><SmilePlus size={25}/></button></div>{pickerOpen&&<div id="reaction-picker" className="reaction-picker" role="group" aria-label="リアクションを選択">{REACTION_OPTIONS.map(option=>{
          const active=data?.selected.includes(option.kind)??false;
          return <button key={option.kind} className={`emotion-button ${active?"selected":""}`} aria-pressed={active} aria-label={`${option.label}のリアクション${active?"を取り消す":"を付ける"}`} title={option.label} disabled={!data||pending.includes(option.kind)} onClick={()=>react(option.kind)}><span className="reaction-emoji" aria-hidden="true">{option.emoji}</span></button>;
        })}</div>}</div></div>}
      </div>
    </div>
  </article>;
}

export function CalendarLegend(){
  return <div className="footer-legend" role="group" aria-label="凡例"><span><i className="status-locked"><LockKeyhole size={13}/></i>公開前</span><span><i className="status-ready"><Gift size={14}/></i>開封可能</span><span><i className="status-opened"><Check size={14}/></i>開封済み</span><span><CheckCheck size={18} strokeWidth={1.7} aria-hidden="true"/>相手が開封済み</span><span><span className="unread-feedback-badge" aria-hidden="true"/>未確認の反応</span></div>;
}
export function CalendarGuide(){
  return <div className="calendar-guide"><ol><li>「自分の写真」で12月1〜24日の写真を登録・編集します。「落書き」で白い線を描けます。完了後に保存すると相手にも共有されます。</li><li>相手の写真は各日0:00（お使いの端末の時間）に開封可能になります。開封するまで内容は表示されません。開封済みの写真は、タイムゾーンが変わっても引き続き見られます。開封後は相手の写真にも落書きできます。2人の線は重なって表示され、編集できるのは自分の線だけです。</li><li>写真のスマイルアイコンからリアクションを選べます。コメントは写真ごとに1つ。送信後も編集できます。</li><li>届いたリアクション・コメントは「自分の写真」で確認できます。二重チェックは相手が開封した印です。赤いバッジは未確認のコメント・リアクション・落書きで、写真を開くと消えます。</li></ol><p>写真は招待した2人だけで共有します。</p></div>;
}
