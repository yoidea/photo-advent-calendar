"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, LoaderCircle, Trash2 } from "lucide-react";
import { dateLabel } from "@/lib/advent";
import type { Entry } from "@/lib/advent";
export type PhotoChanges={title:string;description:string;photo?:File};
export function OwnPhotoEditor({entry,reactions,comments,status,onSave,onDelete}:{entry:Entry;reactions:React.ReactNode;comments:React.ReactNode;status:React.ReactNode;onSave:(changes:PhotoChanges)=>Promise<void>;onDelete?:()=>Promise<void>}){
  const [title,setTitle]=useState(entry.title??""),[description,setDescription]=useState(entry.description??""),[preview,setPreview]=useState(entry.image??""),[photo,setPhoto]=useState<File|undefined>();
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[editing,setEditing]=useState<"title"|"description"|null>(null),[confirmDelete,setConfirmDelete]=useState(false),fileInput=useRef<HTMLInputElement>(null),previewUrl=useRef<string|null>(null),titleInput=useRef<HTMLInputElement>(null),descriptionInput=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{if(previewUrl.current){URL.revokeObjectURL(previewUrl.current);previewUrl.current=null;}setTitle(entry.title??"");setDescription(entry.description??"");setPreview(entry.image??"");setPhoto(undefined);},[entry.id,entry.title,entry.description,entry.image]);
  useEffect(()=>()=>{if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);},[]);
  const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"保存できませんでした。");}finally{setBusy(false);}};
  const pick=(file?:File)=>{if(!file)return;void run(async()=>{
    if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("JPEG・PNG・WebPの写真を選んでください。");
    if(file.size>20*1024*1024)throw new Error("20MB以下の写真を選んでください。");
    const bitmap=await createImageBitmap(file),scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);const ctx=canvas.getContext("2d")!;ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("写真を読み込めませんでした。")),"image/jpeg",.9));setPhoto(new File([blob],"memory.jpg",{type:"image/jpeg"}));if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);previewUrl.current=URL.createObjectURL(blob);setPreview(previewUrl.current);
  });};
  useEffect(()=>{if(editing==="title"){titleInput.current?.focus();titleInput.current?.select();}else if(editing==="description")descriptionInput.current?.focus();},[editing]);
  const dirty=!!photo||title!==(entry.title??"")||description!==(entry.description??"");
  const reset=()=>{setTitle(entry.title??"");setDescription(entry.description??"");setPhoto(undefined);if(previewUrl.current){URL.revokeObjectURL(previewUrl.current);previewUrl.current=null;}setPreview(entry.image??"");setEditing(null);setError("");};
  return <form className="own-photo-editor" onSubmit={e=>{e.preventDefault();if(busy||!dirty||!preview||!title.trim())return;void run(async()=>{await onSave({title:title.trim(),description:description.trim(),photo});});}}>
    <div className={`photo-frame ${preview?"":"empty-photo-frame"}`}>
      {preview&&<img src={preview} alt={title}/>}
      <div className={`photo-overlay-title editable-photo-caption ${preview?"":"empty-caption"}`}>
        <span>{dateLabel(entry.day)}</span>
        {editing==="title"?<input ref={titleInput} className="photo-title-input" aria-label="タイトル" required maxLength={80} value={title} disabled={busy} onChange={e=>setTitle(e.target.value)} onBlur={()=>setEditing(null)}/>:<h2><button type="button" className="photo-caption-edit photo-title-edit" aria-label="タイトルを編集" disabled={busy} onClick={()=>setEditing("title")}>{title||"タイトルを入力"}</button></h2>}
        {editing==="description"?<textarea ref={descriptionInput} className="photo-description-input" aria-label="説明（任意）" rows={3} maxLength={2000} value={description} disabled={busy} onChange={e=>setDescription(e.target.value)} onBlur={()=>setEditing(null)} onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit();}}}/>:<button type="button" className={`photo-caption-edit photo-description-edit ${description?"":"is-placeholder"}`} aria-label="説明文を編集" disabled={busy} onClick={()=>setEditing("description")}>{description||"説明文を追加"}</button>}
      </div>
      {reactions}{comments}<div className="own-status-on-photo">{status}</div>
      <button type="button" className={`btn ${preview?"photo-change":"photo-empty-pick"}`} disabled={busy} onClick={()=>fileInput.current?.click()}><Camera size={preview?16:28}/>{preview?"写真を変更":"写真を選択"}</button><input hidden ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="写真ファイルを選択" onChange={e=>{pick(e.target.files?.[0]);e.target.value="";}}/>
    </div>
    {(dirty||error||onDelete)&&<div className="photo-content-body own-photo-tools">{error&&<p className="form-error" role="alert">{error}</p>}{dirty&&<div className="inline-photo-actions"><button className="btn primary" disabled={busy||!preview||!title.trim()}>{busy?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}保存</button><button type="button" className="btn secondary" disabled={busy} onClick={reset}>キャンセル</button></div>}{onDelete&&<div className="inline-photo-delete">{confirmDelete?<div className="delete-confirm"><span>写真を削除しますか？</span><button type="button" disabled={busy} onClick={()=>void run(onDelete)}>削除</button><button type="button" disabled={busy} onClick={()=>setConfirmDelete(false)}>キャンセル</button></div>:<button type="button" className="delete-link" onClick={()=>setConfirmDelete(true)}><Trash2 size={14}/>写真を削除</button>}</div>}</div>}
  </form>;
}
