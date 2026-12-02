import { useEffect, useRef, useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { inputCls } from "@/components/screen-shell";
import { parseMonthlyContractAmount, pjContractAmounts } from "@/lib/pj-kpis";

export function PjContractAmountEditor({ person, onClose, onSaved }: {
  person: { id: string; full_name: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const pendingSave = useRef(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await pjContractAmounts().select("monthly_amount").eq("person_id", person.id).maybeSingle();
        if (!active) return;
        if (error) {
          setLoadError(error.code === "PGRST205" || error.code === "42P01"
            ? "O cadastro de valores PJ ainda precisa ser ativado no Supabase."
            : "Não foi possível consultar o valor do contrato.");
          return;
        }
        if (data?.monthly_amount != null) setInput(Number(data.monthly_amount).toFixed(2).replace(".", ","));
      } catch {
        if (active) setLoadError("Não foi possível consultar o valor do contrato.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [person.id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || loadError || pendingSave.current) return;
    const result = parseMonthlyContractAmount(input);
    if (!result.valid) { setSaveError("Informe um valor como 3500,00, sem separador de milhar."); return; }
    pendingSave.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const { error } = await pjContractAmounts().upsert({ person_id: person.id, monthly_amount: result.amount }, { onConflict: "person_id" });
      if (error) throw error;
      onSaved();
    } catch {
      setSaveError("Não foi possível salvar o valor do contrato.");
    } finally {
      pendingSave.current = false;
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={value => { if (!value && !pendingSave.current) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Valor mensal do contrato</DialogTitle>
          <DialogDescription>{person.full_name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <label className="grid gap-1.5 text-sm font-medium">
            Valor mensal (R$)
            <input className={inputCls} inputMode="decimal" maxLength={13} placeholder="3500,00" value={input}
              disabled={loading || saving || Boolean(loadError)} onChange={event => setInput(event.target.value)} />
          </label>
          <p className="text-xs text-muted-foreground">Deixe em branco se o contrato ainda não tiver um valor informado.</p>
          {(loadError || saveError) && <p role="alert" className="text-sm text-destructive">{loadError || saveError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={saving} onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Cancelar</button>
            <button data-role-sensitive type="submit" disabled={loading || saving || Boolean(loadError)} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50">
              {saving ? "Salvando…" : "Salvar valor"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
