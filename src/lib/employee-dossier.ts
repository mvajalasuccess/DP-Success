// @ts-nocheck -- compact legacy code; strict index-signature checks disabled until refactor
import {expandAttendance} from "@/lib/historical-attendance-details";
import {pjDocumentCategories,pjCategory,pjCategoryLabel,pjDocKey,pjRecordCategory} from "@/lib/pj-document-categories";
import { balancesByEmployee, minutesToHours } from "@/lib/dp-model";
import { overtimeMinutes } from "@/lib/overtime-composition";
import {supabase} from "@/integrations/supabase/client";
import {fetchEmployeeCompensation} from "@/lib/api/employee-compensation";
const db=supabase as any;
export const dossierSections=[["identity","Dados cadastrais"],["summary","Resumo funcional"],["events","Histórico de ocorrências"],["medical","Atestados e declarações"],["absence","Faltas e folgas"],["docs","Documentos e vencimentos"],["uniform","Uniformes"],["keys","Chaves"],["equipment","Equipamentos e telefonia"],["access","Controle de acessos"],["returns","Histórico de devoluções e outros itens"],["career","Evolução funcional e salarial"],["bank","Banco de horas e pagamentos"],["timeline","Linha do tempo geral"]] as const;
type Section=typeof dossierSections[number][0];
type Row=Record<string,any>;
const esc=(v:unknown)=>String(v??"—").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const date=(v:unknown)=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10).split("-").reverse().join("/"):"—";
const money=(v:unknown)=>v==null?"—":Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const yn=(v:unknown)=>v===true?"Sim":v===false?"Não":"—";
const sig=(v:unknown)=>v==="signed"?"Sim":v==="not_applicable"?"Não se aplica":v==="pending"?"Não":"—";
const statuses:Record<string,string>={pending:"Pendente",delivered:"Entregue / ativo",not_applicable:"Não se aplica",returned:"Devolvido / revogado"};
const kinds:Record<string,string>={company_key:"Chave da empresa",box_key:"Chave do box",uniform:"Uniforme",phone:"Celular",sim:"Chip",notebook:"Notebook",door:"Acesso facial",alarm:"Alarme",other:"Outro"};
const movements:Record<string,string>={admissao:"Admissão",promocao:"Promoção",reajuste:"Reajuste salarial",dissidio:"Dissídio coletivo",cargo:"Mudança de cargo",departamento:"Mudança de departamento",merito:"Mérito",outro:"Outro"};
const order=["Pessoais","Contratação","Responsabilidades anuais","Medicina e Segurança do Trabalho","Recibos","Cartão de Ponto","Advertências","Vales avulsos, acordos diversos","Diversos"];
async function all(table:string,columns="*",employee?:string){const out:Row[]=[];for(let offset=0;;offset+=500){let q=db.from(table).select(columns);if(employee)q=q.eq("employee_id",employee);const {data,error}=await q.order("id").range(offset,offset+499);if(error)throw new Error(table+": "+error.message);out.push(...(data??[]));if(!data||data.length<500)return out;}}
const table=(headers:string[],rows:unknown[][])=>rows.length?'<table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table>':'<p class="empty">Nenhum registro encontrado.</p>';
const sortDate=(a:Row,b:Row,key:string)=>String(a[key]??"").localeCompare(String(b[key]??""));
const percent=(a:unknown,b:unknown)=>a!=null&&b!=null&&Number(a)>0?((Number(b)/Number(a)-1)*100).toLocaleString("pt-BR",{maximumFractionDigits:2})+"%":"—";
function recordedPaymentAmount(note: string, label: string): number | null {
  const field = note.split("|").map(value => value.trim()).find(value => value.startsWith(label + ":"));
  const amount = field?.slice(label.length + 1).trim().match(/^R\$\s*(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})(?:\s+\(|$)/);
  if (!amount) return null;
  const cents = Number(amount[1].replace(/\./g, "")) * 100 + Number(amount[2]);
  return Number.isSafeInteger(cents) ? cents : null;
}

export async function buildDossier(employeeId:string,sections:Section[],range?:{start:string;end:string},includeCid=false){
 const allowed=new Set(sections);const inRange=(d:unknown)=>!range||typeof d==="string"&&d.slice(0,10)>=range.start&&d.slice(0,10)<=range.end;
 const {data:employee,error}=await db.from("employees").select("id,full_name,status,hire_date,termination_date,birth_date,gender,companies(name),positions(name),departments(name),work_schedules(name)").eq("id",employeeId).single();if(error||!employee)throw new Error(error?.message||"Funcionário não encontrado.");
 const compensation=await fetchEmployeeCompensation(employeeId,true);
 const e={...employee,salary:compensation[0]?.salary??null,pension_amount:compensation[0]?.pension_amount??0};
 const needs=(...s:Section[])=>s.some(v=>allowed.has(v));
 const [events0,docs0,rules,catalog,assets0,career0,positions,departments]=await Promise.all([
  needs("events","summary","timeline")?all("employee_life_events","*",employeeId):[],
  needs("docs","summary","timeline")?all("employee_document_records","*",employeeId):[],
  needs("docs","summary")?all("employee_document_requirements","*",employeeId):[],
  needs("docs","summary")?all("employee_document_catalog"):[],
  needs("uniform","keys","equipment","access","returns","summary","timeline")?all("employee_asset_access","*",employeeId):[],
  needs("career","summary","timeline")?all("employee_career_history","*",employeeId):[],
  needs("career")?all("positions","id,name"):[],
  needs("career")?all("departments","id,name"):[],
 ]);
 const attendanceNeeded=needs("medical","absence","summary","timeline");
 const [certs0,occ0,base0,periods]=attendanceNeeded?await Promise.all([
  needs("medical","summary","timeline")?all("medical_certificates","id,employee_id,start_date,end_date,days,certificate_type,cid,notes",employeeId):[],
  all("occurrences","id,employee_id,period_id,occurrence_date,end_date,quantity,unit,justification,notes,occurrence_types(name,code)",employeeId),
  all("historical_kpi_data","id,employee_id,period_id,period_start,period_end,reference_year,reference_month,absence_quantity,certificate_minutes,declaration_minutes",employeeId),
  all("time_periods","id,start_date,end_date"),
 ]):[[],[],[],[]];
 const annotations:Row[]=[];for(let i=0;i<base0.length;i+=100){const {data,error}=await db.from("historical_kpi_annotations").select("historical_kpi_data_id,certificate_type,certificate_cid,declaration_observation,certificate_display_start,certificate_display_end,certificate_display_days,certificate_display_notes,declaration_display_start,declaration_display_end,declaration_display_minutes,declaration_display_reason,certificate_details,declaration_details,absence_display_date,absence_display_end_date,absence_display_type,absence_display_quantity,absence_display_justification,absence_display_notes").in("historical_kpi_data_id",base0.slice(i,i+100).map(r=>r.id));if(error)throw new Error("Histórico complementar: "+error.message);annotations.push(...(data??[]));}
 const periodMap=new Map(periods.map(p=>[p.id,p]));
 const overlap=(a:unknown,b:unknown)=>!range||typeof a==="string"&&typeof b==="string"&&a<=range.end&&b>=range.start;
 const hours=(minutes:number)=>{const m=Math.max(0,Math.round(minutes));return String(Math.floor(m/60)).padStart(2,"0")+"h"+String(m%60).padStart(2,"0");};
 const num=(v:unknown)=>Number(v??0).toLocaleString("pt-BR",{maximumFractionDigits:2});
 const certType=(v:unknown)=>({medico:"Médico",odontologico:"Odontológico",acompanhamento:"Acompanhamento",outro:"Outro"} as Record<string,string>)[String(v)]??(v||"Tipo não informado");
 const absenceNames:Record<string,string>={folga_abonada:"Folga abonada",folga_descontada:"Folga descontada",falta_justificada:"Falta c/ justificativa",falta_injustificada:"Falta s/ justificativa"};
 const certs=certs0.filter(r=>overlap(r.start_date,r.end_date||r.start_date)).sort((a,b)=>sortDate(a,b,"start_date"));
 const declarations=occ0.filter(r=>r.occurrence_types?.code==="declaracao_horas"&&inRange(r.occurrence_date));
 const absences=occ0.filter(r=>Object.prototype.hasOwnProperty.call(absenceNames,r.occurrence_types?.code??"")&&overlap(r.occurrence_date,r.end_date||r.occurrence_date));
 const historical:Row[]=base0.map(r=>{const p=periodMap.get(r.period_id);const iso=(d:Date)=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");const exceptional=Number(r.reference_year)===2026&&Number(r.reference_month)===1;return {...r,...annotations.find(a=>a.historical_kpi_data_id===r.id),start:exceptional?"2025-12-11":r.period_start||p?.start_date||iso(new Date(r.reference_year,r.reference_month-2,21)),end:exceptional?"2026-01-20":r.period_end||p?.end_date||iso(new Date(r.reference_year,r.reference_month-1,20))};});
 // Consolidated BASE hours are not individual events. Where an operational record
 // overlaps the same competence, retain it separately and flag the aggregate rather than adding both.
 const hc=expandAttendance(historical.filter(r=>Number(r.certificate_minutes)>0),"atestado").filter(r=>overlap(r.certificate_display_start||r.start,r.certificate_display_end||r.end)).sort((a,b)=>String(a.certificate_display_start||a.start).localeCompare(String(b.certificate_display_start||b.start)));
 const hd=expandAttendance(historical.filter(r=>Number(r.declaration_minutes)>0),"declaracao").filter(r=>overlap(r.declaration_display_start||r.start,r.declaration_display_end||r.end)).sort((a,b)=>String(a.declaration_display_start||a.start).localeCompare(String(b.declaration_display_start||b.start)));
 const ha=historical.filter(r=>Number(r.absence_quantity)>0&&overlap(r.absence_display_date||r.start,r.absence_display_end_date||r.end));
 const certConflict=(r:Row)=>certs0.some(x=>x.start_date<=(r.certificate_display_end||r.end)&&(x.end_date||x.start_date)>=(r.certificate_display_start||r.start));
 const declConflict=(r:Row)=>occ0.some(x=>x.occurrence_types?.code==="declaracao_horas"&&x.occurrence_date>=(r.declaration_display_start||r.start)&&x.occurrence_date<=(r.declaration_display_end||r.end));
 const absConflict=(r:Row)=>occ0.some(x=>["falta_justificada","falta_injustificada"].includes(x.occurrence_types?.code)&&x.occurrence_date<=r.end&&(x.end_date||x.occurrence_date)>=r.start);
 const certDays=certs.reduce((s,r)=>s+Number(r.days??0),0)+hc.filter(r=>!certConflict(r)).reduce((s,r)=>s+Number(r.certificate_display_days??0),0);
 const declMinutes=declarations.reduce((s,r)=>s+Math.round(Number(r.quantity??0)*60),0)+hd.filter(r=>!declConflict(r)).reduce((s,r)=>s+Number(r.declaration_display_minutes??r.declaration_minutes),0);
 const sumAbs=(code:string)=>absences.filter(r=>r.occurrence_types?.code===code).reduce((s,r)=>s+Number(r.quantity??0),0);
 const historicalAbs=ha.filter(r=>!absConflict(r)).reduce((s,r)=>s+Number(r.absence_display_quantity??r.absence_quantity),0);
 const events=events0.filter(r=>inRange(r.event_date)).sort((a,b)=>sortDate(a,b,"event_date"));
 const docs=docs0.filter(r=>!range||inRange(r.last_completed_on)||inRange(r.due_date)||(!r.last_completed_on&&!r.due_date)).sort((a,b)=>String(a.document_name).localeCompare(String(b.document_name),"pt-BR")||sortDate(a,b,"last_completed_on"));
 const assets=assets0.filter(r=>!range||inRange(r.delivered_on)||inRange(r.returned_on)||(!r.delivered_on&&!r.returned_on));
 const career=career0.filter(r=>inRange(r.effective_date)).sort((a,b)=>sortDate(a,b,"effective_date")||sortDate(a,b,"created_at"));
 const name=(rows:Row[],id:unknown)=>rows.find(r=>r.id===id)?.name??"—";
 const initial=career0.filter(r=>r.movement_type==="admissao").sort((a,b)=>sortDate(a,b,"effective_date"))[0]?.new_salary;
 const currentDate=today();const inactive=e.status==="inativo"||Boolean(e.termination_date&&e.termination_date<=currentDate);
 const activeEvents=events.filter(r=>r.status!=="void");
 const docMatches=(c:Row,r:Row)=>r.catalog_id===c.id||(!r.catalog_id&&!r.is_custom&&r.document_name===c.name);
 const standard=(r:Row)=>r.is_custom?yn(r.is_standard):yn(rules.find(x=>x.catalog_id===r.catalog_id)?.is_applicable??true);
 const pendingCatalog=catalog.filter(c=>c.active&&(rules.find(r=>r.catalog_id===c.id)?.is_applicable??true)&&!docs0.some(r=>docMatches(c,r)));
 const latestDocs=new Map<string,Row>();for(const r of docs0){const key=r.catalog_id||String(r.category)+"::"+String(r.document_name).toLowerCase();const prev=latestDocs.get(key);if(!prev||String(r.last_completed_on??r.created_at??"")>=String(prev.last_completed_on??prev.created_at??""))latestDocs.set(key,r);}
 const pendingDocs=[...latestDocs.values()].filter(r=>r.delivery_status==="not_delivered"||r.has_documentation===false||r.signature_status==="pending").length+pendingCatalog.length;
 const expired=[...latestDocs.values()].filter(r=>!r.no_due_date&&r.due_date&&r.due_date<currentDate).length;
 const parts:string[]=[];let n=0;const add=(key:Section,body:string)=>{if(allowed.has(key))parts.push('<section><h2>'+String(++n).padStart(2,"0")+'. '+esc(dossierSections.find(x=>x[0]===key)?.[1])+'</h2>'+body+'</section>');};
 const tiles=(values:unknown[][])=>'<div class="tiles">'+values.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join("")+'</div>';
 const tenure=()=>{if(!e.hire_date)return "—";const a=new Date(e.hire_date+"T12:00:00Z"),b=new Date((e.termination_date||currentDate)+"T12:00:00Z");let m=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth()-(b.getUTCDate()<a.getUTCDate()?1:0);if(m<0)return "—";return Math.floor(m/12)+" ano(s) e "+m%12+" mês(es)";};
 add("identity",table(["Informação","Dados atuais"],[["Funcionário",e.full_name],["Empresa",e.companies?.name],["Admissão",date(e.hire_date)],["Desligamento",date(e.termination_date)],["Cargo",e.positions?.name],["Departamento",e.departments?.name],["Jornada / escala",e.work_schedules?.name],["Salário atual",money(e.salary)],["Nascimento",date(e.birth_date)],["Sexo",e.gender],["Situação",inactive?"Desligado":"Ativo"],["Tempo de empresa",tenure()]]));
 add("summary",'<p class="hint">Ocorrências e promoções no período selecionado; situação documental e patrimônio atuais, independentemente do período.</p>'+tiles([["Ocorrências positivas",activeEvents.filter(r=>r.direction==="positive").length],["Ocorrências negativas",activeEvents.filter(r=>r.direction==="negative").length],["Promoções",career.filter(r=>r.movement_type==="promocao").length],["Evolução salarial acumulada",percent(initial,e.salary)],["Documentos vencidos",expired],["Documentos pendentes",pendingDocs],["Equipamentos ativos",assets0.filter(r=>r.status==="delivered"&&["phone","sim","notebook"].includes(r.kind)).length],["Acessos ativos",assets0.filter(r=>r.status==="delivered"&&["door","alarm"].includes(r.kind)).length],["Dias de atestado informados",num(certDays)],["Horas de declaração",hours(declMinutes)],["Dias de faltas (individuais)",num(sumAbs("falta_justificada")+sumAbs("falta_injustificada"))],["Dias de faltas (consolidado sem sobreposição)",num(historicalAbs)]]));
 add("events",table(["Data","Categoria / ocorrência","Tipo / pontos","Observações"],events.map(r=>[date(r.event_date),r.category+" · "+r.title,(r.status==="void"?"Anulada · ":"")+({positive:"Positiva",negative:"Negativa",neutral:"Informativa"}[String(r.direction)]??r.direction)+" · "+(r.direction==="negative"?-Math.abs(Number(r.score)):Number(r.score))+(r.is_star?" · Destaque":""),r.description])));
 const withCid=(headers:string[],rows:unknown[][])=>table(includeCid?[...headers,"CID"]:headers,rows.map(r=>includeCid?r:r.slice(0,-1)));
 add("medical",tiles([["Atestados individuais",certs.length+hc.filter(r=>r.detail&&!certConflict(r)).length],["Dias de atestado informados",num(certDays)],["Horas de declaração",hours(declMinutes)],["Horas de atestado (consolidado sem sobreposição)",hours([...new Map(hc.filter(r=>!certConflict(r)).map(r=>[r.id,Number(r.certificate_minutes)])).values()].reduce((s,v)=>s+v,0))]])+
 '<h3>Atestados</h3>'+withCid(["Início","Fim","Dias","Tipo","Observações"],certs.map(r=>[date(r.start_date),date(r.end_date),num(r.days),certType(r.certificate_type),r.notes,r.cid]))+
 '<h3>Declarações</h3>'+table(["Data","Horas abonadas","Tipo / observações"],declarations.sort((a,b)=>sortDate(a,b,"occurrence_date")).map(r=>[date(r.occurrence_date),hours(Number(r.quantity??0)*60),r.notes]))+
 (hc.length||hd.length?'<h3>Histórico de atestados e declarações</h3><p class="hint">As datas reais preenchidas no histórico são priorizadas; quando ausentes, é indicada a competência original. Os totais históricos de cálculo permanecem inalterados. Possíveis sobreposições não são somadas aos indicadores.</p>':'')+
 (hc.length?withCid(["Início / fim","Dias","Horas","Categoria","Observações","Conferência"],hc.map(r=>[(r.certificate_display_start?date(r.certificate_display_start)+" a "+date(r.certificate_display_end):"Competência: "+date(r.start)+" a "+date(r.end)),r.certificate_display_days??"—",r.detail?"—":hours(Number(r.certificate_minutes)),certType(r.certificate_type),r.certificate_display_notes,certConflict(r)?"Possível sobreposição":r.certificate_display_start?"Data informada":"Consolidado",r.certificate_cid])):"")+
 (hd.length?table(["Início / fim","Horas abonadas","Categoria","Observações","Conferência"],hd.map(r=>[(r.declaration_display_start?date(r.declaration_display_start)+" a "+date(r.declaration_display_end):"Competência: "+date(r.start)+" a "+date(r.end)),hours(Number(r.declaration_display_minutes??r.declaration_minutes)),r.declaration_display_reason,r.declaration_observation,declConflict(r)?"Possível sobreposição":r.declaration_display_start?"Data informada":"Consolidado"])):""));
 add("absence",tiles([["Faltas com justificativa",num(sumAbs("falta_justificada"))+" dias"],["Faltas sem justificativa",num(sumAbs("falta_injustificada"))+" dias"],["Folgas abonadas",num(sumAbs("folga_abonada"))+" dias"],["Folgas descontadas",num(sumAbs("folga_descontada"))+" dias"]])+
 table(["Início","Fim","Tipo","Quantidade","Justificativa / observações"],absences.sort((a,b)=>sortDate(a,b,"occurrence_date")).map(r=>[date(r.occurrence_date),date(r.end_date||r.occurrence_date),absenceNames[r.occurrence_types?.code],num(r.quantity)+" "+(r.unit||"dias"),[r.justification,r.notes].filter(Boolean).join("\n")||"—"]))+
 (ha.length?'<h3>Histórico consolidado de faltas</h3><p class="hint">Total sem possível sobreposição: '+esc(num(historicalAbs))+' dias. Os totais por competência não são distribuídos em datas fictícias.</p>'+table(["Início / competência","Fim","Tipo","Dias","Justificativa / observações"],ha.map(r=>[date(r.absence_display_date||r.start),date(r.absence_display_end_date||r.end),r.absence_display_type||"Falta (classificação não informada)",num(r.absence_display_quantity??r.absence_quantity),[r.absence_display_justification,r.absence_display_notes,absConflict(r)?"Possível sobreposição; não somado":null].filter(Boolean).join("\n")||"—"])):""));
 const docRows=docs.map(r=>({category:r.category||catalog.find(c=>c.id===r.catalog_id)?.category||"Diversos",cells:[r.document_name,standard(r),r.delivery_status==="delivered"?"Entregue":r.delivery_status==="not_delivered"?"Pendente":"—",sig(r.signature_status),date(r.last_completed_on),r.no_due_date?"Sem vencimento":date(r.due_date),r.notes]}));
 for(const c of catalog.filter(c=>c.active&&!docs0.some(r=>docMatches(c,r))))docRows.push({category:c.category||"Diversos",cells:[c.name,yn(rules.find(r=>r.catalog_id===c.id)?.is_applicable??true),"Sem registro","—","—","—","—"]});
 const cats=[...new Set(docRows.map(r=>r.category))].sort((a,b)=>(order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99)||a.localeCompare(b,"pt-BR"));
 add("docs",cats.length?cats.map(c=>'<h3>'+esc(c)+'</h3>'+table(["Documento","Padrão","Entrega","Assinado","Realização","Vencimento","Observações"],docRows.filter(r=>r.category===c).map(r=>r.cells))).join(""):'<p class="empty">Nenhum documento registrado.</p>');
 const assetTable=(rows:Row[])=>table(["Descrição","Qtd.","Código / número","Situação","Entrega / liberação","Devolução / revogação","Observações"],rows.map(r=>[r.item_name,r.quantity,r.identifier,statuses[r.status],date(r.delivered_on),date(r.returned_on),r.notes]));
 add("uniform",assetTable(assets.filter(r=>r.kind==="uniform")));
 add("keys",assetTable(assets.filter(r=>["company_key","box_key"].includes(r.kind))));
 add("equipment",assetTable(assets.filter(r=>["phone","sim","notebook"].includes(r.kind))));
 add("access",assetTable(assets.filter(r=>["door","alarm"].includes(r.kind))));
 add("returns",(inactive?'<h3>Pendências atuais de desligamento</h3>'+assetTable(assets0.filter(r=>r.status==="delivered")):"")+'<h3>Devoluções e revogações</h3>'+assetTable(assets.filter(r=>r.status==="returned"))+'<h3>Outros itens</h3>'+assetTable(assets.filter(r=>r.kind==="other")));
 const salarySeries=career.filter(r=>r.new_salary!=null);
 const chart=()=>{if(!salarySeries.length)return '<p class="empty">Sem salários históricos registrados.</p>';const values=salarySeries.map(r=>Number(r.new_salary));const min=Math.min(...values),max=Math.max(...values);const pts=values.map((v,i)=>[55+(salarySeries.length===1?225:i*450/(salarySeries.length-1)),120-(v-min)/(max-min||1)*90]);return '<svg viewBox="0 0 550 165" role="img" aria-label="Evolução salarial"><path d="M55 15V120H510" stroke="#a8beb8" fill="none"/><text x="4" y="25">'+esc(money(max))+'</text><text x="4" y="120">'+esc(money(min))+'</text><polyline fill="none" stroke="#079a7b" stroke-width="2.5" points="'+pts.map(p=>p.join(",")).join(" ")+'"/>'+pts.map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3" fill="#079a7b"/>').join("")+'<text x="55" y="145">'+esc(date(salarySeries[0].effective_date))+'</text><text text-anchor="end" x="510" y="145">'+esc(date(salarySeries[salarySeries.length-1].effective_date))+'</text></svg>';};
 if (needs("bank")) {
  const [balances, bankMovements] = await Promise.all([
   balancesByEmployee(employeeId),
   all("bank_hours","id,employee_id,kind,period_id,entry_date,minutes,justification",employeeId),
  ]);
  const reversedIds = new Set(bankMovements.flatMap(row => {
   const match = row.kind === "ajuste" && String(row.justification ?? "").match(/^\[ESTORNO DO PAGAMENTO ([\w-]+)\]/);
   return match ? [match[1]] : [];
  }));
  const selectedBalances = balances.filter(({period}) =>
   period.start_date <= currentDate &&
   (!e.termination_date || e.termination_date >= period.start_date) &&
   (!e.hire_date || e.hire_date <= period.end_date) && overlap(period.start_date,period.end_date));
  const payments = bankMovements.filter(row => row.kind === "pagamento_he" && inRange(row.entry_date))
   .sort((a,b) => sortDate(a,b,"entry_date")).map(row => {
    const note = String(row.justification ?? "");
    const reversed = note.startsWith("[ESTORNADO]") || reversedIds.has(row.id);
    const total = recordedPaymentAmount(note,"Valor");
    const dsr = recordedPaymentAmount(note,"DSR");
    const overtime = recordedPaymentAmount(note,"Base DSR") ?? (dsr === null ? total : null);
    return {row,reversed,total,dsr,overtime};
   });
  const activePayments = payments.filter(payment => !payment.reversed);
  const knownPayments = activePayments.filter(payment => payment.total !== null);
  const totalPaid = knownPayments.reduce((sum,payment) => sum + (payment.total ?? 0),0);
  const displayMoney = (cents: number | null) => cents === null ? "—" : money(cents / 100);
  const last = selectedBalances.at(-1);
  const balanceTable = table(["Competência","Saldo anterior","Créditos registrados","Débitos","Ajustes","Horas baixadas","Saldo acumulado"],
   selectedBalances.map(({period,composition,adjustment,monthBalance,paymentMinutes,accumulated}) => [
    date(period.start_date)+" a "+date(period.end_date),minutesToHours(accumulated-monthBalance+paymentMinutes,true),
    minutesToHours(overtimeMinutes(composition)),minutesToHours(composition.debit),
    minutesToHours(adjustment,true),minutesToHours(paymentMinutes),minutesToHours(accumulated,true),
   ]));
  const paymentTable = table(["Data do pagamento","Competência","Horas","Valor das HE","DSR","Total registrado","Situação"],
   payments.map(({row,reversed,total,dsr,overtime}) => {
    const period = balances.find(balance => balance.period.id === row.period_id)?.period;
    return [date(row.entry_date),period?date(period.start_date)+" a "+date(period.end_date):"—",
     minutesToHours(Math.abs(Number(row.minutes) || 0)),displayMoney(overtime),displayMoney(dsr),displayMoney(total),
     reversed?"Estornado":total===null?"Valor indisponível":"Registrado"];
   }));
  add("bank",tiles([
   ["Saldo na última competência exibida",last?minutesToHours(last.accumulated,true):"—"],
   ["Valor pago registrado no período",knownPayments.length?displayMoney(totalPaid):"—"],
  ])+'<h3>Saldo por competência</h3>'+balanceTable+
   '<p class="hint">O saldo segue as regras do Banco de Horas. Cada linha apresenta a competência inteira.</p>'+
   '<h3>Pagamentos de horas extras</h3>'+paymentTable+
   (knownPayments.length < activePayments.length ? '<p class="hint">O total em reais inclui os pagamentos com valor disponível.</p>' : ""));
 }
 add("career",tiles([["Salário na admissão",money(initial)],["Salário atual",money(e.salary)],["Evolução acumulada",percent(initial,e.salary)]])+chart()+table(["Vigência / movimentação","Salário anterior / novo","Aumento","Cargo / departamento","Situação / observações"],career.map(r=>[date(r.effective_date)+" · "+movements[r.movement_type],r.new_salary==null?"—":money(r.previous_salary)+" → "+money(r.new_salary),percent(r.previous_salary,r.new_salary),[r.new_position_id?"Cargo: "+name(positions,r.previous_position_id)+" → "+name(positions,r.new_position_id):"",r.new_department_id?"Departamento: "+name(departments,r.previous_department_id)+" → "+name(departments,r.new_department_id):""].filter(Boolean).join("\n")||"—",(r.applied_at?"Aplicado":r.effective_date>currentDate?"Programado":"Histórico / não aplicado")+(r.notes?"\n"+r.notes:"")])));
 const timeline:{d:string;title:string;detail:string}[]=[];const push=(d:unknown,title:string,detail:string)=>{if(typeof d==="string"&&inRange(d))timeline.push({d:d.slice(0,10),title,detail});};
 push(e.hire_date,"Admissão","Início do vínculo cadastrado");push(e.termination_date,"Desligamento","Término do vínculo cadastrado");
 events.forEach(r=>push(r.event_date,"Ocorrência · "+r.title,r.category+(r.description?" · "+r.description:"")));
 docs.forEach(r=>push(r.last_completed_on,"Documento · "+r.document_name,r.notes||"Realização registrada"));
 assets.forEach(r=>{push(r.delivered_on,["door","alarm"].includes(r.kind)?"Liberação de acesso":"Entrega",r.item_name+" · "+r.quantity+" un.");push(r.returned_on,["door","alarm"].includes(r.kind)?"Revogação de acesso":"Devolução",r.item_name+" · "+r.quantity+" un.");});
 certs.forEach(r=>push(r.start_date,"Atestado",num(r.days)+" dia(s)"));
 declarations.forEach(r=>push(r.occurrence_date,"Declaração",hours(Number(r.quantity??0)*60)));
 absences.forEach(r=>push(r.occurrence_date,absenceNames[r.occurrence_types?.code],num(r.quantity)+" "+(r.unit||"dias")));
 hc.filter(r=>!certConflict(r)).forEach(r=>push(r.certificate_display_start||r.end,r.certificate_display_start?"Atestado":"Atestados — total por competência",(r.certificate_display_days!=null?num(r.certificate_display_days)+" dia(s)":hours(Number(r.certificate_minutes)))+" · "+date(r.certificate_display_start||r.start)+" a "+date(r.certificate_display_end||r.end)));
 hd.filter(r=>!declConflict(r)).forEach(r=>push(r.declaration_display_start||r.end,r.declaration_display_start?"Declaração":"Declarações — total por competência",hours(Number(r.declaration_display_minutes??r.declaration_minutes))));
 ha.filter(r=>!absConflict(r)).forEach(r=>push(r.absence_display_date||r.end,"Faltas — total por competência",num(r.absence_display_quantity??r.absence_quantity)+" dias"));
 career.forEach(r=>push(r.effective_date,movements[r.movement_type]||"Movimentação",r.new_salary==null?r.notes||"Alteração funcional":money(r.previous_salary)+" → "+money(r.new_salary)+(r.notes?" · "+r.notes:"")));
 add("timeline",table(["Data","Evento","Detalhes"],timeline.sort((a,b)=>a.d.localeCompare(b.d)).map(r=>[date(r.d),r.title,r.detail])));
 const marginName=Array.from("DP SUCCESS · "+String(e.full_name)).map(ch=>"\\"+ch.codePointAt(0)!.toString(16)+" ").join("");const nameLabel=esc(e.full_name);return {title:"Dossiê funcional - "+e.full_name,html:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Dossiê funcional - '+nameLabel+'</title><style>@page{size:A4 portrait;margin:22mm 13mm 21mm;@top-left{content:"'+marginName+'";font:8pt Arial,sans-serif;color:#526c66;vertical-align:bottom;padding-bottom:3mm;border-bottom:1px solid #d9e9e4}@bottom-left{content:"Confidencial · Uso interno RH/DP";font:8pt Arial,sans-serif;color:#526c66;vertical-align:top;padding-top:4mm}@bottom-right{content:"Página " counter(page) " de " counter(pages);font:8pt Arial,sans-serif;color:#526c66;vertical-align:top;padding-top:4mm}}*{box-sizing:border-box}body{margin:0;font:10pt/1.45 Arial,sans-serif;color:#163831;print-color-adjust:exact;-webkit-print-color-adjust:exact}header{background:#123b3a;color:white;padding:16px 20px;border-radius:5px;break-inside:avoid}header small{color:#93e5d1;letter-spacing:1.5px;font-weight:bold}h1{font-size:22pt;margin:7px 0}h2{font-size:13pt;color:#075c50;border-bottom:2px solid #06caa0;padding-bottom:5px;margin:21px 0 9px;break-after:avoid}h3{font-size:10.5pt;margin:12px 0 5px;break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:10px}thead{display:table-header-group}th{background:#dff7f0;color:#123b3a;text-align:left;font-size:8pt;line-height:1.35}td,th{padding:6px;border-bottom:1px solid #dce9e4;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}td{font-size:8.5pt;line-height:1.45}tbody tr:nth-child(even){background:#f6faf9}tr{break-inside:avoid}.tiles{display:grid;grid-template-columns:repeat(2,1fr);gap:7px;margin:10px 0;break-inside:avoid}.tiles div{padding:10px;border:1px solid #d9e9e4;background:#f5faf8}.tiles span{display:block;color:#526c66;font-size:9pt}.tiles strong{font-size:16pt}.hint,.empty{color:#526c66;font-size:9pt}.meta{padding:9px;background:#edf8f4;margin:8px 0}svg{width:100%;max-height:160px;break-inside:avoid}svg text{font:9px Arial;fill:#526c66}</style></head><body><header><small>DP SUCCESS · RH · DP · GESTÃO</small><h1>Dossiê Funcional do Colaborador</h1><div>'+nameLabel+'</div></header><div class="meta">Empresa: '+esc(e.companies?.name)+' · Emissão: '+date(currentDate)+'<br>Período: '+esc(range?date(range.start)+" a "+date(range.end):"Histórico completo registrado")+'</div>'+parts.join("")+'<p class="hint">Relatório baseado nos registros disponíveis no sistema. Ausência de registro não comprova ausência de evento.</p></body></html>'};
}
export const pjDossierSections=[["identity","Dados cadastrais"],["summary","Resumo contratual"],["docs","Documentos e vencimentos"],["recess","Recessos programados e realizados"],["timeline","Linha do tempo geral"]] as const;
export async function buildPjDossier(id:string,sections:string[],range?:{start:string;end:string}){
 const {data:p,error}=await db.from("pj_people").select("id,full_name,status,start_date,end_date,birth_date,cnpj,activity,companies(name)").eq("id",id).single();if(error||!p)throw Error(error?.message||"Prestador não encontrado");
 async function personRows(t:string){const result:Row[]=[];for(let offset=0;;offset+=500){const {data,error}=await db.from(t).select("*").eq("person_id",id).order("id").range(offset,offset+499);if(error)throw Error(error.message);result.push(...(data??[]));if(!data||data.length<500)return result;}}
 const [docs,catalog,rules,recess]=await Promise.all([personRows("pj_documents"),all("pj_document_catalog"),personRows("pj_document_requirements"),personRows("pj_recesses")]);
 const currentDate=today();const inRange=(d:unknown)=>!range||typeof d==="string"&&d.slice(0,10)>=range.start&&d.slice(0,10)<=range.end;
 const rule=(id:string)=>rules.find(r=>r.catalog_id===id)?.is_applicable??true;
 const matches=(d:Row,c:Row)=>pjRecordCategory(d.category,d.document_name)===pjCategory(c.category)&&pjDocKey(d.document_name)===pjDocKey(c.name);
 const missing=catalog.filter(c=>c.active&&pjRecordCategory(c.category,c.name)!=="NFs"&&!docs.some(d=>matches(d,c)));
 const selected=docs.filter(d=>!range||inRange(d.completed_on)||inRange(d.due_date)||(!d.completed_on&&!d.due_date));
 const breaks=recess.filter(r=>!range||r.start_date&&r.end_date&&r.start_date<=range.end&&r.end_date>=range.start||!r.start_date&&inRange(r.acquisition_start));
 const parts:string[]=[];let n=0;const add=(key:string,body:string)=>{if(sections.includes(key))parts.push('<section><h2>'+String(++n).padStart(2,"0")+'. '+esc(pjDossierSections.find(x=>x[0]===key)?.[1])+'</h2>'+body+'</section>');};
 const tiles=(values:unknown[][])=>'<div class="tiles">'+values.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join("")+'</div>';
 add("identity",table(["Informação","Dados atuais"],[["Prestador",p.full_name],["Vínculo","PJ"],["Empresa",p.companies?.name],["CNPJ",p.cnpj],["Atividade",p.activity],["Início contratual",date(p.start_date)],["Encerramento",date(p.end_date)],["Nascimento",date(p.birth_date)],["Situação",p.status==="ativo"?"Ativo":"Encerrado"]]));
 add("summary",tiles([["Documentos registrados",selected.length],["Documentos padrão sem registro",missing.filter(c=>rule(c.id)).length],["Registros vencidos",docs.filter(d=>!d.no_due_date&&d.due_date&&d.due_date<currentDate).length],["Recessos registrados",breaks.filter(r=>r.start_date&&r.end_date).length]]));
 add("docs",pjDocumentCategories.map(cat=>{const rows=selected.filter(d=>pjRecordCategory(d.category,d.document_name)===cat).map(d=>[d.document_name,yn(cat==="NFs"?false:d.is_standard),sig(d.signature_status),date(d.completed_on),d.no_due_date?"Sem vencimento":date(d.due_date),d.notes]);for(const item of missing.filter(c=>pjCategory(c.category)===cat))rows.push([item.name,yn(rule(item.id)),"Sem registro","—","—","—"]);rows.sort((a,b)=>String(a[0]).localeCompare(String(b[0]),"pt-BR"));return '<h3>'+esc(pjCategoryLabel(cat))+'</h3>'+table(["Documento","Padrão?","Assinado?","Realização","Vencimento","Observações"],rows);}).join(""));
 add("recess",table(["Período aquisitivo","Período concessivo","Início","Fim","Dias","Situação / observações"],breaks.map(r=>[date(r.acquisition_start)+" a "+date(r.acquisition_end),date(r.concession_start)+" a "+date(r.concession_end),date(r.start_date),date(r.end_date),r.days_quantity??"—",(r.completed?"Concluído":"Em acompanhamento")+(r.notes?" · "+r.notes:"")])));
 const timeline:{d:string;title:string;detail:string}[]=[];const push=(d:unknown,title:string,detail:string)=>{if(typeof d==="string"&&inRange(d))timeline.push({d,title,detail});};
 push(p.start_date,"Início contratual","Vínculo PJ");push(p.end_date,"Encerramento contratual","Vínculo PJ");selected.forEach(d=>push(d.completed_on,"Documento",d.document_name));breaks.forEach(r=>{push(r.start_date,"Início de recesso",r.notes||"");push(r.end_date,"Fim de recesso",r.notes||"");});
 add("timeline",table(["Data","Evento","Detalhes"],timeline.sort((a,b)=>a.d.localeCompare(b.d)).map(r=>[date(r.d),r.title,r.detail])));
 const marginName=Array.from("DP SUCCESS · "+String(p.full_name)).map(ch=>"\\"+ch.codePointAt(0)!.toString(16)+" ").join("");const nameLabel=esc(p.full_name);return {title:"Dossiê PJ - "+p.full_name,html:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Dossiê PJ - '+nameLabel+'</title><style>@page{size:A4 portrait;margin:22mm 13mm 21mm;@top-left{content:"'+marginName+'";font:8pt Arial,sans-serif;color:#526c66;vertical-align:bottom;padding-bottom:3mm;border-bottom:1px solid #d9e9e4}@bottom-left{content:"Confidencial · Uso interno RH/DP";font:8pt Arial,sans-serif;color:#526c66;vertical-align:top;padding-top:4mm}@bottom-right{content:"Página " counter(page) " de " counter(pages);font:8pt Arial,sans-serif;color:#526c66;vertical-align:top;padding-top:4mm}}*{box-sizing:border-box}body{margin:0;font:10pt/1.45 Arial,sans-serif;color:#163831;print-color-adjust:exact;-webkit-print-color-adjust:exact}header{background:#123b3a;color:white;padding:16px 20px;border-radius:5px;break-inside:avoid}header small{color:#93e5d1;letter-spacing:1.5px;font-weight:bold}h1{font-size:22pt;margin:7px 0}h2{font-size:13pt;color:#075c50;border-bottom:2px solid #06caa0;padding-bottom:5px;margin:21px 0 9px;break-after:avoid}h3{font-size:10.5pt;margin:12px 0 5px;break-after:avoid}table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:10px}thead{display:table-header-group}th{background:#dff7f0;color:#123b3a;text-align:left;font-size:8pt;line-height:1.35}td,th{padding:6px;border-bottom:1px solid #dce9e4;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}td{font-size:8.5pt;line-height:1.45}tbody tr:nth-child(even){background:#f6faf9}tr{break-inside:avoid}.tiles{display:grid;grid-template-columns:repeat(2,1fr);gap:7px;margin:10px 0;break-inside:avoid}.tiles div{padding:10px;border:1px solid #d9e9e4;background:#f5faf8}.tiles span{display:block;color:#526c66;font-size:9pt}.tiles strong{font-size:16pt}.hint,.empty{color:#526c66;font-size:9pt}.meta{padding:9px;background:#edf8f4;margin:8px 0}svg{width:100%;max-height:160px;break-inside:avoid}svg text{font:9px Arial;fill:#526c66}</style></head><body><header><small>DP SUCCESS · RH · DP · GESTÃO</small><h1>Dossiê do Prestador PJ</h1><div>'+nameLabel+'</div></header><div class="meta">Empresa: '+esc(p.companies?.name)+' · Emissão: '+date(currentDate)+'<br>Período: '+esc(range?date(range.start)+" a "+date(range.end):"Histórico completo registrado")+'</div>'+parts.join("")+'<p class="hint">Relatório baseado nos registros disponíveis no sistema. Ausência de registro não comprova ausência de evento.</p></body></html>'};
}
export function printDossier(html:string){const frame=document.createElement("iframe");frame.style.cssText="position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0";document.body.appendChild(frame);const doc=frame.contentDocument;if(!doc){frame.remove();throw new Error("Não foi possível preparar a impressão.");}doc.open();doc.write(html);doc.close();const win=frame.contentWindow;if(!win){frame.remove();throw new Error("Não foi possível abrir a impressão.");}win.addEventListener("afterprint",()=>frame.remove(),{once:true});setTimeout(()=>{win.focus();win.print();},250);}
