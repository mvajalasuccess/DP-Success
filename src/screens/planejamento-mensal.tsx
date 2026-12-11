import { fetchAttendanceEvents } from "@/lib/attendance-calendar";
import { Modal, inputCls, btnOutline, btnPrimary, btnDanger } from "@/components/screen-shell";
import { useAccountIdentity } from "@/hooks/use-account-identity";
import { useRef } from "react";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Cake, CalendarCheck, Stethoscope, GraduationCap, Palmtree, RefreshCw, AlertCircle, Plus, Pencil, Trash2 } from "lucide-react";
import { ScreenBrand } from "@/components/screen-brand";
import { Card } from "@/components/ui/card";
import { DashboardDivergences } from "@/components/dashboard-divergences";
import { supabase } from "@/integrations/supabase/client";

type ManualEvent = { id: string; title: string; kind: "vacation" | "training" | "exam" | "task" | "other"; start_date: string; end_date: string; detail: string };
const manualKinds = {vacation:"Férias",training:"Treinamento",exam:"Exame",task:"Prazo / tarefa",other:"Outro acontecimento"};
type EventItem = { id: string; date: string; title: string; detail: string; employeeId?: string; groupId?: string; manual?: ManualEvent; kind: "birthday" | "holiday" | "vacation" | "training" | "exam" | "task" | "recess" | "absence" | "dayOff" | "certificate" | "declaration" | "other" };
const months = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const dateKey = (y:number,m:number,d:number) => String(y)+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
const dateLabel = (v:string) => { const p=v.slice(0,10).split("-"); return p[2]+"/"+p[1]+"/"+p[0]; };
const labels = {birthday:"Aniversário",holiday:"Feriado",vacation:"Férias CLT",recess:"Recesso PJ",training:"Treinamento",exam:"Exame",task:"Prazo / tarefa",absence:"Falta",dayOff:"Folga",certificate:"Atestado",declaration:"Declaração",other:"Acontecimento"};
function EventIcon({kind}:{kind:EventItem["kind"]}) {
  const cls="h-4 w-4 shrink-0";
  if(kind==="birthday") return <Cake className={cls}/>;
  if(kind==="holiday") return <CalendarCheck className={cls}/>;
  if(kind==="vacation"||kind==="recess") return <Palmtree className={cls}/>;
  if(kind==="training") return <GraduationCap className={cls}/>;
  if(kind==="exam"||kind==="certificate") return <Stethoscope className={cls}/>;
  return <CalendarDays className={cls}/>;
}

async function loadMonthEvents(year: number, month: number) {
    const calendarStart=dateKey(year,month,1);
    const calendarEnd=dateKey(year,month,new Date(year,month+1,0).getDate());
    const [attendance,emp,hol,tasks,docs,manual]=await Promise.all([
      fetchAttendanceEvents(calendarStart,calendarEnd,true),
      (supabase as any).from("employees").select("id,full_name,birth_date,status,termination_date").order("full_name"),
      (supabase as any).from("holidays").select("*"),
      (supabase as any).from("tasks").select("id,title,category,due_date,status").neq("status","done").not("due_date","is",null),
      (supabase as any).from("employee_document_records").select("id,employee_id,document_name,due_date,status,employees(full_name),employee_document_catalog(alert_days,category)").not("due_date","is",null).eq("status","active"),
      (supabase as any).from("planning_events").select("id,title,kind,start_date,end_date,detail").lte("start_date",calendarEnd).gte("end_date",calendarStart)
    ]);
    const unavailable: string[] = [];
    if (emp.error) unavailable.push("Funcionários");
    if (hol.error) unavailable.push("Feriados");
    if (tasks.error) unavailable.push("Tarefas");
    if (docs.error) unavailable.push("Documentos CLT");
    if (manual.error) unavailable.push("Acontecimentos manuais (verifique a migration do calendário)");
    const all:EventItem[]=[];
    if(attendance.errors.length) unavailable.push("Faltas, folgas, atestados ou declarações");
    const employeeNames=new Map<string,string>((emp.data??[]).map((employee:any)=>[employee.id,employee.full_name]));
    for(const event of attendance.events){
      const start=event.start<calendarStart?calendarStart:event.start;
      const end=event.end>calendarEnd?calendarEnd:event.end;
      for(const day=new Date(start+"T12:00:00Z");day<=new Date(end+"T12:00:00Z");day.setUTCDate(day.getUTCDate()+1)){
        const date=day.toISOString().slice(0,10);
        all.push({id:event.id+"-"+date,groupId:event.id,date,employeeId:event.employeeId,kind:event.kind,
          title:event.title+" · "+(employeeNames.get(event.employeeId)||"Funcionário"),
          detail:event.start===event.end?dateLabel(event.start):dateLabel(event.start)+" a "+dateLabel(event.end)});
      }
    }
    // Separate organizational queries: PJ identifiers never enter CLT calculations.
    async function readPj(table:string){
      const rows:any[]=[];
      for(let offset=0;;offset+=500){
        const {data,error}=await (supabase as any).from(table).select("*").order("id").range(offset,offset+499);
        if(error)throw new Error(error.message);
        rows.push(...(data??[]));if(!data||data.length<500)return rows;
      }
    }
    const pjResults = await Promise.allSettled([
      readPj("pj_people"),
      readPj("pj_documents"),
      readPj("pj_recesses"),
    ]);
    const labels = ["Prestadores PJ", "Documentos PJ", "Recessos PJ"];
    const [people = [], pjDocs = [], recesses = []] = pjResults.map((result, index) => {
      if (result.status === "fulfilled") return result.value;
      unavailable.push(labels[index] ?? "Dados PJ");
      return [];
    });
    if (people.length) {
      const active=new Map(people.filter(p=>p.status==="ativo"&&(!p.end_date||p.end_date>dateKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()))).map(p=>[p.id,p]));
      const prefix=String(year)+"-"+String(month+1).padStart(2,"0");
      const monthStart=dateKey(year,month,1),monthEnd=dateKey(year,month,new Date(year,month+1,0).getDate());
      for(const p of active.values()){
        const birth=String(p.birth_date??"");
        if(birth.slice(5,7)===prefix.slice(5,7)){
          const day=Math.min(Number(birth.slice(8,10)),new Date(year,month+1,0).getDate());
          if(day>0)all.push({id:"pj-b-"+p.id,date:dateKey(year,month,day),title:p.full_name,detail:"Aniversário · PJ",kind:"birthday"});
        }
      }
      for(const doc of pjDocs){
        const p=active.get(doc.person_id),date=String(doc.due_date??"");
        if(!p||!date.startsWith(prefix))continue;
        const name=String(doc.document_name??"Documento"),normalized=name.toLowerCase();
        const kind:EventItem["kind"]=/\bnr\s*[- ]?\d+|\bpta\b|trein|curso/.test(normalized)?"training":/aso|exame/.test(normalized)?"exam":"task";
        all.push({id:"pj-doc-"+doc.id,date,title:"Vencimento: "+name,detail:p.full_name+" · PJ",kind});
      }
      for(const r of recesses){
        const p=active.get(r.person_id);
        if(!p||!r.start_date||!r.end_date||r.end_date<monthStart||r.start_date>monthEnd)continue;
        const start=r.start_date<monthStart?monthStart:r.start_date,end=r.end_date>monthEnd?monthEnd:r.end_date;
        for(const d=new Date(start+"T12:00:00");d<=new Date(end+"T12:00:00");d.setDate(d.getDate()+1)){
          const date=dateKey(d.getFullYear(),d.getMonth(),d.getDate());
          all.push({id:"pj-r-"+r.id+"-"+date,date,title:"Recesso · "+p.full_name,detail:dateLabel(r.start_date)+" a "+dateLabel(r.end_date),employeeId:"pj-"+p.id,groupId:"pj-r-"+r.id,kind:"recess"});
        }
      }
    }

    (emp.data||[]).forEach((e:any)=>{
      const dob=e.birth_date||e.date_of_birth||e.birthdate||e.data_nascimento;
      if(dob && e.status!=="inativo" && String(dob).slice(5,7)===String(month+1).padStart(2,"0"))
        all.push({id:"b-"+e.id,date:String(year)+"-"+String(dob).slice(5,10),title:e.full_name||"Funcionário",detail:"Aniversário",kind:"birthday"});
    });
    (hol.data||[]).forEach((h:any)=>{
      const raw=h.holiday_date||h.date||h.day; if(!raw || h.is_demo===true) return;
      const v=String(raw).slice(0,10); const recurring=h.recurring===true||h.is_recurring===true;
      const d=recurring?String(year)+"-"+v.slice(5,10):v;
      if(d.slice(0,4)===String(year) && Number(d.slice(5,7))===month+1)
        all.push({id:"h-"+(h.id||d),date:d,title:h.name||h.title||h.description||"Feriado",detail:"Feriado cadastrado",kind:"holiday"});
    });
    (tasks.data||[]).forEach((t:any)=>{
      const d=String(t.due_date||"").slice(0,10);
      if(d.slice(0,4)===String(year)&&Number(d.slice(5,7))===month+1)
        all.push({id:"t-"+t.id,date:d,title:t.title||"Prazo",detail:t.category||"Tarefa",kind:"task"});
    });
    const activeCltIds = new Set((emp.data ?? []).filter((employee: any) =>
      employee.status?.trim().toLowerCase() === "ativo" && (!employee.termination_date || employee.termination_date > dateKey(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())))
      .map((employee: any) => employee.id));
    (docs.data||[]).forEach((doc:any)=>{
      if (!activeCltIds.has(doc.employee_id)) return;
      const d=String(doc.due_date||"").slice(0,10);
      if(d.slice(0,4)!==String(year)||Number(d.slice(5,7))!==month+1) return;
      const label=String(doc.document_name||"Documento");
      const normalized=label.toLocaleLowerCase("pt-BR");
      const category=String(doc.employee_document_catalog?.category||"").toLocaleLowerCase("pt-BR");
      const kind:EventItem["kind"]=category.includes("trein")||normalized.includes("trein")||normalized.includes("curso")? "training" : category.includes("exame")||normalized.includes("exame")||normalized.includes("aso")? "exam" : "task";
      const days=Math.ceil((new Date(d+"T00:00:00").getTime()-new Date(dateKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate())+"T00:00:00").getTime())/86400000);
      const alertDays=Number(doc.employee_document_catalog?.alert_days??30);
      const person=doc.employees?.full_name ? " · "+doc.employees.full_name : "";
      all.push({id:"doc-"+doc.id,date:d,title:"Vencimento: "+label,detail:(days<0?"Vencido":days<=alertDays?"Próximo do vencimento":"Vencimento agendado")+person,kind});
    });
    for(const event of (manual.data ?? []) as ManualEvent[]){
      const first=event.start_date<calendarStart?calendarStart:event.start_date;
      const last=event.end_date>calendarEnd?calendarEnd:event.end_date;
      for(const day=new Date(first+"T12:00:00Z");day<=new Date(last+"T12:00:00Z");day.setUTCDate(day.getUTCDate()+1)){
        const date=day.toISOString().slice(0,10);
        all.push({id:"manual-"+event.id+"-"+date,groupId:"manual-"+event.id,date,title:event.title,detail:[event.detail,event.start_date===event.end_date?dateLabel(event.start_date):dateLabel(event.start_date)+" a "+dateLabel(event.end_date),"Manual"].filter(Boolean).join(" · "),kind:event.kind,manual:event});
      }
    }

    return {
      events: all.sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title)),
      error: unavailable.length
        ? `Algumas informações do calendário não puderam ser carregadas (${unavailable.join(", ")}).`
        : "",
    };
}

export function PlanejamentoMensal() {
  const [month,setMonth]=useState(new Date().getMonth());
  const [year,setYear]=useState(new Date().getFullYear());
  const [selectedDay,setSelectedDay]=useState(dateKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()));
  const [revision, setRevision] = useState(0);
  const [monthListExpanded, setMonthListExpanded] = useState(true);
  const [result, setResult] = useState<{ key: string; events: EventItem[] | null; error: string } | null>(null);
  const { role } = useAccountIdentity();
  const canManage = role === "administrador";
  const [form,setForm]=useState<ManualEvent|null>(null);
  const [formError,setFormError]=useState("");
  const [saving,setSaving]=useState(false);
  const [confirmDelete,setConfirmDelete]=useState(false);
  const pending=useRef(false);
  function openEvent(event?:ManualEvent){
    if(!canManage||pending.current)return;
    setForm(event?{...event}:{id:"",title:"",kind:"other",start_date:selectedDay,end_date:selectedDay,detail:""});
    setFormError("");setConfirmDelete(false);
  }
  function closeEvent(){if(!pending.current)setForm(null);}
  async function persistEvent(remove=false){
    if(!canManage||!form||pending.current)return;
    if(!remove&&(!form.title.trim()||!form.start_date||!form.end_date||form.end_date<form.start_date)){
      setFormError("Informe o título e um período válido.");return;
    }
    pending.current=true;setSaving(true);setFormError("");
    try{
      const table=(supabase as any).from("planning_events");
      const payload={title:form.title.trim(),kind:form.kind,start_date:form.start_date,end_date:form.end_date,detail:form.detail.trim()};
      const response=await (remove?table.delete().eq("id",form.id):form.id?table.update(payload).eq("id",form.id):table.insert(payload)).select("id").single();
      if(response.error||!response.data)throw new Error(response.error?.message||"Não foi possível salvar.");
      if(!remove){const [y,m]=form.start_date.split("-").map(Number);if(y!==undefined&&m!==undefined){setYear(y);setMonth(m-1);}setSelectedDay(form.start_date);}
      setForm(null);setRevision(v=>v+1);
    }catch(e){setFormError(e instanceof Error?e.message:String(e));}
    finally{pending.current=false;setSaving(false);}
  }
  const requestKey = `${year}-${month}-${revision}`;

  useEffect(() => {
    let active = true;
    loadMonthEvents(year, month).then(
      data => { if (active) setResult({ key: requestKey, ...data }); },
      () => {
        if (active) setResult({
          key: requestKey,
          events: null,
          error: "Não foi possível carregar o calendário. Tente atualizar novamente.",
        });
      },
    );
    return () => { active = false; };
  }, [year, month, requestKey]);

  const currentResult = result?.key === requestKey ? result : null;
  const loading = currentResult === null;
  const events = currentResult?.events;
  const error = currentResult?.error;
  const unavailable = events === null;
  const days=new Date(year,month+1,0).getDate();
  const firstDay=new Date(year,month,1).getDay();
  const byDay=useMemo(()=>(events ?? []).reduce<Record<string,EventItem[]>>((a,e)=>{(a[e.date]||(a[e.date]=[])).push(e);return a;},{}),[events]);
  const monthEvents = events ?? [];
  const selected=byDay[selectedDay]||[];
  const today=dateKey(new Date().getFullYear(),new Date().getMonth(),new Date().getDate());
  function move(delta:number){const d=new Date(year,month+delta,1);setYear(d.getFullYear());setMonth(d.getMonth());setSelectedDay(dateKey(d.getFullYear(),d.getMonth(),1));}

  return <div className="dp-screen min-h-screen bg-background">
    <header className="dp-screen-topbar border-b bg-card/80 px-4 py-4 backdrop-blur sm:px-6"><div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4"><a href="/" className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"><ArrowLeft className="h-4 w-4" />Voltar</a><ScreenBrand name="Planejamento Mensal" /></div></header>
    <main className="mx-auto max-w-[1350px] space-y-5 px-4 py-6 sm:px-6">
    <div className="relative isolate mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#102b35] via-[#123c40] to-[#075c50] px-5 py-6 text-white shadow-lg sm:px-7 sm:py-7 flex flex-wrap items-center justify-between gap-4 [&_p]:!text-white/75 [&_h1]:!text-white"><div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Organização do RH</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Planejamento mensal</h1><p className="mt-1 text-sm text-muted-foreground">Antecipe datas importantes, prazos e compromissos do RH.</p></div><div className="flex flex-wrap gap-2">{canManage&&<button data-role-sensitive type="button" onClick={()=>openEvent()} className={btnPrimary}><Plus className="h-4 w-4"/>Novo acontecimento</button>}<button onClick={()=>setRevision(value=>value+1)} disabled={loading} className="inline-flex items-center gap-2 rounded-sm border px-3 py-2.5 text-sm hover:bg-muted disabled:opacity-50"><RefreshCw className="h-4 w-4"/>Atualizar</button></div></div>
      {error&&<div className="flex items-center gap-2 rounded-sm border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><AlertCircle className="h-4 w-4"/>{error}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-semibold">{months[month]} de {year}</h2><p className="text-sm text-muted-foreground" role="status">{loading?"Carregando compromissos...":unavailable?"Compromissos indisponíveis":`${new Set(monthEvents.map(e=>e.groupId||e.id)).size} compromisso(s) no mês`}</p></div><div className="flex items-center gap-2"><button aria-label="Mês anterior" onClick={()=>move(-1)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border p-2 hover:bg-muted"><ChevronLeft className="h-4 w-4"/></button><button onClick={()=>{const d=new Date();setMonth(d.getMonth());setYear(d.getFullYear());setSelectedDay(dateKey(d.getFullYear(),d.getMonth(),d.getDate()));}} className="min-h-11 rounded-sm border px-3 py-2 text-sm hover:bg-muted">Hoje</button><button aria-label="Próximo mês" onClick={()=>move(1)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border p-2 hover:bg-muted"><ChevronRight className="h-4 w-4"/></button></div></div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.9fr)]">
        <Card className="rounded-sm p-2.5 sm:p-5"><div className="grid grid-cols-7 gap-0.5 min-[360px]:gap-1 sm:gap-2">{["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map(d=><div key={d} className="py-2 text-center text-xs font-semibold text-muted-foreground">{d}</div>)}
          {Array.from({length:firstDay},(_,i)=><div key={"blank-"+i} className="min-h-11 rounded-sm bg-muted/20 sm:min-h-[96px]"/>)}
          {Array.from({length:days},(_,i)=>{
            const day=i+1;
            const key=dateKey(year,month,day);
            const items=byDay[key]||[];
            const isSelected=selectedDay===key;
            const isToday=today===key;
            return <button key={key} type="button" onClick={()=>setSelectedDay(key)}
              aria-label={`${dateLabel(key)}, ${items.length} ${items.length===1?"compromisso":"compromissos"}`}
              aria-pressed={isSelected} aria-current={isToday?"date":undefined}
              className={`flex min-h-11 min-w-0 flex-col items-center justify-center rounded-sm border p-0.5 text-left sm:min-h-[96px] sm:items-stretch sm:justify-start sm:p-2 ${isSelected?"border-primary bg-primary/5 ring-1 ring-primary/30":"border-border/60 hover:bg-muted/50"}`}>
              <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs sm:h-6 sm:w-6 ${isToday?"bg-primary text-primary-foreground":"font-medium"}`}>{day}</span>
              <span aria-hidden="true" className="flex h-3 items-center text-[10px] font-semibold text-primary sm:hidden">{items.length || ""}</span>
              <span className="mt-1 hidden space-y-1 sm:block">{items.slice(0,2).map(e=><span key={e.id} className={"block truncate rounded px-1 py-0.5 text-[10px] "+(e.kind==="birthday"?"bg-pink-500/10 text-pink-700 dark:text-pink-300":e.kind==="holiday"?"bg-amber-500/10 text-amber-700 dark:text-amber-300":"bg-primary/10 text-primary")}>{e.title}</span>)}{items.length>2&&<span className="block text-[10px] text-muted-foreground">+{items.length-2} mais</span>}</span>
            </button>;
          })}
        </div><p className="px-1 pt-2 text-xs text-muted-foreground sm:hidden">Toque em um dia para ver os compromissos na agenda abaixo.</p><div className="mt-4 hidden flex-wrap gap-4 border-t pt-4 text-xs text-muted-foreground sm:flex"><span>Aniversários</span><span>Feriados</span><span className="text-emerald-700">Férias manuais</span><span>Exames</span><span>Treinamentos</span><span>Acontecimentos</span><span>Recessos PJ</span><span>Prazos e tarefas</span><span>Faltas</span><span>Folgas</span><span>Atestados</span><span>Declarações</span></div></Card>
        <div className="space-y-4"><Card className="rounded-sm p-5"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Agenda do dia</p><h3 className="mt-1 text-lg font-semibold">{dateLabel(selectedDay)}</h3></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs">{loading||unavailable?"—":selected.length}</span></div><div className="mt-4 space-y-2">{loading?<p className="py-6 text-center text-sm text-muted-foreground">Carregando agenda...</p>:unavailable?<p className="py-8 text-center text-sm text-muted-foreground">Agenda indisponível.</p>:selected.length===0?<p className="py-8 text-center text-sm text-muted-foreground">Nenhum compromisso cadastrado para este dia.</p>:selected.map(e=><div key={e.id} className="flex items-start gap-3 rounded-sm border p-3"><span className="mt-0.5 rounded-sm bg-muted p-2"><EventIcon kind={e.kind}/></span><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{e.title}</p><p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-muted-foreground">{labels[e.kind]} · {e.detail}</p></div>{canManage&&e.manual&&<button data-role-sensitive type="button" aria-label="Editar acontecimento" className={btnOutline} onClick={()=>openEvent(e.manual)}><Pencil className="h-4 w-4"/></button>}</div>)}</div></Card>
        <Card className="p-5"><h3 className="font-semibold">Resumo do mês</h3><div className="mt-3 grid grid-cols-2 gap-3">{([{kind:"birthday",label:"Aniversários"},{kind:"holiday",label:"Feriados"},{kind:"vacation",label:"Férias programadas"},{kind:"recess",label:"Prestadores em recesso"},{kind:"training",label:"Treinamentos"},{kind:"exam",label:"Exames"},{kind:"task",label:"Prazos"},{kind:"absence",label:"Faltas"},{kind:"dayOff",label:"Folgas"},{kind:"certificate",label:"Atestados"},{kind:"declaration",label:"Declarações"},{kind:"other",label:"Acontecimentos"}] as const).map(x=><div key={x.kind} className="rounded-sm bg-muted/40 p-3"><div className="flex items-center gap-2 text-xs text-muted-foreground"><EventIcon kind={x.kind}/>{x.label}</div><p className="mt-2 text-xl font-semibold">{loading||unavailable?"—":(x.kind==="recess")?new Set(monthEvents.filter(e=>e.kind===x.kind).map(e=>e.employeeId).filter(Boolean)).size:new Set(monthEvents.filter(e=>e.kind===x.kind).map(e=>e.groupId||e.id)).size}</p></div>)}</div></Card></div>
      </div>
      <DashboardDivergences competence="" />
      <Card className="overflow-hidden rounded-sm">
        <div className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-3 sm:gap-x-4 sm:px-5 ${monthListExpanded ? "border-b py-3 sm:py-4" : "py-2"}`}>
          <h3 className="min-w-0 text-sm font-semibold leading-snug sm:text-base">Todos os compromissos do mês</h3>
          <button type="button" aria-expanded={monthListExpanded} aria-controls="monthly-commitments-list"
            className={`${btnOutline} min-h-11 justify-self-end whitespace-nowrap px-2 text-xs sm:px-3 sm:text-sm ${monthListExpanded ? "row-span-2" : ""}`}
            onClick={()=>setMonthListExpanded(value=>!value)}>
            {monthListExpanded ? <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />}
            {monthListExpanded ? "Minimizar" : "Expandir"}
          </button>
          {monthListExpanded && <p className="mt-1 text-xs text-muted-foreground">Selecione um compromisso para abrir o dia correspondente.</p>}
        </div>
        <div id="monthly-commitments-list" hidden={!monthListExpanded}>
          {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Carregando...</div> :
            unavailable ? <div className="p-8 text-center text-sm text-muted-foreground">Compromissos indisponíveis.</div> :
            monthEvents.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">Nenhum compromisso encontrado para este mês.</div> :
            <div className="divide-y">
              {monthEvents.map(event=><button key={event.id} type="button" onClick={()=>setSelectedDay(event.date)}
                className="flex w-full items-center gap-2 px-3 py-3 text-left hover:bg-muted/30 sm:gap-3 sm:px-5">
                <span className="shrink-0 text-xs font-medium text-muted-foreground">{dateLabel(event.date)}</span>
                <span className="hidden rounded-sm bg-muted p-2 min-[375px]:inline-flex"><EventIcon kind={event.kind}/></span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-medium">{event.title}</span>
                  <span className="mt-0.5 block break-words text-xs text-muted-foreground">{labels[event.kind]} · {event.detail}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>)}
            </div>}
        </div>
      </Card>
    </main>
    {form&&canManage&&<Modal title={form.id?"Editar acontecimento":"Novo acontecimento"} onClose={closeEvent} footer={<>
      {form.id&&<button data-role-sensitive type="button" disabled={saving} className={btnDanger} onClick={()=>setConfirmDelete(true)}><Trash2 className="h-4 w-4"/>Excluir</button>}
      <button type="button" disabled={saving} className={btnOutline} onClick={closeEvent}>Cancelar</button>
      <button data-role-sensitive type="submit" form="manual-planning-form" disabled={saving||confirmDelete} className={btnPrimary}>{saving?"Salvando...":"Salvar acontecimento"}</button>
    </>}>
      <form id="manual-planning-form" className="grid gap-4" onSubmit={e=>{e.preventDefault();void persistEvent();}}>
        <p className="text-sm text-muted-foreground">Registre um compromisso apenas no calendário, sem alterar férias oficiais ou lançamentos do sistema.</p>
        <label className="grid gap-1.5 text-sm font-medium">Categoria<select className={inputCls} value={form.kind} disabled={saving} onChange={e=>setForm({...form,kind:e.target.value as ManualEvent["kind"]})}>{Object.entries(manualKinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label className="grid gap-1.5 text-sm font-medium">Título *<input autoFocus required maxLength={200} className={inputCls} value={form.title} disabled={saving} placeholder="Ex.: Exame periódico — Marcelo" onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">Data inicial *<input type="date" required className={inputCls} value={form.start_date} disabled={saving} onChange={e=>setForm({...form,start_date:e.target.value,end_date:form.end_date<e.target.value?e.target.value:form.end_date})}/></label>
          <label className="grid gap-1.5 text-sm font-medium">Data final *<input type="date" required min={form.start_date} className={inputCls} value={form.end_date} disabled={saving} onChange={e=>setForm({...form,end_date:e.target.value})}/></label>
        </div>
        <label className="grid gap-1.5 text-sm font-medium">Observação<textarea rows={3} className="rounded-md border bg-background p-3 text-sm font-normal" value={form.detail} disabled={saving} onChange={e=>setForm({...form,detail:e.target.value})}/></label>
        {confirmDelete&&<div className="rounded-lg border border-destructive/30 p-3 text-sm"><p>Excluir este acontecimento de todo o calendário?</p><div className="mt-3 flex gap-2"><button type="button" className={btnOutline} disabled={saving} onClick={()=>setConfirmDelete(false)}>Voltar</button><button type="button" className={btnDanger} disabled={saving} onClick={()=>void persistEvent(true)}>Confirmar exclusão</button></div></div>}
        {formError&&<p role="alert" className="text-sm text-destructive">{formError}</p>}
      </form>
    </Modal>}
  </div>;
}
