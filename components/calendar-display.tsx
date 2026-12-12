"use client";
import { useEffect, useState } from "react";
import { CalendarDays, LayoutGrid } from "lucide-react";
import { DEFAULT_DISPLAY, DISPLAY_SCHEMES, parseDisplay } from "@/lib/calendar-layout";
import type { CalendarDisplay } from "@/lib/calendar-layout";

export function useCalendarDisplay(calendarId?: string) {
  const key = `advent-calendar-display:v1:${calendarId ?? "default"}`;
  const [stored, setStored] = useState<{ key: string; display: CalendarDisplay }>({ key: "", display: DEFAULT_DISPLAY });
  const display = stored.key === key ? stored.display : DEFAULT_DISPLAY;
  useEffect(() => {
    const read = () => { let next = DEFAULT_DISPLAY; try { next = parseDisplay(JSON.parse(localStorage.getItem(key) ?? "null")); } catch {} setStored({ key, display: next }); };
    const sync = (e: StorageEvent) => { if (e.key === key || e.key === null) read(); };
    read(); window.addEventListener("storage", sync); return () => window.removeEventListener("storage", sync);
  }, [key]);
  const change = (patch: Partial<CalendarDisplay>) => {
    const next = parseDisplay({ ...display, ...patch });
    setStored({ key, display: next });
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  };
  return [display, change] as const;
}
export function CalendarDisplaySwitch({display,onChange}:{display:CalendarDisplay;onChange:(patch:Partial<CalendarDisplay>)=>void}) {
  return <div className="calendar-display-switch" role="group" aria-label="一覧の表示形式"><button type="button" aria-pressed={display.view === "calendar"} onClick={()=>onChange({view:"calendar"})}><CalendarDays size={16}/><span>カレンダー表示</span></button><button type="button" aria-pressed={display.view === "adaptive"} onClick={()=>onChange({view:"adaptive"})}><LayoutGrid size={16}/><span>自動調整表示</span></button></div>;
}
export function CalendarDisplaySettings({display,onChange}:{display:CalendarDisplay;onChange:(patch:Partial<CalendarDisplay>)=>void}) {
  return <fieldset className="calendar-display-settings"><legend>カレンダーの並び方</legend><div>{DISPLAY_SCHEMES.map(option=><label key={option.value}><input type="radio" name="calendar-scheme" value={option.value} checked={display.scheme===option.value} onChange={()=>onChange({scheme:option.value,view:"calendar"})}/><span>{option.label}</span></label>)}</div><p>表示設定はこの端末に保存されます。</p></fieldset>;
}
