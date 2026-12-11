import { accessRoleLabel, canReadFinancials } from "@/lib/access-roles";
import { useEffect, useState } from "react";
import { History, RefreshCw, Download, Printer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ScreenShell, Modal, btnOutline, inputCls } from "@/components/screen-shell";
import { supabase } from "@/integrations/supabase/client";
import { todayInSaoPaulo } from "@/lib/period-schedule";
import { fetchAllRows } from "@/lib/api/paginated-rows";
import { useAccountIdentity } from "@/hooks/use-account-identity";

type Audit = {id:number;occurred_at:string;transaction_id:string;actor_id:string|null;actor_name:string;actor_role:string;source:string;action:string;entity:string;record_id:string|null;employee_id:string|null;company_id:string|null;before_data:Record<string,unknown>|null;after_data:Record<string,unknown>|null};
const labels:Record<string,string>={INSERT:"Inclusão",UPDATE:"Edição",DELETE:"Exclusão",LOGIN:"Login",EXPORT:"Exportação",ACCESS_DENIED:"Acesso bloqueado"};
const modules:Record<string,string>={employees:"Funcionários",profiles:"Usuários e permissões",user_roles:"Usuários e permissões",user_invites:"Convites",vacation_periods:"Férias",planning_events:"Planejamento Mensal",employee_life_events:"Diário de Ocorrências",employee_document_records:"Documentos e vencimentos",medical_certificates:"Declarações e atestados",point_closing_overrides:"Fechamento de ponto",time_periods:"Competências",bank_hours:"Banco de horas",overtime_records:"Horas extras",historical_import_batches:"Importações",pj_people:"Prestadores PJ",pj_contract_amounts:"Contratos PJ",pj_recesses:"Recessos PJ",tasks:"Tarefas",occurrences:"Faltas e folgas",holidays:"Feriados",time_records:"Ponto",manual_time_cards:"Ponto Avulso"};
const fields:Record<string,string>={salary:"Salário",full_name:"Nome completo",status:"Situação",hire_date:"Admissão",termination_date:"Desligamento",start_date:"Data inicial",end_date:"Data final",due_date:"Vencimento",allowed_screens:"Telas autorizadas",guest_tier:"Perfil convidado",role:"Perfil",active:"Ativo",position_id:"Cargo (ID)",department_id:"Departamento (ID)"};
const auditRoleLabel = (role: string) => role === "sistema" ? "Sistema" : accessRoleLabel(role);
const label=(v:string)=>modules[v]??v.replaceAll("_"," ");
const date=(v:string)=>new Date(v).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
const display=(v:unknown)=>v===undefined?"—":v===null?"Não informado":typeof v==="object"?JSON.stringify(v,null,2):String(v);
const today=()=>todayInSaoPaulo();
export function Auditoria(){
 const {role}=useAccountIdentity();
 const [start,setStart]=useState(()=>today().slice(0,7)+"-01");
 const [end,setEnd]=useState(today);
 const [rows,setRows]=useState<Audit[]>([]);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [revision,setRevision]=useState(0);
 const [action,setAction]=useState("");
 const [entity,setEntity]=useState("");
 const [actor,setActor]=useState("");
 const [profile,setProfile]=useState("");
 const [company,setCompany]=useState("");
 const [employee,setEmployee]=useState("");
 const [search,setSearch]=useState("");
 const [detail,setDetail]=useState<Audit|null>(null);
 const [grouped,setGrouped]=useState(true);
 const [expanded,setExpanded]=useState<string[]>([]);
 const [page,setPage]=useState(0);
 useEffect(()=>{
   let live=true;
   if(!canReadFinancials(role)){setRows([]);return;}
   setLoading(true);setError("");
   if(!start||!end||end<start){setError("Informe um período válido.");setRows([]);setLoading(false);return;}
   const next=new Date(end+"T12:00:00Z");next.setUTCDate(next.getUTCDate()+1);
   void fetchAllRows((from,to)=>(supabase as any).from("system_audit_events").select("*").gte("occurred_at",start+"T00:00:00-03:00").lt("occurred_at",next.toISOString().slice(0,10)+"T00:00:00-03:00").order("occurred_at",{ascending:false}).order("id",{ascending:false}).range(from,to)).then(result=>{
      if(!live)return;setRows(result.data as Audit[]);setError(result.error?.message??"");setLoading(false);
   }).catch(()=>{if(live){setError("Não foi possível consultar a auditoria.");setRows([]);setLoading(false);}});
   return()=>{live=false;};
 },[role,start,end,revision]);
 const filtered=rows.filter(r=>(!action||r.action===action)&&(!entity||r.entity===entity)&&(!actor||(r.actor_id??"system")===actor)&&(!profile||r.actor_role===profile)&&(!company||r.company_id===company)&&(!employee||r.employee_id===employee)&&(!search||[r.actor_name,label(r.entity),r.record_id,display(r.before_data),display(r.after_data)].join(" ").toLowerCase().includes(search.toLowerCase())));
 const groups=Array.from(filtered.reduce((m,r)=>{const key=grouped?r.transaction_id:String(r.id);const list=m.get(key)??[];list.push(r);m.set(key,list);return m;},new Map<string,Audit[]>()));
 const reset=()=>setPage(0);
 const distinct=(key:"entity"|"actor_role"|"company_id"|"employee_id")=>Array.from(new Set(rows.map(r=>r[key]).filter((v):v is string=>Boolean(v)))).sort();
 const exportExcel=async()=>{
   try{
    const XLSX=await import("xlsx");
    const data=filtered.map(r=>({"Data":date(r.occurred_at),"Responsável":r.actor_name,"Perfil":auditRoleLabel(r.actor_role),"Origem":r.source,"Ação":labels[r.action]??r.action,"Módulo":label(r.entity),"Registro":r.record_id,"Empresa":r.company_id,"Funcionário":r.employee_id,"Transação":r.transaction_id,"Antes":display(r.before_data),"Depois":display(r.after_data)}));
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data),"Auditoria");XLSX.writeFile(wb,"auditoria-"+start+"-"+end+".xlsx");
    await (supabase as any).rpc("log_system_activity",{_action:"EXPORT",_entity:"auditoria_excel"});
   }catch(e){setError(e instanceof Error?e.message:"Falha na exportação.");}
 };
 const print=()=>{
   const w=window.open("","_blank");if(!w){setError("Permita a abertura de janelas para imprimir.");return;}
   const doc=w.document;doc.title="Auditoria do Sistema";const h=doc.createElement("h1");h.textContent="Auditoria do Sistema — "+start+" a "+end;doc.body.append(h);
   for(const r of filtered){const p=doc.createElement("p");p.textContent=date(r.occurred_at)+" | "+r.actor_name+" | "+(labels[r.action]??r.action)+" | "+label(r.entity)+" | "+(r.record_id??"");doc.body.append(p);}
   w.print();void (supabase as any).rpc("log_system_activity",{_action:"EXPORT",_entity:"auditoria_pdf"});
 };
 if(!canReadFinancials(role))return <p className="p-6 text-muted-foreground">Auditoria restrita a Administradores e Sócios.</p>;
 return <ScreenShell section="Administração" title="Auditoria do Sistema" name="Auditoria do Sistema" subtitle="Histórico de movimentações, responsáveis e alterações." error={error} actions={<button className={btnOutline} onClick={()=>setRevision(v=>v+1)}><RefreshCw className="h-4 w-4"/>Atualizar</button>}>
 <div className="grid gap-3 sm:grid-cols-4">{[["Movimentações",filtered.length],["Inclusões",filtered.filter(r=>r.action==="INSERT").length],["Edições",filtered.filter(r=>r.action==="UPDATE").length],["Exclusões",filtered.filter(r=>r.action==="DELETE").length]].map(([name,count])=><Card key={name} className="p-4"><p className="text-sm text-muted-foreground">{name}</p><p className="mt-2 text-2xl font-semibold">{loading?"—":count}</p></Card>)}</div>
 <Card className="mt-5 space-y-4 p-4">
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
 <label className="grid gap-1 text-xs">Data inicial<input className={inputCls} type="date" value={start} onChange={e=>{setStart(e.target.value);reset();}}/></label>
 <label className="grid gap-1 text-xs">Data final<input className={inputCls} type="date" value={end} onChange={e=>{setEnd(e.target.value);reset();}}/></label>
 <label className="grid gap-1 text-xs">Movimentação<select className={inputCls} value={action} onChange={e=>{setAction(e.target.value);reset();}}><option value="">Todas</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label className="grid gap-1 text-xs">Módulo<select className={inputCls} value={entity} onChange={e=>{setEntity(e.target.value);reset();}}><option value="">Todos</option>{distinct("entity").map(k=><option key={k} value={k}>{label(k)}</option>)}</select></label>
 <label className="grid gap-1 text-xs">Responsável<select className={inputCls} value={actor} onChange={e=>{setActor(e.target.value);reset();}}><option value="">Todos</option>{Array.from(new Map(rows.map(r=>[r.actor_id??"system",r.actor_name]))).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {([{title:"Perfil",key:"actor_role",value:profile,set:setProfile},{title:"Empresa (ID)",key:"company_id",value:company,set:setCompany},{title:"Funcionário (ID)",key:"employee_id",value:employee,set:setEmployee}] as const).map(f=><label key={f.key} className="grid gap-1 text-xs">{f.title}<select className={inputCls} value={f.value} onChange={e=>{f.set(e.target.value);reset();}}><option value="">Todos</option>{distinct(f.key).map(k=><option key={k} value={k}>{f.key === "actor_role" ? auditRoleLabel(k) : k}</option>)}</select></label>)}
 <label className="grid gap-1 text-xs sm:col-span-2">Pesquisar<input className={inputCls} value={search} onChange={e=>{setSearch(e.target.value);reset();}} placeholder="Nome, registro ou alteração"/></label>
 </div><div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={grouped} onChange={e=>{setGrouped(e.target.checked);reset();}}/>Agrupar por transação</label><button className={btnOutline} disabled={loading||!filtered.length} onClick={()=>void exportExcel()}><Download className="h-4 w-4"/>Excel</button><button className={btnOutline} disabled={loading||!filtered.length} onClick={print}><Printer className="h-4 w-4"/>Imprimir / PDF</button></div>
 </Card>
 <Card className="mt-5 overflow-hidden"><div className="border-b p-4"><h2 className="font-semibold">Histórico de movimentações</h2><p className="text-xs text-muted-foreground">Registros desde a implantação. Dados sensíveis são protegidos.</p></div>
 {loading?<p className="p-6 text-center">Carregando...</p>:!groups.length?<p className="p-6 text-center text-muted-foreground">Nenhuma movimentação no período.</p>:groups.slice(page*50,page*50+50).map(([key,items])=><div key={key} className="border-b">
 {items.length>1&&<button className="w-full bg-muted/30 p-3 text-left text-sm font-medium" onClick={()=>setExpanded(v=>v.includes(key)?v.filter(x=>x!==key):[...v,key])}>{expanded.includes(key)?"−":"+"} {items.length} alterações na mesma transação · {date(items[0].occurred_at)} · {items[0].actor_name}</button>}
 {(items.length===1||expanded.includes(key))&&items.map(r=><button key={r.id} onClick={()=>setDetail(r)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-muted/30"><History className="h-4 w-4 shrink-0 text-muted-foreground"/><div className="min-w-0 flex-1"><p className="font-medium text-sm">{labels[r.action]??r.action} · {label(r.entity)}</p><p className="text-xs text-muted-foreground">{r.actor_name} · {date(r.occurred_at)} · {r.source}</p></div><span className="text-xs text-primary">Detalhes</span></button>)}</div>)}
 <div className="flex items-center justify-between p-4 text-xs"><button className={btnOutline} disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>Página {page+1} de {Math.max(1,Math.ceil(groups.length/50))}</span><button className={btnOutline} disabled={(page+1)*50>=groups.length} onClick={()=>setPage(p=>p+1)}>Próxima</button></div></Card>
 {detail&&<Modal title="Detalhes da movimentação" onClose={()=>setDetail(null)} footer={<button className={btnOutline} onClick={()=>setDetail(null)}>Fechar</button>}>
 <div className="space-y-2 text-sm"><p>{date(detail.occurred_at)} · {detail.actor_name} · {auditRoleLabel(detail.actor_role)}</p><p>{labels[detail.action]??detail.action} · {label(detail.entity)} · {detail.source}</p><p className="break-all text-xs text-muted-foreground">Registro: {detail.record_id??"—"} · Transação: {detail.transaction_id}</p></div>
 <div className="mt-4 space-y-3">{Array.from(new Set([...Object.keys(detail.before_data??{}),...Object.keys(detail.after_data??{})])).filter(k=>JSON.stringify(detail.before_data?.[k])!==JSON.stringify(detail.after_data?.[k])).map(k=><div key={k} className="rounded-lg border p-3"><p className="mb-2 text-sm font-semibold">{fields[k]??k.replaceAll("_"," ")}</p><div className="grid gap-3 sm:grid-cols-2"><div><p className="text-xs text-destructive">Antes</p><pre className="whitespace-pre-wrap break-all text-xs">{display(detail.before_data?.[k])}</pre></div><div><p className="text-xs text-primary">Depois</p><pre className="whitespace-pre-wrap break-all text-xs">{display(detail.after_data?.[k])}</pre></div></div></div>)}</div>
 </Modal>}
 </ScreenShell>;
}
