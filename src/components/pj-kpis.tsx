import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { ChartEmployeesDialog, useChartEmployees } from "@/components/chart-employees-dialog";
import { CompanyFilter } from "@/components/company-filter";
import { fetchAllRows } from "@/lib/api/paginated-rows";
import { isPjActive, pjAge, pjContractAmounts, pjTenureYears, type PjRosterRow } from "@/lib/pj-kpis";
import { todayInSaoPaulo } from "@/lib/period-schedule";
import { supabase } from "@/integrations/supabase/client";

type Person = PjRosterRow & { cents: number | null };
type Status = "ativo" | "inativo" | "todos";
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const activityOf = (person: Person) => person.activity?.trim() || "Atividade não informada";
const companyOf = (person: Person) => person.companies?.name ?? "Sem empresa";
const amountOf = (person: Person) => person.cents ?? 0;
const countOf = () => 1;
const brl = (cents: number) => currency.format(cents / 100);

function ageGroup(person: Person, today: string) {
  const age = pjAge(person.birth_date, today);
  if (age === null) return "Não informada";
  if (age < 25) return "Até 24 anos";
  if (age < 35) return "25 a 34 anos";
  if (age < 45) return "35 a 44 anos";
  if (age < 55) return "45 a 54 anos";
  return "55 anos ou mais";
}

export function PjKpis({ financial, canSeeValues, initialCompany }: {
  financial: boolean;
  canSeeValues: boolean;
  initialCompany: string;
}) {
  if (financial && !canSeeValues) {
    return <Card className="p-5 text-sm text-muted-foreground">Os valores dos contratos PJ estão disponíveis para administradores.</Card>;
  }
  return <PjIndicators key={financial ? "financial" : "demographic"} financial={financial} initialCompany={initialCompany} />;
}

function PjIndicators({ financial, initialCompany }: { financial: boolean; initialCompany: string }) {
  const chart = useChartEmployees();
  const [people, setPeople] = useState<Person[]>([]);
  const [company, setCompany] = useState(initialCompany);
  const [status, setStatus] = useState<Status>("ativo");
  const [activity, setActivity] = useState("");
  const [personId, setPersonId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const today = todayInSaoPaulo();

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [roster, contracts] = await Promise.all([
          fetchAllRows((from, to) => supabase.from("pj_people")
            .select("id,full_name,company_id,companies(name),activity,start_date,end_date,birth_date,status")
            .order("id").range(from, to)),
          financial
            ? fetchAllRows((from, to) => pjContractAmounts().select("person_id,monthly_amount").order("person_id").range(from, to))
            : { data: [], error: null },
        ]);
        if (!active) return;
        const failure = roster.error ?? contracts.error;
        if (failure) {
          setError(contracts.error?.code === "PGRST205" || contracts.error?.code === "42P01"
            ? "O cadastro de valores PJ ainda precisa ser ativado no Supabase."
            : "Não foi possível carregar os indicadores dos prestadores.");
          return;
        }
        const amounts = new Map<string, number>(contracts.data.filter(row => row.monthly_amount != null)
          .map(row => [row.person_id, Math.round(Number(row.monthly_amount) * 100)]));
        setPeople((roster.data as PjRosterRow[]).map(person => ({ ...person, cents: amounts.get(person.id) ?? null })));
      } catch {
        if (active) setError("Não foi possível carregar os indicadores dos prestadores.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [financial]);

  const roster = people.filter(person => person.start_date <= today && (!company || person.company_id === company) &&
    (status === "todos" || isPjActive(person, today) === (status === "ativo")));
  const activities = [...new Set(roster.map(activityOf))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const available = roster.filter(person => !activity || activityOf(person) === activity);
  const selected = available.filter(person => !personId || person.id === personId);
  const withValues = selected.filter(person => person.cents !== null);
  const total = withValues.reduce((sum, person) => sum + amountOf(person), 0);
  const ages = selected.map(person => pjAge(person.birth_date, today)).filter((age): age is number => age !== null);
  const tenure = selected.map(person => pjTenureYears(person, today)).filter(Number.isFinite);

  const cards = financial ? [
    ["Total mensal cadastrado", withValues.length ? brl(total) : "—"],
    ["Valor mensal médio", withValues.length ? brl(Math.round(total / withValues.length)) : "—"],
    ["Contratos com valor", String(withValues.length)],
    ["Contratos sem valor", String(selected.length - withValues.length)],
  ] : [
    ["Prestadores na seleção", String(selected.length)],
    ["Idade média", ages.length ? `${decimal.format(ages.reduce((a, b) => a + b, 0) / ages.length)} anos` : "—"],
    ["Tempo médio de prestação", tenure.length ? `${decimal.format(tenure.reduce((a, b) => a + b, 0) / tenure.length)} anos` : "—"],
    ["Com data de nascimento", String(ages.length)],
  ];

  function groups(group: (person: Person) => string) {
    const buckets = new Map<string, Person[]>();
    for (const person of financial ? withValues : selected) {
      const key = group(person);
      const bucket = buckets.get(key) ?? [];
      bucket.push(person);
      buckets.set(key, bucket);
    }
    const valueOf = financial ? amountOf : countOf;
    return [...buckets].map(([name, members]) => ({ name, members, value: members.reduce((sum, person) => sum + valueOf(person), 0) }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "pt-BR"));
  }

  function renderChart(title: string, group: (person: Person) => string) {
    const series = groups(group);
    const max = Math.max(1, ...series.map(row => row.value));
    return (
      <Card className="p-5">
        <h3 className="font-semibold">{title}</h3>
        {series.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Sem dados na seleção.</p> : (
          <ul className="mt-3 space-y-2">
            {series.map(row => (
              <li key={row.name}>
                <button type="button" className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => chart.show(row.name, row.members.map(person => ({
                    id: person.id, name: person.full_name, detail: financial ? brl(amountOf(person)) : undefined,
                  })))}>
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="break-words">{row.name}</span><strong className="shrink-0 tabular-nums">{financial ? brl(row.value) : row.value}</strong>
                  </span>
                  <span aria-hidden="true" className="mt-1 block h-2 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${row.value / max * 100}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">{financial ? "Valores contratuais PJ" : "Demográficos de prestadores PJ"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {financial ? "Valores mensais atuais cadastrados em Funcionários → Prestadores PJ." : "Idade e tempo de prestação calculados a partir das datas cadastradas."}
        </p>
      </div>
      <Card className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="dp-filter-label"><span>Empresa</span><CompanyFilter value={company} onChange={value => { setCompany(value); setActivity(""); setPersonId(""); }} /></label>
        <label className="dp-filter-label"><span>Situação</span>
          <select className="dp-filter-control dp-filter-select" value={status} onChange={event => { setStatus(event.target.value as Status); setActivity(""); setPersonId(""); }}>
            <option value="ativo">Ativos</option><option value="inativo">Inativos</option><option value="todos">Todos</option>
          </select>
        </label>
        <label className="dp-filter-label"><span>Atividade</span>
          <select className="dp-filter-control dp-filter-select" value={activity} onChange={event => { setActivity(event.target.value); setPersonId(""); }}>
            <option value="">Todas as atividades</option>{activities.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label className="dp-filter-label"><span>Prestador</span>
          <select className="dp-filter-control dp-filter-select" value={personId} onChange={event => setPersonId(event.target.value)}>
            <option value="">Todos os prestadores</option>
            {[...available].sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR")).map(person => (
              <option key={person.id} value={person.id}>{person.full_name}</option>
            ))}
          </select>
        </label>
      </Card>
      {loading ? <p role="status" className="text-sm text-muted-foreground">Carregando indicadores PJ…</p> :
        error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(([label, value]) => <Card key={label} className="p-4">
              <p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
            </Card>)}
          </div>
          {financial && selected.length > 0 && withValues.length === 0 && (
            <p className="text-sm text-muted-foreground">Preencha Valor do contrato para os prestadores que devem entrar nos totais.</p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {renderChart(financial ? "Valor mensal por empresa" : "Prestadores por empresa", companyOf)}
            {renderChart(financial ? "Valor mensal por atividade" : "Prestadores por atividade", activityOf)}
            {!financial && renderChart("Faixas etárias", person => ageGroup(person, today))}
          </div>
        </>}
      <ChartEmployeesDialog personLabel="prestador" selection={chart.selection} close={chart.close} />
    </div>
  );
}
