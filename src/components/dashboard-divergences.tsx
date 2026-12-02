import { useEffect, useRef, useState, type FormEvent } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { inputCls } from "@/components/screen-shell";
import { supabase } from "@/integrations/supabase/client";
import { useAccountIdentity } from "@/hooks/use-account-identity";

const emptyForm = {
  screen: "", company: "", employee: "", competence: "",
  actual_value: "", expected_value: "", details: "",
};
type Draft = typeof emptyForm;
type RecordRow = Draft & { id: string; created_at: string; created_by_name: string };
const pageSize = 10;
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

const fields: { name: Exclude<keyof Draft, "details">; label: string; limit: number; required?: boolean }[] = [
  { name: "screen", label: "Tela", limit: 100, required: true },
  { name: "company", label: "Empresa", limit: 160 },
  { name: "employee", label: "Funcionário", limit: 160 },
  { name: "competence", label: "Competência", limit: 120 },
  { name: "actual_value", label: "Valor apresentado", limit: 160 },
  { name: "expected_value", label: "Valor esperado", limit: 160 },
];

const db = () => (supabase as any).from("dashboard_divergences");

export function DashboardDivergences({ competence }: { competence: string }) {
  const { role } = useAccountIdentity();
  return role === "administrador" ? <DivergenceLog competence={competence} /> : null;
}

function DivergenceLog({ competence }: { competence: string }) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [records, setRecords] = useState<RecordRow[]>([]);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const requestId = useRef("");
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError("");
    async function load() {
      try {
        const { data, error } = await db().select("*")
          .order("created_at", { ascending: false }).order("id", { ascending: false })
          .range(page * pageSize, (page + 1) * pageSize);
        if (!active) return;
        if (error) {
          setRecords([]);
          setHasNext(false);
          setListError(error.code === "PGRST205" || error.code === "42P01"
            ? "O registro de divergências ainda precisa ser ativado no banco de dados."
            : "Não foi possível carregar as divergências. Tente novamente.");
          return;
        }
        setRecords((data ?? []).slice(0, pageSize));
        setHasNext((data?.length ?? 0) > pageSize);
      } catch {
        if (active) setListError("Não foi possível carregar as divergências. Tente novamente.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [page, revision]);

  function newReport() {
    requestId.current = crypto.randomUUID();
    setDraft({ ...emptyForm, competence });
    setFormError("");
    setNotice("");
    setOpen(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const payload = {
      screen: draft.screen.trim(), company: draft.company.trim(), employee: draft.employee.trim(),
      competence: draft.competence.trim(), actual_value: draft.actual_value.trim(),
      expected_value: draft.expected_value.trim(), details: draft.details.trim(),
    };
    if (!payload.screen || !payload.details) {
      setFormError("Informe a tela e descreva a divergência.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFormError("");
    try {
      // O banco vincula o autor e o horário à sessão. O UUID permite reconciliar uma tentativa repetida.
      const id = requestId.current;
      const result = await db().insert({ id, ...payload }).select("id,created_by_name").single();
      if (result.error) {
        if (result.error.code !== "23505") throw result.error;
        const previous = await db().select("id,created_by_name").eq("id", id).maybeSingle();
        if (previous.error || !previous.data) throw result.error;
      }
      setOpen(false);
      setNotice("Divergência registrada.");
      setPage(0);
      setRevision(previous => previous + 1);
    } catch {
      setFormError("Não foi possível confirmar o registro. Tente novamente.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <section id="divergencias" aria-labelledby="divergence-title" className="mt-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="divergence-title" className="flex items-center gap-2 text-xl font-bold">
              <ClipboardList className="size-5 text-primary" aria-hidden="true" /> Divergências
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Registre diferenças encontradas e consulte a autoria dos relatos.</p>
          </div>
          <button type="button" data-role-sensitive onClick={newReport} disabled={loading || Boolean(listError)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            <Plus className="size-4" aria-hidden="true" /> Registrar divergência
          </button>
        </div>
        {notice && <p role="status" className="mt-4 text-sm font-medium text-primary">{notice}</p>}
        {loading ? <p role="status" className="mt-4 text-sm text-muted-foreground">Carregando divergências…</p> : listError ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-destructive">{listError}</p>
            <button type="button" onClick={() => setRevision(value => value + 1)} className="rounded-lg border px-3 py-1.5 text-sm">Atualizar</button>
          </div>
        ) : records.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Nenhuma divergência registrada.</p>
        ) : (
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {records.map(record => (
              <li key={record.id} className="min-w-0 rounded-lg border p-4">
                <h3 className="break-words font-semibold">{record.screen}</h3>
                <p className="mt-1 break-words text-xs text-muted-foreground">
                  <strong>Registrado por {record.created_by_name}</strong> · <time dateTime={record.created_at}>{dateTime.format(new Date(record.created_at))}</time>
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  {fields.filter(field => field.name !== "screen" && record[field.name]).map(field => (
                    <div key={field.name} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{field.label}</dt>
                      <dd className="break-words">{record[field.name]}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm">{record.details}</p>
              </li>
            ))}
          </ul>
        )}
        {(page > 0 || hasNext) && (
          <nav aria-label="Páginas de divergências" className="mt-4 flex items-center justify-end gap-2 text-sm">
            <button type="button" onClick={() => setPage(value => value - 1)} disabled={loading || page === 0} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Anterior</button>
            <span>Página {page + 1}</span>
            <button type="button" onClick={() => setPage(value => value + 1)} disabled={loading || !hasNext} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Próxima</button>
          </nav>
        )}
      </Card>
      <Dialog open={open} onOpenChange={value => { if (!savingRef.current) setOpen(value); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Registrar divergência</DialogTitle>
            <DialogDescription>Seu usuário e a data do registro são vinculados automaticamente.</DialogDescription>
          </DialogHeader>
          <form data-role-sensitive onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            {fields.map(field => (
              <label key={field.name} className="grid gap-1.5 text-sm font-medium">
                {field.label}{field.required ? " *" : ""}
                <input className={inputCls} value={draft[field.name]} maxLength={field.limit}
                  required={field.required} disabled={saving}
                  onChange={event => setDraft(previous => ({ ...previous, [field.name]: event.target.value }))} />
              </label>
            ))}
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Descrição da divergência *
              <textarea className="min-h-24 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={draft.details} rows={4} required maxLength={2000} disabled={saving}
                placeholder="Descreva a diferença e a origem usada para conferência."
                onChange={event => setDraft(previous => ({ ...previous, details: event.target.value }))} />
            </label>
            {formError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{formError}</p>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" disabled={saving} onClick={() => setOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Salvando…" : "Salvar registro"}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
