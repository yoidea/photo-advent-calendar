"use client";
import { useRef, useState } from "react";
import { Check, Eraser, Undo2, X } from "lucide-react";
import { DRAWING_MAX_POINTS, DRAWING_MAX_STROKES } from "@/lib/drawing";
import type { Drawing, DrawingPoint } from "@/lib/drawing";

export function DrawingOverlay({drawing,thumbnail=false}:{drawing?:Drawing|null;thumbnail?:boolean}) {
  if (!drawing?.strokes.length) return null;
  return <svg className={`drawing-overlay ${thumbnail?"drawing-thumbnail":""}`} viewBox={`0 0 ${drawing.width} ${drawing.height}`} preserveAspectRatio={thumbnail?"xMidYMid slice":"none"} aria-hidden="true"><g>{drawing.strokes.map((stroke,i) => {
    const points=stroke.map(([x,y])=>[x*drawing.width,y*drawing.height]);
    const [x,y]=points[0];
    return <path key={i} d={points.length===1?`M ${x} ${y} l .01 0`:points.map(([x,y],j)=>`${j?"L":"M"} ${x} ${y}`).join(" ")} fill="none" stroke="white" strokeWidth={thumbnail?1.5:3} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>;
  })}</g></svg>;
}

export function DrawingEditor({src,drawing,backgroundDrawing,onDone,onCancel,busy=false,doneLabel="完了",externalError=""}:{src:string;drawing?:Drawing|null;backgroundDrawing?:Drawing|null;onDone:(drawing:Drawing|null)=>void;onCancel:()=>void;busy?:boolean;doneLabel?:string;externalError?:string}) {
  const [size,setSize]=useState<{width:number;height:number}|null>(null),[strokes,setStrokes]=useState<DrawingPoint[][]>(drawing?.strokes??[]),[error,setError]=useState("");
  const strokesRef=useRef(strokes),active=useRef<{pointer:number;before:DrawingPoint[][]}|null>(null),pointCount=useRef(strokes.flat().length);
  const update=(next:DrawingPoint[][])=>{strokesRef.current=next;pointCount.current=next.reduce((sum,s)=>sum+s.length,0);setStrokes(next);};
  const point=(event:React.PointerEvent<HTMLDivElement>):DrawingPoint=>{
    const r=event.currentTarget.getBoundingClientRect();
    return [Math.max(0,Math.min(1,(event.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(event.clientY-r.top)/r.height))].map(n=>Math.round(n*10000)/10000) as DrawingPoint;
  };
  const stop=(event:React.PointerEvent<HTMLDivElement>,cancel=false)=>{
    if(active.current?.pointer!==event.pointerId)return;
    if(cancel)update(active.current.before);
    active.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return <section className="drawing-editor" aria-label="落書きを編集">
    <p className="drawing-hint">{backgroundDrawing?"自分の落書きを編集":"指やマウスで描く"}</p>
    <div className="drawing-stage" style={{width:size?`min(100%, calc(var(--drawing-max-height) * ${size.width/size.height}))`:"100%"}} aria-label="落書きキャンバス" onPointerDown={event=>{
      if(busy||!size||active.current||event.button!==0||!event.isPrimary)return;
      event.preventDefault();
      if(strokesRef.current.length>=DRAWING_MAX_STROKES||pointCount.current>=DRAWING_MAX_POINTS){setError("落書きが多すぎます。元に戻すか全消去してください。");return;}
      setError("");active.current={pointer:event.pointerId,before:strokesRef.current};event.currentTarget.setPointerCapture(event.pointerId);update([...strokesRef.current,[point(event)]]);
    }} onPointerMove={event=>{
      if(active.current?.pointer!==event.pointerId)return;
      event.preventDefault();
      if(pointCount.current>=DRAWING_MAX_POINTS){setError("落書きが多すぎます。元に戻すか全消去してください。");return;}
      const next=point(event),all=strokesRef.current,last=all[all.length-1],previous=last[last.length-1];
      if(Math.hypot(next[0]-previous[0],next[1]-previous[1])<.001)return;
      update([...all.slice(0,-1),[...last,next]]);
    }} onPointerUp={event=>stop(event)} onPointerCancel={event=>stop(event,true)} onLostPointerCapture={event=>{if(active.current?.pointer===event.pointerId){update(active.current.before);active.current=null;}}}>
      <img src={src} alt="落書きする写真" draggable={false} onLoad={event=>{setSize({width:event.currentTarget.naturalWidth,height:event.currentTarget.naturalHeight});}} onError={()=>setError("写真を読み込めませんでした。開き直してください。")}/>
      <DrawingOverlay drawing={backgroundDrawing}/>
      {size&&<DrawingOverlay drawing={{...size,strokes}}/>}
    </div>
    {(error||externalError)&&<p className="form-error" role="alert">{error||externalError}</p>}
    <div className="drawing-toolbar">
      <button type="button" className="btn secondary" disabled={busy||!strokes.length} onClick={()=>{update(strokesRef.current.slice(0,-1));setError("");}}><Undo2 size={18}/><span>元に戻す</span></button>
      <button type="button" className="btn secondary" disabled={busy||!strokes.length} onClick={()=>{update([]);setError("");}}><Eraser size={18}/><span>全消去</span></button>
      <button type="button" className="btn secondary" disabled={busy} onClick={onCancel}><X size={17}/><span>キャンセル</span></button>
      <button type="button" className="btn primary" disabled={busy||!size} onClick={()=>onDone(size&&strokes.length?{...size,strokes}:null)}><Check size={18}/><span>{busy?"保存中…":doneLabel}</span></button>
    </div>
  </section>;
}
