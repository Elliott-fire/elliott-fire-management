"use client";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Clock3, Plus, Search, Users, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Member = { id: string; first_name: string | null; last_name: string | null };
type Meeting = { id: string; title: string; starts_at: string; duration_minutes: number; description: string | null; attendees: string[] };
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function displayName(m: Member) { return [m.first_name,m.last_name].filter(Boolean).join(" ").trim() || "Unknown Member"; }
function durationLabel(minutes: number) { const h=Math.floor(minutes/60), r=minutes%60; return h&&r?`${h} hr ${r} min`:h?`${h} hr`:`${r} min`; }
function dateTimeLabel(value: string) { return new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}); }
function parseMeetingStartTime(value: string): string | null {
  const input = value.trim().toUpperCase().replace(/\s+/g, " ");
  const twelveHour = input.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (twelveHour) {
    const hour = Number(twelveHour[1]);
    const minute = Number(twelveHour[2] ?? "0");
    if (hour < 1 || hour > 12 || minute > 59) return null;
    const normalizedHour = (hour % 12) + (twelveHour[3] === "PM" ? 12 : 0);
    return String(normalizedHour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
  }
  const twentyFourHour = input.match(/^(\d{1,2}):(\d{2})$/);
  if (twentyFourHour) {
    const hour = Number(twentyFourHour[1]);
    const minute = Number(twentyFourHour[2]);
    if (hour > 23 || minute > 59) return null;
    return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
  }
  return null;
}

export default function DepartmentMeetingLog({ departmentId, autoOpen=false, showButton=true }: { departmentId:string; autoOpen?:boolean; showButton?:boolean }) {
  const router=useRouter();
  const [isOpen,setIsOpen]=useState(autoOpen), [members,setMembers]=useState<Member[]>([]), [meetings,setMeetings]=useState<Meeting[]>([]);
  const [loading,setLoading]=useState(true), [loadError,setLoadError]=useState<string|null>(null);
  const [title,setTitle]=useState(""), [date,setDate]=useState(todayKey()), [startTime,setStartTime]=useState(""), [durationHours,setDurationHours]=useState(""), [description,setDescription]=useState("");
  const [memberSearch,setMemberSearch]=useState(""), [selectedMemberIds,setSelectedMemberIds]=useState<Set<string>>(new Set());
  const [saving,setSaving]=useState(false), [saveError,setSaveError]=useState<string|null>(null), [success,setSuccess]=useState<string|null>(null);
  const loadData=useCallback(async()=>{
    setLoading(true); setLoadError(null);
    const [mr,gr,ar]=await Promise.all([
      supabase.rpc("get_active_department_training_members",{p_department_id:departmentId}),
      supabase.from("department_meetings").select("id,title,starts_at,duration_minutes,description").eq("department_id",departmentId).order("starts_at",{ascending:false}),
      supabase.from("department_meeting_attendance").select("meeting_id,member_id").eq("department_id",departmentId),
    ]);
    if(mr.error||gr.error||ar.error){setLoadError(mr.error?.message||gr.error?.message||ar.error?.message||"Unable to load department meetings.");setLoading(false);return;}
    const m=(mr.data??[]) as Member[], a=(ar.data??[]) as Array<{meeting_id:string;member_id:string}>;
    setMembers(m); setMeetings(((gr.data??[]) as Omit<Meeting,"attendees">[]).map(row=>({...row,attendees:a.filter(x=>x.meeting_id===row.id).map(x=>x.member_id)})));
    setLoading(false);
  },[departmentId]);
  useEffect(()=>{const timer=window.setTimeout(()=>{void loadData();},0);return()=>window.clearTimeout(timer);},[loadData]);
  useEffect(()=>{function open(){openModal();}window.addEventListener("redline-open-department-meeting",open);return()=>window.removeEventListener("redline-open-department-meeting",open);});
  const memberNames=useMemo(()=>new Map(members.map(m=>[m.id,displayName(m)])),[members]);
  const filteredMembers=useMemo(()=>{const q=memberSearch.trim().toLowerCase();return members.filter(m=>!q||displayName(m).toLowerCase().includes(q));},[members,memberSearch]);
  const totalHours=meetings.reduce((sum,m)=>sum+m.duration_minutes/60,0);
  function openModal(){setTitle("");setDate(todayKey());setStartTime("");setDurationHours("");setDescription("");setMemberSearch("");setSelectedMemberIds(new Set());setSaveError(null);setSuccess(null);setIsOpen(true);}
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSaveError(null);
    const hours=Number(durationHours),minutes=Math.round(hours*60);
    const normalizedStartTime = parseMeetingStartTime(startTime);
    if(!title.trim()||!date||!normalizedStartTime||!Number.isFinite(hours)||minutes<1){setSaveError("Enter the meeting name, date, meeting length, and a valid start time such as 7:30 PM or 19:30.");return;}
    const startsAt=new Date(`${date}T${normalizedStartTime}`);
    if(Number.isNaN(startsAt.getTime())){setSaveError("Please enter a valid meeting date and start time.");return;}
    setSaving(true);
    const {error}=await supabase.rpc("create_department_meeting",{p_department_id:departmentId,p_title:title.trim(),p_meeting_date:date,p_start_time:normalizedStartTime,p_starts_at:startsAt.toISOString(),p_duration_minutes:minutes,p_description:description.trim()||null,p_attendee_member_ids:Array.from(selectedMemberIds)});
    setSaving(false);
    if(error){setSaveError(error.message||"Unable to save this meeting.");return;}
    setIsOpen(false);setSuccess("Meeting saved successfully.");await loadData();
  }
  return <section className="space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-500">Department Meetings</p><h2 className="mt-1 text-xl font-bold text-white">Meeting History</h2><p className="mt-1 text-sm text-neutral-400">Meeting hours are tracked separately from training hours.</p></div>{showButton?<button type="button" onClick={openModal} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-100 hover:bg-red-500/20"><Plus className="h-4 w-4"/>Log Meeting</button>:null}</div>
    {success?<p role="status" className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-200">{success}</p>:null}
    <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-white/10 bg-neutral-900 px-4 py-3"><p className="text-xs uppercase tracking-[0.16em] text-neutral-400">Total Meeting Hours</p><p className="mt-1 text-2xl font-black text-white">{totalHours.toFixed(2)}</p><p className="text-xs text-neutral-500">All recorded meetings</p></div><div className="rounded-xl border border-white/10 bg-neutral-900 px-4 py-3"><p className="text-xs uppercase tracking-[0.16em] text-neutral-400">Meetings Logged</p><p className="mt-1 text-2xl font-black text-white">{meetings.length}</p><p className="text-xs text-neutral-500">Department history</p></div></div>
    {loading?<p className="text-sm text-neutral-400">Loading meeting history...</p>:null}{loadError?<p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{loadError}</p>:null}
    {!loading&&!loadError&&!meetings.length?<div className="rounded-xl border border-white/10 bg-neutral-900 px-4 py-6 text-sm text-neutral-400">No department meetings have been logged yet.</div>:null}
    <div className="space-y-3">{meetings.map(m=><article key={m.id} className="rounded-xl border border-white/10 bg-neutral-900 p-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><h3 className="font-semibold text-white">{m.title}</h3><p className="mt-1 flex items-center gap-2 text-sm text-neutral-400"><CalendarDays className="h-4 w-4"/>{dateTimeLabel(m.starts_at)}</p></div><span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-1.5 text-sm font-semibold text-neutral-200"><Clock3 className="h-4 w-4"/>{durationLabel(m.duration_minutes)}</span></div>{m.description?<p className="mt-3 whitespace-pre-wrap text-sm text-neutral-300">{m.description}</p>:null}<div className="mt-3 flex items-start gap-2 text-sm text-neutral-400"><Users className="mt-0.5 h-4 w-4 shrink-0"/><span>{m.attendees.length?m.attendees.map(id=>memberNames.get(id)??"Former Member").join(", "):"No attendees recorded"}</span></div></article>)}</div>
    {isOpen?<div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 px-3 py-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="meeting-log-title" className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101010] shadow-2xl"><div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-red-500">Department Meetings</p><h2 id="meeting-log-title" className="mt-1 text-xl font-black text-white">Log Meeting</h2></div><button type="button" onClick={()=>autoOpen?router.push("/mobile"):setIsOpen(false)} aria-label="Close meeting form" className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-neutral-300"><X className="h-5 w-5"/></button></div>
    <form onSubmit={save} className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">{saveError?<p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{saveError}</p>:null}
    <div className="grid gap-4 sm:grid-cols-2"><label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-neutral-200">Meeting Name *</span><input required value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-3 text-base text-white" placeholder="e.g. Monthly Department Meeting"/></label>
    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-neutral-200">Meeting Date *</span><input required type="date" value={date} onChange={e=>setDate(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-3 text-base text-white"/></label>
    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-neutral-200">Start Time *</span><input required type="text" inputMode="text" autoComplete="off" value={startTime} onChange={e=>setStartTime(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-3 text-base text-white" placeholder="e.g. 7:30 PM"/><span className="mt-1 block text-xs text-neutral-500">Type the time, such as 7:30 PM or 19:30.</span></label>
    <label className="block"><span className="mb-1.5 block text-sm font-semibold text-neutral-200">Meeting Length (hours) *</span><input required type="number" min="0.02" max="24" step="0.01" value={durationHours} onChange={e=>setDurationHours(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-3 text-base text-white" placeholder="e.g. 1.5"/></label>
    <label className="block sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold text-neutral-200">Description <span className="font-normal text-neutral-500">(Optional — not required)</span></span><textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3} maxLength={4000} className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] px-3 py-3 text-base text-white" placeholder="Optional meeting notes or topics discussed..."/></label></div>
    <div className="mt-5"><div className="mb-2 flex items-center justify-between gap-3"><h3 className="font-semibold text-white">Who Attended?</h3><span className="text-xs text-neutral-500">{selectedMemberIds.size} selected</span></div><div className="relative mb-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"/><input value={memberSearch} onChange={e=>setMemberSearch(e.target.value)} className="w-full rounded-lg border border-white/10 bg-[#1b1b1b] py-3 pl-9 pr-3 text-base text-white" placeholder="Search department members..."/></div>
    <div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-white/10 bg-[#151515] p-2">{filteredMembers.map(m=><label key={m.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-neutral-200 hover:bg-white/[0.05]"><input type="checkbox" checked={selectedMemberIds.has(m.id)} onChange={e=>setSelectedMemberIds(current=>{const next=new Set(current);if(e.target.checked)next.add(m.id);else next.delete(m.id);return next;})} className="h-4 w-4 accent-red-500"/><span>{displayName(m)}</span></label>)}{!filteredMembers.length?<p className="px-2 py-3 text-sm text-neutral-500">No members match that search.</p>:null}</div></div>
    <div className="mt-6 flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:justify-end"><button type="button" onClick={()=>autoOpen?router.push("/mobile"):setIsOpen(false)} className="min-h-11 rounded-lg border border-white/10 px-4 py-2.5 text-sm font-semibold text-neutral-200">Cancel</button><button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{saving?"Saving...":"Save Meeting"}</button></div>
    </form></section></div>:null}
  </section>;
}
