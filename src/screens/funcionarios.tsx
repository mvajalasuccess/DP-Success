import { canReadFinancials } from "@/lib/access-roles";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Plus, UserRound, BriefcaseBusiness, WalletCards, Pencil, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { parseMonthlyContractAmount, pjContractAmounts } from "@/lib/pj-kpis";
import { fetchAllRows } from "@/lib/api/paginated-rows";
import { fetchEmployeeCompensation } from "@/lib/api/employee-compensation";
import { useAccountIdentity } from "@/hooks/use-account-identity";
import { supabase } from "@/integrations/supabase/client";

import { ScreenBrand } from "@/components/screen-brand";
import { Modal, inputCls, btnOutline, btnDanger } from "@/components/screen-shell";
import { todayInSaoPaulo } from "@/lib/period-schedule";
type PjForm = {
  full_name: string;
  company_id: string;
  start_date: string;
  birth_date: string;
  gender: string;
  cnpj: string;
  activity: string;
  status: "ativo" | "inativo";
  end_date: string;
  monthly_amount: string;
};
const emptyPj: PjForm = {
  full_name: "", company_id: "", start_date: "", birth_date: "", gender: "",
  cnpj: "", activity: "", status: "ativo", end_date: "", monthly_amount: "",
};
type PjPerson = Omit<PjForm, "monthly_amount" | "gender"> & { id: string; gender?: string | null };
const contractCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function Employees() {
  const { role } = useAccountIdentity();
  const [view,setView]=useState<"clt"|"pj">("clt");
  const [pjPeople,setPjPeople]=useState<PjPerson[]>([]);
  const canSeePjAmounts = canReadFinancials(role);
  const [pjContracts, setPjContracts] = useState<{
    people: PjPerson[];
    amounts: Map<string, number>;
    error: string;
  } | null>(null);
  const listedContracts = pjContracts?.people === pjPeople ? pjContracts : null;
  const [pjOpen,setPjOpen]=useState(false);
  const [pjId,setPjId]=useState<string|null>(null);
  const [pjForm,setPjForm]=useState<PjForm>(emptyPj);
  const [pjLoading,setPjLoading]=useState(false);
  const [pjSaving,setPjSaving]=useState(false);
  const [pjError,setPjError]=useState("");
  const [pjAmountLoading, setPjAmountLoading] = useState(false);
  const [pjAmountError, setPjAmountError] = useState("");
  const [originalPjAmount, setOriginalPjAmount] = useState<number | null>(null);
  const pendingPjSave = useRef(false);

  useEffect(() => {
    setPjContracts(null);
    if (view !== "pj" || !canSeePjAmounts || !pjPeople.length) return;

    let current = true;
    async function loadContracts() {
      try {
        const { data, error } = await fetchAllRows((from, to) => pjContractAmounts()
          .select("person_id,monthly_amount").order("person_id").range(from, to));
        if (!current) return;
        const amounts = new Map<string, number>();
        for (const { person_id, monthly_amount } of data) {
          if (monthly_amount != null && Number.isFinite(Number(monthly_amount))) {
            amounts.set(person_id, Number(monthly_amount));
          }
        }
        const message = error?.code === "PGRST205" || error?.code === "42P01"
          ? "O valor mensal do contrato ficará disponível após aplicar a migração SQL do cadastro PJ."
          : error ? "Não foi possível carregar os valores dos contratos PJ." : "";
        setPjContracts({ people: pjPeople, amounts, error: message });
      } catch {
        if (current) {
          setPjContracts({ people: pjPeople, amounts: new Map(), error: "Não foi possível carregar os valores dos contratos PJ." });
        }
      }
    }

    void loadContracts();
    return () => { current = false; };
  }, [view, canSeePjAmounts, pjPeople]);

  useEffect(() => {
    if (!pjOpen || !pjId || role !== "administrador") return;
    let current = true;
    async function loadAmount() {
      try {
        const { data, error } = await pjContractAmounts().select("monthly_amount").eq("person_id", pjId ?? "").maybeSingle();
        if (error) throw error;
        if (!current) return;
        const amount = data?.monthly_amount == null ? null : Number(data.monthly_amount);
        setOriginalPjAmount(amount);
        setPjForm(form => ({ ...form, monthly_amount: amount === null ? "" : amount.toFixed(2).replace(".", ",") }));
      } catch (error) {
        if (!current) return;
        const missingTable = error && typeof error === "object" && "code" in error &&
          (error.code === "PGRST205" || error.code === "42P01");
        setPjAmountError(missingTable
          ? "Aplique a migração para habilitar o valor do contrato."
          : "Não foi possível consultar o valor atual. Reabra o cadastro para tentar novamente.");
      } finally {
        if (current) setPjAmountLoading(false);
      }
    }
    void loadAmount();
    return () => { current = false; };
  }, [pjOpen, pjId, role]);
  async function loadPj(){
    setPjLoading(true);setPjError("");
    try{
      const all:PjPerson[]=[];
      for(let offset=0;;offset+=500){
        const {data,error}=await (supabase as any).from("pj_people").select("*").order("full_name").order("id").range(offset,offset+499);
        if(error)throw new Error(error.message);
        all.push(...(data??[]));
        if(!data||data.length<500)break;
      }
      setPjPeople(all);
    }catch(e){setPjError(e instanceof Error?e.message:String(e));}
    finally{setPjLoading(false);}
  }
  function editPj(person?: PjPerson) {
    if (role !== "administrador") return;
    setPjError("");
    setPjAmountError("");
    setPjAmountLoading(Boolean(person));
    setOriginalPjAmount(null);
    setPjId(person?.id ?? null);
    setPjForm(person ? {
      full_name: person.full_name,
      company_id: person.company_id ?? "",
      start_date: person.start_date,
      birth_date: person.birth_date ?? "",
      gender: person.gender ?? "",
      cnpj: person.cnpj ?? "",
      activity: person.activity ?? "",
      status: person.status,
      end_date: person.end_date ?? "",
      monthly_amount: "",
    } : emptyPj);
    setPjOpen(true);
  }

  async function savePj() {
    if (role !== "administrador" || pendingPjSave.current || pjAmountLoading) return;
    if (!pjForm.full_name.trim() || !pjForm.start_date || !pjForm.company_id) {
      setPjError("Informe nome, empresa e início da prestação de serviços.");
      return;
    }
    if (pjForm.status === "inativo" && !pjForm.end_date) {
      setPjError("Informe a data de encerramento.");
      return;
    }
    if (pjForm.end_date && pjForm.end_date < pjForm.start_date) {
      setPjError("O encerramento não pode ser anterior ao início.");
      return;
    }
    const cnpj = pjForm.cnpj.replace(/\D/g, "");
    if (cnpj && cnpj.length !== 14) {
      setPjError("Confira a quantidade de dígitos do CNPJ.");
      return;
    }
    const contract = parseMonthlyContractAmount(pjForm.monthly_amount);
    if (!contract.valid) {
      setPjError("Informe um valor mensal como 3500,00, sem separador de milhar.");
      return;
    }
    const updateAmount = !pjAmountError && contract.amount !== originalPjAmount;
    const { gender, monthly_amount: _amount, ...registration } = pjForm;
    const payload = {
      ...registration,
      full_name: pjForm.full_name.trim(),
      birth_date: pjForm.birth_date || null,
      cnpj: cnpj || null,
      activity: pjForm.activity.trim() || null,
      end_date: pjForm.status === "inativo" ? pjForm.end_date : null,
    };

    pendingPjSave.current = true;
    setPjSaving(true);
    setPjError("");
    try {
      const { error } = await (supabase as any).rpc("save_pj_registration", {
        p_person_id: pjId,
        p_person: { ...payload, gender: gender || null },
        p_monthly_amount: contract.amount,
        p_update_monthly_amount: updateAmount,
      });

      if (error?.code === "PGRST202") {
        const originalGender = pjPeople.find(person => person.id === pjId)?.gender ?? "";
        if (gender !== originalGender || updateAmount) {
          throw new Error("Aplique a migração para salvar sexo e valor do contrato neste cadastro.");
        }
        const result = pjId
          ? await supabase.from("pj_people").update(payload).eq("id", pjId).select("id").single()
          : await supabase.from("pj_people").insert(payload).select("id").single();
        if (result.error) throw new Error(result.error.message);
      } else if (error) {
        throw new Error(error.message);
      }

      setPjOpen(false);
      await loadPj();
    } catch (error) {
      setPjError(error instanceof Error ? error.message : String(error));
    } finally {
      pendingPjSave.current = false;
      setPjSaving(false);
    }
  }
  async function deletePj(person:PjPerson){
    if(pjSaving||!window.confirm("Excluir o cadastro de "+person.full_name+"? Se houver documentos ou recessos vinculados, inative o cadastro para preservar o histórico."))return;
    setPjSaving(true);setPjError("");
    try{
      const {data,error}=await (supabase as any).from("pj_people").delete().eq("id",person.id).select("id");
      if(error||!data?.length)throw new Error(error?.message||"Cadastro não excluído. Verifique sua permissão.");
      await loadPj();
    }catch(e){setPjError(e instanceof Error?e.message:String(e));}
    finally{setPjSaving(false);}
  }
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [companyFilter, setCompanyFilter] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | "ativo" | "inativo">("ativo");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<{ name: string; role: string; department: string; salary: string; birth_date: string; gender: string; pension_amount: "sim" | "nao"; admission: string; termination: string; work_schedule_id: string; status: "ativo" | "inativo"; company_id: string }>({ name: "", role: "", department: "", salary: "", birth_date: "", gender: "", pension_amount: "nao", admission: "", termination: "", work_schedule_id: "", status: "ativo", company_id: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [terminationEmployee, setTerminationEmployee] = useState<{ id: string; full_name: string; hire_date?: string | null } | null>(null);
  const [terminationDate, setTerminationDate] = useState("");
  const [terminationError, setTerminationError] = useState("");
  const pendingTermination = useRef(false);
  const formatSalary = (value: string | number) => {
    const parsed = typeof value === "number" ? value : parseSalary(value);
    if (!Number.isFinite(parsed)) return "";
    return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parsed);
  };
  const parseSalary = (value: string) => {
    const cleaned = value.trim().replace(/R\$\s?/gi, "").replace(/\s/g, "");
    if (!cleaned) return 0;
    const normalized = cleaned.includes(",")
      ? cleaned.replace(/\./g, "").replace(",", ".")
      : cleaned.replace(/\./g, "");
    return Number(normalized);
  };

  async function loadEmployees() {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("employees")
      .select("id,full_name,birth_date,gender,status,hire_date,termination_date,department_id,position_id,work_schedule_id,company_id,companies(name),departments(name),positions(name),work_schedules(name)")
      .order("full_name");
    try {
      if (error) throw new Error(error.message);
      const financial = canReadFinancials(role) ? await fetchEmployeeCompensation(undefined, true) : [];
      const byId = new Map(financial.map(row => [row.employee_id, row]));
      setEmployees((data ?? []).map((row: { id: string }) => ({
        ...row, salary: byId.get(row.id)?.salary ?? null,
        pension_amount: byId.get(row.id)?.pension_amount ?? 0,
      })));
    } catch (err) {
      if (!error) setEmployees(data ?? []);
      setError(err instanceof Error ? err.message : "Não foi possível carregar os funcionários.");
    } finally {
      setLoading(false);
    }
  }

  async function loadFormOptions() {
    const [dep, pos, schedule, company] = await Promise.all([
      (supabase).from("departments").select("id,name").eq("active", true).order("name"),
      (supabase).from("positions").select("id,name").eq("active", true).order("name"),
      (supabase).from("work_schedules").select("id,name").eq("active", true).order("name"),
      (supabase as any).from("companies").select("id,name").order("name"),
    ]);
    if (dep.error || pos.error || schedule.error || company.error) {
      setError(dep.error?.message || pos.error?.message || schedule.error?.message || company.error?.message || "Não foi possível carregar as opções do cadastro.");
      return;
    }
    setDepartments(dep.data ?? []);
    setPositions(pos.data ?? []);
    setSchedules(schedule.data ?? []);
    setCompanies(company.data ?? []);
  }

  useEffect(() => { void loadFormOptions(); }, []);
  useEffect(() => { if (role) void loadEmployees(); }, [role]);

  function openNew() {
    setError("");
    setEditingId(null);
    setForm({ name: "", role: "", department: "", salary: "", birth_date: "", gender: "", pension_amount: "nao", admission: "", termination: "", work_schedule_id: "", status: "ativo", company_id: "" });
    setOpen(true);
  }

  function openEdit(employee: any) {
    setError("");
    setEditingId(employee.id);
    setForm({
      name: employee.full_name ?? "",
      role: employee.position_id ?? "",
      department: employee.department_id ?? "",
      salary: employee.salary != null ? formatSalary(Number(employee.salary)) : "",
      birth_date: employee.birth_date ?? "",
      gender: employee.gender ?? "",
      pension_amount: Number(employee.pension_amount ?? 0) > 0 ? "sim" : "nao",
      admission: employee.hire_date ?? "",
      termination: employee.termination_date ?? "",
     
      status: employee.status ?? "ativo",
      work_schedule_id: employee.work_schedule_id ?? "",
      company_id: employee.company_id ?? "",
    });
    setOpen(true);
  }

  async function saveEmployee() {
    if (!form.name.trim() || !form.role || !form.department || !form.admission) {
      setError("Preencha nome, cargo, departamento e data de admissão.");
      return;
    }
    if (form.status === "inativo" && !form.termination) {
      setError("Informe a data de desligamento para um funcionário inativo.");
      return;
    }
    if (form.termination && form.termination < form.admission) {
      setError("A data de desligamento não pode ser anterior à data de admissão.");
      return;
    }
    setSaving(true);
    setError("");

    if (editingId) {
      const result = await (supabase as any).from("employees").update({
        full_name: form.name.trim(),
        birth_date: form.birth_date || null,
        gender: form.gender || null,
        pension_amount: form.pension_amount === "sim" ? 1 : 0,
        department_id: form.department,
        position_id: form.role,
        hire_date: form.admission,
        termination_date: form.status === "inativo" ? form.termination || null : null,
        status: form.status,
        work_schedule_id: form.work_schedule_id || null,
        company_id: form.company_id || null,
        salary: parseSalary(form.salary),
      }).eq("id", editingId);
      if (result.error) {
        setError(result.error.message);
        setSaving(false);
        return;
      }
      setOpen(false);
      setSaving(false);
      setEditingId(null);
      await loadEmployees();
      return;
    }

    const salary = parseSalary(form.salary);
    if (!salary || salary < 0) {
      setError("Informe um salário válido.");
      setSaving(false);
      return;
    }

    const emp = await (supabase as any).from("employees").insert({
      full_name: form.name.trim(),
      birth_date: form.birth_date || null,
      gender: form.gender || null,
      pension_amount: form.pension_amount === "sim" ? 1 : 0,
      department_id: form.department,
      position_id: form.role,
      hire_date: form.admission,
      termination_date: form.status === "inativo" ? form.termination || null : null,
      status: form.status,
      work_schedule_id: form.work_schedule_id || null,
      company_id: form.company_id || null,
      salary,
    }).select("id").single();

    if (emp.error) {
      setError(emp.error.code === "23505" ? "Já existe um funcionário com esse cadastro." : emp.error.message);
      setSaving(false);
      return;
    }

    setForm({ name: "", role: "", department: "", salary: "", birth_date: "", gender: "", pension_amount: "nao", admission: "", termination: "", work_schedule_id: "", status: "ativo", company_id: "" });
    setOpen(false);
    setSaving(false);
    await loadEmployees();
  }

  function openTermination(employee: any) {
    if (role !== "administrador" || actionLoading) return;
    setTerminationEmployee(employee);
    setTerminationDate(employee.termination_date ?? todayInSaoPaulo());
    setTerminationError("");
    setError("");
  }

  function closeTermination() {
    if (pendingTermination.current) return;
    setTerminationEmployee(null);
    setTerminationError("");
  }

  async function deactivateEmployee() {
    if (role !== "administrador" || !terminationEmployee || pendingTermination.current || actionLoading) return;
    if (!terminationDate) {
      setTerminationError("Informe a data de desligamento.");
      return;
    }
    if (terminationEmployee.hire_date && terminationDate < terminationEmployee.hire_date) {
      setTerminationError("A data de desligamento não pode ser anterior à admissão.");
      return;
    }
    pendingTermination.current = true;
    setTerminationError("");
    setActionLoading(terminationEmployee.id);
    try {
      const result = await supabase.from("employees")
        .update({ status: "inativo", termination_date: terminationDate })
        .eq("id", terminationEmployee.id).eq("status", "ativo").select("id").single();
      if (result.error || !result.data) throw new Error(result.error?.message ?? "Não foi possível confirmar o desligamento.");
      setTerminationEmployee(null);
      toast.success("Desligamento registrado com sucesso.");
      await loadEmployees();
    } catch (e) {
      setTerminationError(e instanceof Error ? e.message : String(e));
    } finally {
      pendingTermination.current = false;
      setActionLoading(null);
    }
  }

  async function deleteEmployee(employee: any) {
    const confirmed = window.confirm("Excluir definitivamente o cadastro de " + employee.full_name + "?\n\nUse Desligar quando houver histórico que precise ser preservado.");
    if (!confirmed) return;
    setError("");
    setActionLoading(employee.id);
    const result = await (supabase as any).from("employees").delete().eq("id", employee.id);
    setActionLoading(null);
    if (result.error) {
      setError('Não foi possível excluir. Se houver histórico, use "Desligar". Detalhe: ' + result.error.message);
      return;
    }
    await loadEmployees();
  }

  const filtered = employees.filter((e) => {
    const matchesSearch = e.full_name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "todos" || e.status === statusFilter;
    const matchesCompany = !companyFilter || e.company_id === companyFilter;
    return matchesSearch && matchesStatus && matchesCompany;
  });
  return (
    <div className="dp-screen min-h-screen bg-background">
      <header className="dp-screen-topbar border-b bg-card/80 px-4 py-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between">
          <a href="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Voltar</a>
          <ScreenBrand name="Cadastro de Pessoas" />
        </div>
      </header>

      <main className="dp-screen-content mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-6">
        <div className="relative isolate mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#102b35] via-[#123c40] to-[#075c50] px-5 py-6 text-white shadow-lg sm:px-7 sm:py-7 flex flex-col justify-between gap-4 md:flex-row md:items-end [&_p]:!text-white/75 [&_h1]:!text-white">
          <div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Cadastro base</p><h1 className="mt-1 text-3xl font-bold">Cadastro de Pessoas</h1><p className="mt-1 text-sm text-muted-foreground">Gerencie funcionários CLT e prestadores PJ em cadastros separados.</p></div>
          <button data-role-sensitive type="button" onClick={()=>view==="clt"?openNew():editPj()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" /> {view==="clt"?"Novo funcionário CLT":"Novo prestador PJ"}</button>
        </div>

        <div className="flex gap-2 border-b pb-3">
          <button type="button" onClick={()=>setView("clt")} className={"rounded-sm px-4 py-2 text-sm font-medium "+(view==="clt"?"bg-primary text-primary-foreground":"border")}>Funcionários CLT</button>
          <button type="button" onClick={()=>{setView("pj");void loadPj();}} className={"rounded-sm px-4 py-2 text-sm font-medium "+(view==="pj"?"bg-primary text-primary-foreground":"border")}>Prestadores PJ</button>
        </div>
        {view==="pj"?<>
          {pjError&&!pjOpen&&<p className="mt-4 rounded-sm border p-3 text-sm text-destructive">{pjError}</p>}
          <Card className="mt-5 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div><h2 className="font-semibold">Prestadores PJ</h2><p className="text-xs text-muted-foreground">Cadastro e indicadores próprios de prestadores.</p></div>
              <div className="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1fr)] lg:max-w-2xl">
                <input type="search" aria-label="Buscar por nome" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar prestador..." className="dp-filter-control dp-filter-search"/>
                <select aria-label="Situação" value={statusFilter} onChange={e=>setStatusFilter(e.target.value as "todos"|"ativo"|"inativo")} className="dp-filter-control dp-filter-select"><option value="ativo">Ativos</option><option value="inativo">Inativos</option><option value="todos">Todos</option></select>
                <select aria-label="Empresa" value={companyFilter} onChange={e=>setCompanyFilter(e.target.value)} className="dp-filter-control dp-filter-select"><option value="">Todas as empresas</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </div>
            </div>
            {canSeePjAmounts && listedContracts?.error && (
              <p role="status" className="border-b px-4 py-3 text-sm text-muted-foreground">{listedContracts.error}</p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-center text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    {["Nome completo", "Empresa", "Atividade", "Início"].map(title => (
                      <th key={title} scope="col" className="px-4 py-3">{title}</th>
                    ))}
                    {canSeePjAmounts && <th scope="col" className="whitespace-nowrap px-4 py-3">Valor mensal do contrato</th>}
                    <th scope="col" className="px-4 py-3">Status</th>
                    {canSeePjAmounts && <th scope="col" data-role-sensitive className="px-4 py-3">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pjLoading ? (
                    <tr><td colSpan={canSeePjAmounts ? 7 : 5} className="p-6 text-center">Carregando...</td></tr>
                  ) : pjPeople.filter(p =>
                    (!companyFilter || p.company_id === companyFilter) &&
                    (statusFilter === "todos" || p.status === statusFilter) &&
                    p.full_name.toLowerCase().includes(search.toLowerCase())
                  ).map(p => {
                    const amount = canSeePjAmounts ? listedContracts?.amounts.get(p.id) : undefined;
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-medium">{p.full_name}</td>
                        <td className="px-4 py-3">{companies.find(c => c.id === p.company_id)?.name ?? "—"}</td>
                        <td className="px-4 py-3">{p.activity || "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3">{p.start_date?.split("-").reverse().join("/") || "—"}</td>
                        {canSeePjAmounts && (
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                            {amount !== undefined ? contractCurrency.format(amount) : listedContracts ? "—" : "…"}
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${p.status === "ativo" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />{p.status === "ativo" ? "Ativo" : "Inativo"}
                          </span>
                        </td>
                        {canSeePjAmounts && (
                          <td data-role-sensitive className="px-4 py-3"><div className="flex flex-wrap items-center justify-center gap-2"><button data-role-sensitive type="button" disabled={pjSaving} onClick={()=>editPj(p)} className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-muted disabled:opacity-50"><Pencil className="h-3.5 w-3.5"/>Editar</button><button data-role-sensitive type="button" disabled={pjSaving} onClick={()=>void deletePj(p)} className="inline-flex items-center gap-1 rounded-md border border-destructive/30 px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/>Excluir</button></div></td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>:<>
        {error && <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {([
            ["Funcionários ativos", String(employees.filter((e) => e.status === "ativo").length), UserRound],
            ["Funcionários cadastrados", String(employees.length), BriefcaseBusiness],
            ["Cadastros ativos", String(employees.filter((e) => e.status === "ativo").length), WalletCards],
          ] as [string, string, typeof UserRound][]).map(([label, value, Icon]) => (
            <Card key={label} className="p-4"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></div><div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div></div></Card>
          ))}
        </div>

        <Card className="mt-6 overflow-hidden">
          <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
            <div><h2 className="font-display font-bold">Lista de funcionários</h2><p className="text-xs text-muted-foreground">Funcionários cadastrados</p></div>
            <div className="grid w-full min-w-0 gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.8fr)_minmax(0,1fr)] lg:max-w-2xl"><input type="search" aria-label="Buscar por nome" value={search} onChange={(e) => setSearch(e.target.value)} className="dp-filter-control dp-filter-search" placeholder="Buscar funcionário..." /><select aria-label="Situação" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "todos" | "ativo" | "inativo")} className="dp-filter-control dp-filter-select"><option value="ativo">Ativos</option><option value="inativo">Inativos</option><option value="todos">Todos</option></select><select aria-label="Empresa" value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)} className="dp-filter-control dp-filter-select"><option value="">Todas as empresas</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
          <div className="max-h-[calc(100vh-250px)] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 bg-muted/95 text-xs text-muted-foreground backdrop-blur"><tr>
                <th className="px-5 py-3">Funcionário</th><th className="px-5 py-3">Empresa</th><th className="px-5 py-3">Cargo</th><th className="px-5 py-3">Departamento</th><th className="px-5 py-3">Admissão</th><th className="px-5 py-3">Desligamento</th>{canReadFinancials(role) && <th className="px-5 py-3">Salário-base</th>}<th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Ações</th>
              </tr></thead>
              <tbody className="divide-y">
                {loading ? <tr><td colSpan={canReadFinancials(role) ? 9 : 8} className="px-5 py-8 text-center text-muted-foreground">Carregando...</td></tr> :
                filtered.length === 0 ? <tr><td colSpan={canReadFinancials(role) ? 9 : 8} className="px-5 py-8 text-center text-muted-foreground">Nenhum funcionário encontrado.</td></tr> :
                filtered.map((e) => <tr key={e.id} className="transition-colors hover:bg-muted/25">
                  <td className="px-5 py-4 font-medium">{e.full_name}</td>
                  <td className="px-5 py-4 text-muted-foreground">{e.companies?.name ?? "—"}</td>
                  <td className="px-5 py-4 text-muted-foreground">{e.positions?.name ?? "—"}</td>
                  <td className="px-5 py-4 text-muted-foreground">{e.departments?.name ?? "—"}</td>
                  <td className="px-5 py-4">{e.hire_date ? new Date(e.hire_date + "T00:00:00").toLocaleDateString("pt-BR") : "—"}</td>
                  <td className="px-5 py-4">{e.termination_date ? new Date(e.termination_date + "T00:00:00").toLocaleDateString("pt-BR") : "—"}</td>
                  {canReadFinancials(role) && <td className="whitespace-nowrap px-5 py-4">{e.salary == null ? "—" : contractCurrency.format(Number(e.salary))}</td>}
                  <td className="px-5 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${e.status === "ativo" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{e.status === "ativo" ? "Ativo" : "Inativo"}</span></td>
                  <td className="px-5 py-4"><div className="flex justify-end gap-2">
                    <button type="button" onClick={()=>{sessionStorage.setItem("dp-career-employee",e.id);window.dispatchEvent(new CustomEvent("dp-success:navigate",{detail:"diario-ocorrencias"}));}} className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-muted">Histórico</button>
                    <button data-role-sensitive type="button" disabled={actionLoading===e.id} onClick={()=>openEdit(e)} className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-muted disabled:opacity-50"><Pencil className="h-3.5 w-3.5"/>Editar</button>
                    {e.status==="ativo" && <button data-role-sensitive type="button" disabled={actionLoading===e.id} onClick={()=>openTermination(e)} className="rounded-md border px-2.5 py-1.5 text-xs hover:bg-muted disabled:opacity-50">Desligar</button>}
                    <button data-role-sensitive type="button" disabled={actionLoading===e.id} onClick={()=>void deleteEmployee(e)} className="inline-flex items-center gap-1 rounded-md border border-destructive/30 px-2.5 py-1.5 text-xs text-destructive hover:bg-destructive/5 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/>Excluir</button>
                  </div></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </Card>
        </>}
      </main>

      {terminationEmployee && role === "administrador" && <Modal title="Confirmar desligamento" onClose={closeTermination} footer={<><button type="button" disabled={Boolean(actionLoading)} className={btnOutline} onClick={closeTermination}>Cancelar</button><button data-role-sensitive type="submit" form="employee-termination-form" disabled={Boolean(actionLoading) || !terminationDate} className={btnDanger}>{actionLoading ? "Confirmando..." : "Confirmar desligamento"}</button></>}>
        <form id="employee-termination-form" onSubmit={event => { event.preventDefault(); void deactivateEmployee(); }} className="space-y-5">
          <p className="text-sm text-muted-foreground">Informe a data para registrar o desligamento. O cadastro ficará inativo e seu histórico será preservado.</p>
          <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UserRound className="h-5 w-5" /></div><div><p className="text-xs text-muted-foreground">Funcionário</p><p className="font-semibold">{terminationEmployee.full_name}</p></div></div>
          <label className="grid gap-2 text-sm font-medium">Data de desligamento *<input type="date" autoFocus required min={terminationEmployee.hire_date ?? undefined} value={terminationDate} disabled={Boolean(actionLoading)} onChange={event => { setTerminationDate(event.target.value); setTerminationError(""); }} className={inputCls} /></label>
          {terminationError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{terminationError}</p>}
        </form>
      </Modal>}

      {pjOpen && role === "administrador" && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><Card className="max-h-[90vh] w-full max-w-4xl overflow-y-auto p-5 sm:p-8">
        <h2 className="text-xl font-bold">{pjId?"Editar prestador PJ":"Novo prestador PJ"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Vínculo: Pessoa Jurídica (PJ)</p>
        <form onSubmit={event => { event.preventDefault(); void savePj(); }}>
        <div className="mt-7 grid gap-y-7 gap-x-10 md:grid-cols-2">
          <label className="grid min-w-0 gap-2 text-sm font-medium md:col-span-2">Nome completo *<input value={pjForm.full_name} onChange={e=>setPjForm({...pjForm,full_name:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"/></label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">Empresa *<select value={pjForm.company_id} onChange={e=>setPjForm({...pjForm,company_id:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"><option value="">Selecione</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">Atividade / função<input value={pjForm.activity} onChange={e=>setPjForm({...pjForm,activity:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"/></label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">Início da prestação de serviços *<input type="date" value={pjForm.start_date} onChange={e=>setPjForm({...pjForm,start_date:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"/></label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">Data de nascimento<input type="date" value={pjForm.birth_date} onChange={e=>setPjForm({...pjForm,birth_date:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"/></label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            Sexo
            <select value={pjForm.gender} onChange={event => setPjForm(form => ({ ...form, gender: event.target.value }))}
              className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal">
              <option value="">Não informado</option>
              <option value="feminino">Feminino</option>
              <option value="masculino">Masculino</option>
              <option value="outro">Outro</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">
            Valor mensal do contrato (R$)
            <input inputMode="decimal" maxLength={13} placeholder="3500,00" value={pjForm.monthly_amount}
              className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal disabled:opacity-50"
              disabled={pjAmountLoading || pjSaving || Boolean(pjAmountError)}
              onChange={event => setPjForm(form => ({ ...form, monthly_amount: event.target.value }))} />
            {pjAmountLoading && <span role="status" className="text-xs font-normal text-muted-foreground">Carregando valor atual…</span>}
            {pjAmountError && <span role="alert" className="text-xs font-normal text-destructive">{pjAmountError}</span>}
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">CNPJ<input value={pjForm.cnpj} onChange={e=>setPjForm({...pjForm,cnpj:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"/></label>
          <label className="grid min-w-0 gap-2 text-sm font-medium">Status<select value={pjForm.status} onChange={e=>setPjForm({...pjForm,status:e.target.value==="inativo"?"inativo":"ativo",end_date:e.target.value==="ativo"?"":pjForm.end_date})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"><option value="ativo">Ativo</option><option value="inativo">Inativo</option></select></label>
          {pjForm.status==="inativo"&&<label className="grid min-w-0 gap-2 text-sm font-medium">Encerramento *<input type="date" value={pjForm.end_date} onChange={e=>setPjForm({...pjForm,end_date:e.target.value})} className="h-10 w-full min-w-0 rounded-sm border bg-background px-3 py-2 font-normal"/></label>}
        </div>
        {pjError && <p role="alert" className="mt-3 text-sm text-destructive">{pjError}</p>}
        <div className="mt-8 flex justify-end gap-3 border-t pt-5"><button type="button" disabled={pjSaving} onClick={()=>setPjOpen(false)} className="rounded-sm border px-4 py-2 text-sm">Cancelar</button><button type="submit" data-role-sensitive disabled={pjSaving || pjAmountLoading} className="rounded-sm bg-primary px-4 py-2 text-sm text-primary-foreground">{pjSaving?"Salvando...":"Salvar prestador"}</button></div>
        </form>
      </Card></div>}
      {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <Card className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden p-0">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-4 sm:px-7"><div><h2 className="text-xl font-bold">{editingId ? "Editar funcionário" : "Novo funcionário"}</h2><p className="text-sm text-muted-foreground">Selecione os cadastros já existentes e salve o funcionário.</p></div><button type="button" onClick={() => setOpen(false)} className="text-muted-foreground"><X className="h-5 w-5" /></button></div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
          <div className="grid gap-y-5 gap-x-10 md:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium md:col-span-2">Nome completo<input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal" placeholder="Nome completo" /></label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Empresa<select value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })} className="h-10 w-full min-w-0 max-w-full rounded-lg border bg-background px-3 py-2 font-normal text-ellipsis"><option value="">Sem empresa vinculada</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-medium">Cargo<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal"><option value="">Selecione o cargo</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-medium">Departamento<select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal"><option value="">Selecione o departamento</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-medium">Salário (R$)<input type="text" inputMode="decimal" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} onBlur={() => setForm((current) => ({ ...current, salary: current.salary.trim() ? formatSalary(current.salary) : "" }))} className="rounded-lg border bg-background px-3 py-2 font-normal" placeholder="3.000,00" /></label>
            <label className="grid gap-1 text-sm font-medium">Data de nascimento<input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal" /></label>
            <label className="grid gap-1 text-sm font-medium">Sexo<select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal"><option value="">Selecione o sexo</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option><option value="outro">Outro</option></select></label>
            <label className="grid gap-1 text-sm font-medium">Paga pensão?<select value={form.pension_amount} onChange={(e) => setForm({ ...form, pension_amount: e.target.value === "sim" ? "sim" : "nao" })} className="rounded-lg border bg-background px-3 py-2 font-normal"><option value="nao">Não</option><option value="sim">Sim</option></select></label>
            <label className="grid gap-1 text-sm font-medium">Data de admissão<input type="date" value={form.admission} onChange={(e) => setForm({ ...form, admission: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal" /></label>
            <label className="grid gap-1 text-sm font-medium">Situação<select value={form.status} onChange={(e) => { const status = e.target.value === "inativo" ? "inativo" : "ativo"; setForm({ ...form, status, termination: status === "ativo" ? "" : form.termination }); }} className="rounded-lg border bg-background px-3 py-2 font-normal"><option value="ativo">Ativo</option><option value="inativo">Inativo</option></select></label>
            <label className="grid gap-1 text-sm font-medium">Data de desligamento<input type="date" value={form.termination} onChange={(e) => setForm({ ...form, termination: e.target.value })} disabled={form.status !== "inativo"} className="rounded-lg border bg-background px-3 py-2 font-normal disabled:bg-muted disabled:text-muted-foreground" /></label>
            <label className="grid gap-1 text-sm font-medium md:col-span-2">Jornada / escala<select value={form.work_schedule_id} onChange={(e) => setForm({ ...form, work_schedule_id: e.target.value })} className="rounded-lg border bg-background px-3 py-2 font-normal"><option value="">Selecionar jornada</option>{schedules.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          </div>

          {error && <p className="mt-4 rounded-lg bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t bg-card px-5 py-4 sm:px-7"><button type="button" onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button data-role-sensitive type="button" disabled={saving} onClick={() => void saveEmployee()} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? "Salvando..." : editingId ? "Salvar alterações" : "Salvar funcionário"}</button></div>
        </Card>
      </div>}
    </div>
  );
}
