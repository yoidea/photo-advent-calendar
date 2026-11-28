"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Camera, Check, ChevronDown, Copy, ImagePlus, LoaderCircle, Mail, Plus, Settings, Trash2, Users } from "lucide-react";
import { dateLabel } from "@/lib/advent";
import type { Entry, State } from "@/lib/advent";
import { api } from "@/lib/client";
import { Illustration } from "@/components/advent-art";
import { CalendarGrid, Modal, OpeningAnimation, PhotoContent, PhotoManagerGrid, ReceivedReactions, CalendarGuide, CalendarLegend, UnreadFeedbackBadge } from "@/components/photo-calendar";

type Dialog="create"|"members"|"manage"|"join"|"edit"|"photo"|"guide"|"calendars"|"deleteCalendar"|null;
export default function AdventApp({mode="calendar"}:{mode?:"calendar"|"register"}){
  const [state,setState]=useState<State|null>(null),[loading,setLoading]=useState(true),[signedOut,setSignedOut]=useState(false),[error,setError]=useState("");
  const [dialog,setDialog]=useState<Dialog>(null),[busy,setBusy]=useState(false),[toast,setToast]=useState("");
  const [day,setDay]=useState(1),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[photo,setPhoto]=useState<File|null>(null),[preview,setPreview]=useState("");
  const [memory,setMemory]=useState<Entry|null>(null),[opening,setOpening]=useState(false),[confirmDelete,setConfirmDelete]=useState(false);
  const [nickname,setNickname]=useState(""),[email,setEmail]=useState(""),[inviteUrl,setInviteUrl]=useState(""),[inviteToken,setInviteToken]=useState("");
  const [calendarName,setCalendarName]=useState("");
  const [deleteTarget,setDeleteTarget]=useState<{id:string;name:string}|null>(null),[confirmationName,setConfirmationName]=useState(""),[deletionAcknowledged,setDeletionAcknowledged]=useState(false);
  const [now,setNow]=useState(Date.now());
  const offset=useRef(0), started=useRef(false), lastCal=useRef<string|undefined>(undefined), fileInput=useRef<HTMLInputElement>(null);
  const cal=state?.calendar, year=cal?.year??2026, isOwner=!!state&&cal?.ownerId===state.user.id;
  const own=state?.entries.filter(e=>e.isMine)??[], selectedId=mode==="register"?state?.user.id:state?.members.find(m=>m.id!==state.user.id)?.id;
  const partner=state?.members.find(m=>m.id!==state.user.id),pendingInvite=state?.invitations.find(i=>!i.used&&!i.revoked&&i.expiresAt>now);
  const entries=state?.entries.filter(e=>e.authorId===selectedId)??[];
  const link=(path:string)=>`${path}${cal?`?calendar=${encodeURIComponent(cal.id)}`:""}`;
  const load=useCallback(async(id?:string)=>{
    let next:State;
    try{next=await api<State>(`state${id?`?calendar=${encodeURIComponent(id)}`:""}`);}catch(error){if(id&&(error as {status?:number}).status===404)next=await api<State>("state");else throw error;}
    if(lastCal.current!==next.calendar?.id){if(lastCal.current)setDialog(null);setInviteUrl("");setEmail("");setMemory(null);}
    const currentUrl=new URL(location.href);if(next.calendar)currentUrl.searchParams.set("calendar",next.calendar.id);else currentUrl.searchParams.delete("calendar");history.replaceState(null,"",currentUrl.pathname+currentUrl.search+currentUrl.hash);
    offset.current=next.serverNow-Date.now();setNow(next.serverNow);setState(next);lastCal.current=next.calendar?.id;setSignedOut(false);
    return next;
  },[]);
  useEffect(()=>{
    if(started.current)return;started.current=true;
    const q=new URLSearchParams(location.search),token=q.get("invite");
    if(token){setInviteToken(token);setDialog("join");history.replaceState(null,"",location.pathname);}
    load(q.get("calendar")||undefined).catch(e=>{if(e.status===401)setSignedOut(true);else setError(e.message);}).finally(()=>setLoading(false));
  },[load]);
  useEffect(()=>{if(!state)return;const tick=setInterval(()=>setNow(Date.now()+offset.current),1000);const refresh=()=>{if(document.visibilityState==="visible")load(lastCal.current).catch(()=>{});};const poll=setInterval(refresh,60000);document.addEventListener("visibilitychange",refresh);return()=>{clearInterval(tick);clearInterval(poll);document.removeEventListener("visibilitychange",refresh);};},[!!state,load]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),3500);return()=>clearTimeout(t);},[toast]);
  useEffect(()=>{if(!preview.startsWith("blob:"))return;return()=>URL.revokeObjectURL(preview);},[preview]);
  const close=()=>{if(!busy){setDialog(null);setError("");setConfirmDelete(false);}};
  const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"処理に失敗しました。");}finally{setBusy(false);}};
  const signIn=`/signin-with-chatgpt?return_to=${encodeURIComponent(inviteToken?`/?invite=${inviteToken}`:locationPath(mode))}`;
  const needCal=(next:Dialog)=>{
    setError("");
    if(!state){if(signedOut)location.href=signIn;return;}
    if(!cal){setNickname("");setDialog("create");}else setDialog(next);
  };
  const edit=(d:number)=>{
    if(!cal){needCal("edit");return;}
    const e=own.find(e=>e.day===d);if(e?.image){setMemory(e);setDialog("photo");return;}setDay(d);setTitle(e?.title??"");setDescription(e?.description??"");setPhoto(null);setPreview(e?.image??"");setConfirmDelete(false);setError("");setDialog("edit");
  };
  const selectDay=(d:number)=>{
    if(mode==="register"&&!own.some(e=>e.day===d)){edit(d);return;}
    setDay(d);setError("");
    const e=entries.find(e=>e.day===d);
    if(e?.image){setMemory(e);setDialog("photo");}
  };
  const pickPhoto=async(file?:File)=>{
    if(!file)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setError("JPEG・PNG・WebPの写真を選んでください。");return;}
    if(file.size>20*1024*1024){setError("20MB以下の写真を選んでください。");return;}
    setBusy(true);setError("");
    try{const bitmap=await createImageBitmap(file),scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);const ctx=canvas.getContext("2d")!;ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error()),"image/jpeg",.9));setPhoto(new File([blob],"memory.jpg",{type:"image/jpeg"}));setPreview(URL.createObjectURL(blob));}catch{setError("写真を読み込めませんでした。");}finally{setBusy(false);}
  };
  const openPhoto=(entry:Entry)=>run(async()=>{
    setOpening(true);setMemory(null);setDialog("photo");const start=Date.now();
    try{const revealed=await api<Entry>(`entries/${entry.id}/open`,"POST",{});await new Promise(r=>setTimeout(r,Math.max(0,1100-(Date.now()-start))));setMemory(revealed);setState(s=>s?{...s,entries:s.entries.map(e=>e.id===revealed.id?revealed:e)}:s);}catch(e){setDialog(null);throw e;}finally{setOpening(false);}
  });
  const save=(event:React.FormEvent)=>{event.preventDefault();run(async()=>{
    if(!cal)return;const form=new FormData();form.set("calendarId",cal.id);form.set("day",String(day));form.set("title",title);form.set("description",description);if(photo)form.set("photo",photo);
    await api("entries","POST",form);await load(cal.id);setDialog(null);setToast("写真を保存しました。");
  });};
  const personName=(id:string)=>state?.members.find(m=>m.id===id)?.name??"参加者";
  const create=()=>{setNickname("");setError("");setDialog("create");};
  const manage=()=>{setError("");setNickname(state?.members.find(m=>m.id===state.user.id)?.name??"");setCalendarName(cal?.name??"");setDialog("manage");};
  const calendars=()=>{if(!state){if(signedOut)location.href=signIn;return;}setError("");setDialog("calendars");};
  return <div className={`app-shell ${mode==="register"?"register-mode":""}`}>
    <header className="site-header"><button className="brand calendar-menu-trigger" aria-label="カレンダーを切り替える" aria-haspopup="dialog" disabled={loading} onClick={calendars}><Illustration type="tree"/><span className="header-calendar-name">{cal?.name??"カレンダーを選択"}</span><ChevronDown className="calendar-menu-chevron"/></button><nav aria-label="メインメニュー"><a className={mode==="calendar"?"active":""} href={link("/")}><CalendarDays size={16}/>カレンダー</a><a className={mode==="register"?"active":""} href={link("/register")}><Camera size={16}/>自分の写真{own.some(e=>e.unreadFeedback)&&<UnreadFeedbackBadge/>}</a><a href={link("/test")}>開封テスト</a></nav><button className="icon-btn header-settings" aria-label="設定" title="設定" onClick={manage}><Settings size={20}/></button><button className="btn gold-btn" disabled={loading} onClick={()=>needCal("members")}>{partner?<Users size={16}/>:<Mail size={16}/ >}{partner?"共有相手":"相手を招待"}</button></header>
    <main className="workspace">
      {error&&!dialog&&<div className="error-banner" role="alert">{error}<button onClick={()=>run(async()=>{await load(lastCal.current);})}>再読み込み</button></div>}
      {signedOut&&<div className="empty-banner"><a className="btn gold-btn" href={signIn} target="_top">ChatGPTでログイン</a></div>}
      {!loading&&state&&!cal&&<div className="empty-banner"><span>カレンダーがありません</span><button className="btn gold-btn" onClick={create}><Plus size={16}/>カレンダーを作成</button></div>}
      {loading&&<div className="calendar-loading" role="status" aria-label="読み込み中"><LoaderCircle className="spin" size={24}/></div>}
      {!loading&&cal&&<>
        {mode==="register"?<><div className="page-heading"><div><h1>自分の写真</h1><div className="heading-meta"><span>{own.length} / 24枚 登録済み</span></div></div></div><div className="section-heading"><h3>12月</h3></div><PhotoManagerGrid entries={own} onView={selectDay} onEdit={edit}/></>:partner?<><div className="section-heading"><h3>12月</h3><span>{partner.name}のカレンダー</span></div><CalendarGrid entries={entries} year={year} now={now} onSelect={selectDay} onOpen={openPhoto} loading={busy}/></>:<section className="invite-welcome"><Illustration type="gift"/><h1>{pendingInvite?"相手の参加を待っています":"相手を招待しましょう"}</h1>{pendingInvite?<><p className="pending-invite-email">{pendingInvite.email}</p><p>招待リンクを共有し、相手の参加を待ちましょう。</p></>:<button className="btn gold-btn invite-welcome-action" onClick={()=>needCal("members")}><Mail size={16}/>相手を招待</button>}<a className="text-button" href={link("/register")}>自分の写真を準備する</a></section>}
      </>}

    </main>
    <footer><CalendarLegend/><div className="footer-links"><button onClick={manage}>設定</button><button onClick={()=>{setError("");setDialog("guide");}}>使い方</button></div></footer>
    {toast&&<div className="toast" role="status"><Check size={17}/>{toast}</div>}
    {dialog&&<Modal title={dialog==="create"?"カレンダーを作成":dialog==="members"?(partner?"共有相手":"相手を招待"):dialog==="calendars"?"カレンダー":dialog==="deleteCalendar"?"カレンダーを削除":dialog==="manage"?"設定":dialog==="guide"?"使い方":dialog==="join"?"カレンダーに参加":dialog==="edit"?`${dateLabel(day)}の写真`:opening?"開封中":memory?.title??"写真"} close={close} busy={busy} wide={dialog==="photo"} presentation={dialog==="photo"?(opening?"effect":"photo"):"default"}>
      {dialog==="guide"&&<CalendarGuide/>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      {dialog==="create"&&<form onSubmit={e=>{e.preventDefault();run(async()=>{const r=await api<{id:string}>("groups","POST",{nickname});await load(r.id);setDialog(null);setToast("カレンダーを作成しました。");});}}><label className="field-label">名前・ニックネーム<input required maxLength={24} value={nickname} onChange={e=>setNickname(e.target.value)} autoComplete="nickname"/></label><button className="btn primary full" disabled={busy}><Plus size={16}/>作成する</button></form>}
      {dialog==="members"&&<><div className="member-list">{state?.members.map(m=><div key={m.id}><span className="mini-avatar">{m.name.slice(0,1).toUpperCase()}</span><span>{m.name}{m.id===state.user.id&&"（自分）"}</span><small>{m.role==="owner"?"主催者":"参加者"}</small></div>)}</div>{isOwner&&(state?.members.length??0)<2&&<><form onSubmit={e=>{e.preventDefault();run(async()=>{const r=await api<{url:string}>("invitations","POST",{groupId:cal?.groupId,email});setInviteUrl(r.url);await load(cal?.id);});}}><label className="field-label">招待先のメールアドレス<input type="email" required maxLength={254} value={email} onChange={e=>{setEmail(e.target.value);setInviteUrl("");}} placeholder="friend@example.com"/></label><button className="btn primary full" disabled={busy}><Mail size={16}/>招待リンクを作成</button></form>{inviteUrl&&<div className="invite-result"><label className="field-label">招待リンク<input readOnly aria-label="招待リンク" value={inviteUrl} onFocus={e=>e.target.select()}/></label><div className="button-row"><button className="btn secondary" onClick={async()=>{try{await navigator.clipboard.writeText(inviteUrl);setToast("コピーしました。");}catch{setError("リンクを選択してコピーしてください。");}}}><Copy size={16}/>コピー</button><a className="btn secondary" href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("写真アドベントカレンダーへの招待")}&body=${encodeURIComponent(`${cal?.name}\n${email}のChatGPTアカウントでログインしてください。\n${inviteUrl}`)}`}><Mail size={16}/>メールで共有</a></div></div>}<p className="field-hint">招待先と同じメールアドレスでログイン。有効期限7日間。</p><div className="invitation-history">{state?.invitations.map(i=><div key={i.id}><span>{i.email}<small>{i.revoked?"取消済み":i.used?"参加済み":i.expiresAt<=now?"期限切れ":"招待中"}</small></span>{!i.used&&!i.revoked&&i.expiresAt>now&&<button className="text-button" disabled={busy} onClick={()=>run(async()=>{await api(`invitations/${i.id}`,"DELETE");await load(cal?.id);})}>招待を取り消す</button>}</div>)}</div></>}{(state?.members.length??0)>=2?<p className="field-hint">2人で共有中</p>:!isOwner&&<p className="field-hint">招待は主催者が行えます。</p>}</>}
      {dialog==="calendars"&&<><div className="calendar-list">{state?.calendars.map(c=><button key={c.id} disabled={busy} aria-pressed={c.id===cal?.id} onClick={()=>run(async()=>{await load(c.id);setDialog(null);})}><span>{c.name}</span>{c.id===cal?.id&&<Check size={17}/>}</button>)}</div>{state&&<button className="btn primary full" disabled={busy} onClick={create}><Plus size={16}/>新しいカレンダーを作成</button>}</>}
      {dialog==="manage"&&<>{cal&&<form className="calendar-name-form" onSubmit={e=>{e.preventDefault();run(async()=>{await api(`calendars/${cal.id}/name`,"POST",{name:calendarName});const next=await load(cal.id);setCalendarName(next.calendar?.name??"");setToast("カレンダー名を保存しました。");});}}><label className="field-label">カレンダー名<input maxLength={100} value={calendarName} onChange={e=>setCalendarName(e.target.value)} placeholder="空欄なら自動命名"/></label><div className="button-row"><button className="btn secondary" disabled={busy}>保存する</button><button className="btn secondary" type="button" disabled={busy} onClick={()=>run(async()=>{await api(`calendars/${cal.id}/name`,"POST",{name:""});const next=await load(cal.id);setCalendarName(next.calendar?.name??"");setToast("自動命名に戻しました。");})}>自動命名に戻す</button></div></form>}{cal&&<form className="nickname-form" onSubmit={e=>{e.preventDefault();run(async()=>{await api("nickname","POST",{calendarId:cal.id,nickname});await load(cal.id);setToast("名前を変更しました。");});}}><label className="field-label">名前・ニックネーム<input required maxLength={24} value={nickname} onChange={e=>setNickname(e.target.value)}/></label><button className="btn secondary" disabled={busy}>名前を変更</button></form>}{isOwner&&cal&&<div className="calendar-danger-zone"><button type="button" className="delete-link" onClick={()=>{setDeleteTarget({id:cal.id,name:cal.name});setConfirmationName("");setDeletionAcknowledged(false);setError("");setDialog("deleteCalendar");}}><Trash2 size={15}/>カレンダーを削除</button></div>}<div className="privacy-note"><p>公開：各日0:00（日本時間）。開封前の内容は非表示。</p><p>写真は招待メンバーのみ閲覧できます。</p></div>{state&&<div className="account-info"><span>{state.user.email}</span><a className="text-button" href="/signout-with-chatgpt?return_to=/" target="_top">ログアウト</a></div>}</>}
      {dialog==="deleteCalendar"&&deleteTarget&&<form className="calendar-delete-form" onSubmit={e=>{e.preventDefault();if(!deletionAcknowledged||confirmationName!==deleteTarget.name)return;run(async()=>{await api(`calendars/${deleteTarget.id}`,"DELETE",{confirmationName,confirm:deletionAcknowledged});await load();setDeleteTarget(null);setDialog(null);setToast("カレンダーを削除しました。");});}}><p className="delete-calendar-warning">2人分の写真・説明文・コメント・リアクションを削除します。元に戻せません。</p><code className="delete-calendar-name">{deleteTarget.name}</code><label className="field-label">確認のためカレンダー名を入力<input aria-label="削除するカレンダー名" value={confirmationName} onChange={e=>setConfirmationName(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={busy}/></label><label className="delete-acknowledgement"><input type="checkbox" checked={deletionAcknowledged} onChange={e=>setDeletionAcknowledged(e.target.checked)} disabled={busy}/>相手の写真も削除されることを理解しました</label><div className="button-row"><button type="button" className="btn secondary" disabled={busy} onClick={manage}>キャンセル</button><button className="btn danger" disabled={busy||!deletionAcknowledged||confirmationName!==deleteTarget.name}>このカレンダーを削除</button></div></form>}
      {dialog==="join"&&<>{state?<form onSubmit={e=>{e.preventDefault();run(async()=>{const r=await api<{id:string}>("join","POST",{token:inviteToken,nickname});await load(r.id);setInviteToken("");setDialog(null);setToast("参加しました。");});}}><p className="field-hint">{state.user.email}</p><label className="field-label">名前・ニックネーム<input required maxLength={24} value={nickname} onChange={e=>setNickname(e.target.value)} autoComplete="nickname"/></label><button className="btn primary full" disabled={busy}><Users size={16}/>参加する</button><a className="subtle-link" href={`/signout-with-chatgpt?return_to=${encodeURIComponent(`/?invite=${inviteToken}`)}`} target="_top">別のアカウントでログイン</a></form>:<a className="btn primary full" href={signIn} target="_top">ChatGPTでログイン</a>}</>}
      {dialog==="edit"&&<form onSubmit={save}><div className="photo-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)pickPhoto(e.dataTransfer.files[0]);}}>{preview?<><img src={preview} alt="写真のプレビュー"/><ReceivedReactions overlay kinds={own.find(e=>e.day===day)?.receivedReactions??[]}/><button type="button" className="btn photo-change" disabled={busy} onClick={()=>fileInput.current?.click()}><Camera size={15}/>写真を変更</button></>:<button type="button" className="photo-pick" disabled={busy} onClick={()=>fileInput.current?.click()}><ImagePlus size={30}/><span>写真を選択</span><small>JPEG・PNG・WebP / 20MB以下</small></button>}<input hidden ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="写真ファイルを選択" onChange={e=>{pickPhoto(e.target.files?.[0]);e.target.value="";}}/></div><label className="field-label">タイトル<input required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label><label className="field-label">説明（任意）<textarea rows={3} maxLength={2000} value={description} onChange={e=>setDescription(e.target.value)}/></label><button className="btn primary full" disabled={busy||!preview||!title.trim()}>{busy?<LoaderCircle size={17} className="spin"/>:<Check size={17}/>}保存する</button></form>}

      {dialog==="photo"&&(opening?<OpeningAnimation/>:memory&&state&&<PhotoContent onSave={mode==="register"?async changes=>{const form=new FormData();form.set("calendarId",cal!.id);form.set("day",String(memory.day));form.set("title",changes.title);form.set("description",changes.description);if(changes.photo)form.set("photo",changes.photo);await api("entries","POST",form);const next=await load(cal!.id);setMemory(next.entries.find(e=>e.id===memory.id)??null);setDialog(null);setToast("写真を保存しました。");}:undefined} entry={state.entries.find(e=>e.id===memory.id)??memory} author={personName(memory.authorId)} viewerId={state.user.id} year={year} actions={{read:async version=>{await api(`entries/${memory.id}/feedback-read`,"POST",{version});setState(s=>s?{...s,entries:s.entries.map(e=>e.id===memory.id&&(e.feedbackVersion??0)<=version?{...e,unreadFeedback:false}:e)}:s);},load:before=>api(`entries/${memory.id}/reactions${before?`?before=${encodeURIComponent(before)}`:""}`),react:async (kind,active)=>{await api(`entries/${memory.id}/reaction`,"POST",{kind,active});},comment:async body=>{await api(`entries/${memory.id}/comments`,"POST",{body});},remove:async id=>{await api(`entries/${memory.id}/comments/${id}`,"DELETE");}}}/>)}
    </Modal>}
  </div>;
}
function locationPath(mode:string){return mode==="register"?"/register":"/";}
