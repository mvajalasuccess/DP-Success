import { accessRoleLabel, canReadFinancials, isManagerScreen } from "@/lib/access-roles";
import * as MobileMenu from "@radix-ui/react-dialog";
import { createFileRoute, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { CalendarCheck, CalendarX, ChevronDown, ChevronLeft, ClipboardCheck, Clock3, FilePenLine, FolderOpen, Gauge, LogOut, Settings, Menu, UsersRound, WalletCards, Save, TrendingUp, Stethoscope, Timer, X, Pencil, Trash2, CheckCircle2, RotateCcw, type LucideIcon } from "lucide-react";
import { ChartEmployeesDialog, useChartEmployees, type ChartEmployee } from "@/components/chart-employees-dialog";
import { Card } from "@/components/ui/card";
import { getScreenIcon, ScreenBrand } from "@/components/screen-brand";
import { supabase } from "@/integrations/supabase/client";
import { fetchAttendanceCertificates } from "@/lib/attendance-certificates";
import { DashboardDivergences } from "@/components/dashboard-divergences";
import { CompanyFilter } from "@/components/company-filter";
import { useAccountIdentity } from "@/hooks/use-account-identity";
import { PLANNING_PATH, PLANNING_SCREEN, planningPublicUrl } from "@/lib/planning-url";
const Employees = lazy(() => import("@/screens/funcionarios").then(m => ({ default: m.Employees })));
const Companies = lazy(() => import("@/screens/empresas").then(m => ({ default: m.Companies })));
const Positions = lazy(() => import("@/screens/cargos").then(m => ({ default: m.Positions })));
const Departments = lazy(() => import("@/screens/departamentos").then(m => ({ default: m.Departments })));
const Schedules = lazy(() => import("@/screens/jornadas-escalas").then(m => ({ default: m.Schedules })));
const PointClosing = lazy(() => import("@/screens/fechamento-ponto").then(m => ({ default: m.PointClosing })));
const Launches = lazy(() => import("@/screens/lancamentos").then(m => ({ default: m.Launches })));
const BankHours = lazy(() => import("@/screens/banco-horas").then(m => ({ default: m.BankHours })));
const Payments = lazy(() => import("@/screens/pagamentos").then(m => ({ default: m.Payments })));
const Atestados = lazy(() => import("@/screens/atestados").then(m => ({ default: m.Atestados })));
const Ocorrencias = lazy(() => import("@/screens/ocorrencias").then(m => ({ default: m.Ocorrencias })));
const Comparativos = lazy(() => import("@/screens/comparativos").then(m => ({ default: m.Comparativos })));
const Kpis = lazy(() => import("@/screens/kpis").then(m => ({ default: m.Kpis })));
const Relatorios = lazy(() => import("@/screens/relatorios").then(m => ({ default: m.Relatorios })));
const Parametros = lazy(() => import("@/screens/parametros").then(m => ({ default: m.Parametros })));
const Tarefas = lazy(() => import("@/screens/tarefas").then(m => ({ default: m.Tarefas })));
const PlanejamentoMensal = lazy(() => import("@/screens/planejamento-mensal").then(m => ({ default: m.PlanejamentoMensal })));
const DiarioOcorrencias = lazy(() => import("@/screens/diario-ocorrencias").then(m => ({ default: m.DiarioOcorrencias })));
const ImportarCartaoPonto = lazy(() => import("@/screens/importar-cartao-ponto").then(m => ({ default: m.ImportarCartaoPonto })));
const Ferias = lazy(() => import("@/screens/ferias").then(m => ({ default: m.Ferias })));
const Passivos = lazy(() => import("@/screens/passivos").then(m => ({ default: m.Passivos })));
const Auditoria = lazy(() => import("@/screens/auditoria").then(m => ({ default: m.Auditoria })));
const PontoAvulso = lazy(() => import("@/screens/ponto-avulso").then(m => ({ default: m.PontoAvulso })));
import { absenteeismRate, employeeOverlapsPeriod, formatPercentage, groupBy, HISTORICAL_ATTENDANCE_CUTOFF, summarizeAttendance } from "@/lib/attendance-summary";
import { fetchAllRows } from "@/lib/api/paginated-rows";
import { todayInSaoPaulo } from "@/lib/period-schedule";
import { availableForPayment, balancesByEmployees, closingComposition, composeMinutes, minutesToHours, periodRangeLabel, type Period } from "@/lib/dp-model";
import { overtimeMinutes } from "@/lib/overtime-composition";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Painel de RH e DP | DP SUCCESS" },
    { name: "description", content: "Gestão de funcionários, ponto e competências no DP SUCCESS." },
    { property: "og:title", content: "Painel de RH e DP | DP SUCCESS" },
    { property: "og:description", content: "Gestão de funcionários, ponto e competências no DP SUCCESS." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

type ScreenKey = "dashboard" | "empresas" | "funcionarios" | "cargos" | "departamentos" | "jornadas-escalas" | "fechamento-ponto" | "lancamentos" | "banco-horas" | "pagamentos" | "atestados" | "ocorrencias" | "comparativos" | "kpis" | "relatorios" | "parametros" | "tarefas" | "planejamento-mensal" | "diario-ocorrencias" | "importar-cartao-ponto" | "ferias" | "ponto-avulso" | "passivos" | "auditoria";

const screenComponents = {
  empresas: Companies, funcionarios: Employees, cargos: Positions, departamentos: Departments, "jornadas-escalas": Schedules,
  "fechamento-ponto": PointClosing, lancamentos: Launches, "banco-horas": BankHours, pagamentos: Payments,
  atestados: Atestados, ocorrencias: Ocorrencias, comparativos: Comparativos, kpis: Kpis,
  relatorios: Relatorios, parametros: Parametros, tarefas: Tarefas, "planejamento-mensal": PlanejamentoMensal, "diario-ocorrencias": DiarioOcorrencias, "importar-cartao-ponto": ImportarCartaoPonto, ferias: Ferias, "ponto-avulso": PontoAvulso, passivos: Passivos, auditoria: Auditoria,
};


function fmt(minutes: number) {
  const sign = minutes < 0 ? "-" : "+";
  const value = Math.abs(Math.round(minutes));
  return sign + Math.floor(value / 60) + "h " + String(value % 60).padStart(2, "0") + "m";
}

function getScreenFromUrl(search: string): ScreenKey {
  const value = new URLSearchParams(search).get("tela") as ScreenKey | null;
  const validScreens: ScreenKey[] = ["dashboard", "empresas", "funcionarios", "cargos", "departamentos", "jornadas-escalas", "fechamento-ponto", "lancamentos", "banco-horas", "pagamentos", "atestados", "ocorrencias", "comparativos", "kpis", "relatorios", "parametros", "tarefas", "planejamento-mensal", "diario-ocorrencias", "importar-cartao-ponto", "ferias", "ponto-avulso", "passivos", "auditoria"];
  return value && validScreens.includes(value) ? value : PLANNING_SCREEN;
}

function Dashboard() {
  const router = useRouter();
  const { publicHref, searchStr } = useLocation();
  const screen = getScreenFromUrl(searchStr);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // undefined = carregando; o perfil vem do banco (user_roles), nunca do navegador.
  const [accessRole, setAccessRole] = useState<string | null | undefined>(undefined);
  const [allowedScreens,setAllowedScreens]=useState<string[]>([]);
  const isConsulta = accessRole !== "administrador";
  const canView = (key: ScreenKey) => canReadFinancials(accessRole) ||
    (accessRole === "convidado_junior" && isManagerScreen(key) && allowedScreens.includes(key));

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const loadRole = async () => {
      const version = ++requestVersion;
      const current = () => active && version === requestVersion;
      try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) { if (current()) { setAccessRole(null); setAllowedScreens([]); } return; }
      const userId = sessionData.session.user.id;
      const [{ data, error }, profile] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", userId),
        (supabase as any).from("profiles").select("active,guest_tier,allowed_screens").eq("id", userId).maybeSingle(),
      ]);
      if (error || profile.error || !profile.data?.active) {
        if (current()) { setAccessRole(null); setAllowedScreens([]); }
        return;
      }
      const roles = (data ?? []).map((item) => item.role);
      if (current()) { setAllowedScreens(Array.isArray(profile.data.allowed_screens)?profile.data.allowed_screens:[]); setAccessRole(roles.includes("administrador") ? "administrador" : roles.includes("convidado") ? (profile.data.guest_tier === "master" ? "convidado_master" : "convidado_junior") : null); }
      } catch { if (current()) { setAccessRole(null); setAllowedScreens([]); } }
    };
    void loadRole();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "INITIAL_SESSION") { ++requestVersion; setAccessRole(undefined); setAllowedScreens([]); } queueMicrotask(() => { void loadRole(); }); });
    const refresh=()=>{void loadRole();};
    window.addEventListener("focus",refresh);
    const timer=window.setInterval(refresh,10000);
    return () => { active = false; subscription.unsubscribe(); window.removeEventListener("focus",refresh); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("role-consulta", isConsulta);
    return () => document.body.classList.remove("role-consulta");
  }, [isConsulta]);

  useEffect(() => {
    if (!isConsulta) return;
    const guardMutation = (event: Event) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-role-sensitive]")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    for (const type of ["click", "change", "submit"]) document.addEventListener(type, guardMutation, true);
    return () => {
      for (const type of ["click", "change", "submit"]) document.removeEventListener(type, guardMutation, true);
    };
  }, [isConsulta]);

  useEffect(() => {
    if (screen !== PLANNING_SCREEN) return;
    const canonical = planningPublicUrl(new URL(window.location.href));
    if (canonical) router.history.replace(canonical.pathname + canonical.search + canonical.hash);
  }, [router, screen, publicHref]);

  const navigateToScreen = useCallback((target: ScreenKey) => {
    if (accessRole !== "administrador" && (accessRole !== "convidado" || !allowedScreens.includes(target) || (target === "parametros" || target === "auditoria"))) return;
    const url = new URL(window.location.href);
    url.pathname = "/";
    url.searchParams.set("tela", target);
    const destination = planningPublicUrl(url) ?? url;
    if (destination.href !== window.location.href) {
      router.history.push(destination.pathname + destination.search + destination.hash);
    }
  }, [router, accessRole, allowedScreens]);

  useEffect(() => {
    const onNavigate = (event: Event) => {
      const target = (event as CustomEvent<ScreenKey>).detail;
      if (target) navigateToScreen(target);
    };
    window.addEventListener("dp-success:navigate", onNavigate);
    return () => window.removeEventListener("dp-success:navigate", onNavigate);
  }, [navigateToScreen]);

  useEffect(() => {
    if(accessRole !== "convidado" || allowedScreens.includes(screen)) return;
    void (supabase as any).rpc("log_system_activity", {_action:"ACCESS_DENIED",_entity:screen});
  }, [screen, accessRole, allowedScreens.join(",")]);
  const Screen = screen === "dashboard" ? null : screenComponents[screen];

  return (
    <AppShell
      screen={screen}
      isConsulta={isConsulta}
      canOpenSettings={accessRole==="administrador"}
      canView={canView}
      collapsed={sidebarCollapsed}
      onNavigate={navigateToScreen}
      onToggleCollapsed={() => setSidebarCollapsed(value => !value)}
    >
      {!canView(screen) ? (
        <div className="flex min-h-[60vh] items-center justify-center p-6 text-center text-sm text-muted-foreground">
          {accessRole === undefined ? "Verificando acesso..." : "Esta tela não está autorizada para seu perfil. Selecione uma opção disponível no menu."}
        </div>
      ) : Screen ? (
          <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground">Carregando tela...</div>}>
            {screen === "parametros" ? <Parametros readOnly={isConsulta} /> : screen === "ponto-avulso" ? <PontoAvulso canEdit={!isConsulta} /> : <Screen />}
          </Suspense>
        ) : <DashboardHome canManageDivergences={!isConsulta} />}
    </AppShell>
  );
}

function AppShell({
  screen, isConsulta, canOpenSettings, canView, collapsed, onNavigate, onToggleCollapsed, children,
}: {
  screen: ScreenKey;
  isConsulta: boolean;
  canOpenSettings: boolean;
  canView: (key:ScreenKey)=>boolean;
  collapsed: boolean;
  onNavigate: (screen: ScreenKey) => void;
  onToggleCollapsed: () => void;
  children: ReactNode;
}) {
  const [managementOpen, setManagementOpen] = useState(false);
  const [closingMenuOpen, setClosingMenuOpen] = useState(false);
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedFlyout, setCollapsedFlyout] = useState<{ group: string; top: number } | null>(null);

  const go = (key: ScreenKey) => {
    if(!canView(key))return;
    onNavigate(key);
    setMobileMenuOpen(false);
    setCollapsedFlyout(null);
  };

  const planningBrandLink = {
    href: canView(PLANNING_SCREEN) ? PLANNING_PATH : undefined,
    "aria-label": canView(PLANNING_SCREEN) ? "DP Success, abrir Planejamento Mensal" : "DP Success",
    title: canView(PLANNING_SCREEN) ? "Abrir Planejamento Mensal" : "DP Success",
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go(PLANNING_SCREEN);
    },
  };

  // Mantém todos os grupos recolhidos ao entrar; navegar entre telas não os expande automaticamente.
  useEffect(() => {
    setCollapsedFlyout(null);
  }, [screen]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!collapsedFlyout) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCollapsedFlyout(null);
    };
    const closeOnOutside = (event: globalThis.MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-sidebar-flyout-root]")) {
        setCollapsedFlyout(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("mousedown", closeOnOutside);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("mousedown", closeOnOutside);
    };
  }, [collapsedFlyout]);

  const buttonClass = (key: ScreenKey) =>
    `dp-sidebar-item group relative flex min-h-10 w-full items-center py-2 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring ${screen === key ? "dp-sidebar-item-active font-semibold" : "text-sidebar-foreground hover:bg-sidebar-accent"} ${collapsed ? "justify-center px-2" : "gap-3 px-3"}`;

  const sectionButtonClass = (active: boolean) =>
    `dp-sidebar-group-label flex min-h-10 w-full items-center px-3 py-2 text-left text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring ${active ? "dp-sidebar-group-active" : ""} ${collapsed ? "justify-center px-0" : "justify-start gap-3"}`;

  const sidebarGroups: {
    id: string;
    label: string;
    Icon: LucideIcon;
    open: boolean;
    setOpen: (value: boolean | ((current: boolean) => boolean)) => void;
    items: [string, ScreenKey][];
  }[] = [
    { id: "analysis", label: "Análise", Icon: Gauge, open: managementOpen, setOpen: setManagementOpen, items: [
      ["Dashboard", "dashboard"], ["KPIs", "kpis"], ["Comparativos", "comparativos"], ["Relatórios", "relatorios"],
    ] },
    { id: "closing", label: "Ponto", Icon: Timer, open: closingMenuOpen, setOpen: setClosingMenuOpen, items: [
      ["Fechamento de Ponto", "fechamento-ponto"], ["Importar cartão de ponto", "importar-cartao-ponto"], ["Lançamentos", "lancamentos"], ["Banco de Horas", "banco-horas"], ["Pagamentos", "pagamentos"], ["Faltas e Folgas", "ocorrencias"], ["Declarações e Atestados", "atestados"],
    ] },
    { id: "cadastro", label: "Cadastro", Icon: FilePenLine, open: companyMenuOpen, setOpen: setCompanyMenuOpen, items: [
      ["Empresas", "empresas"], ["Funcionários", "funcionarios"], ["Cargos", "cargos"], ["Departamentos", "departamentos"], ["Jornadas / Escalas", "jornadas-escalas"],
    ] },
    { id: "organization", label: "Organização", Icon: FolderOpen, open: tasksOpen, setOpen: setTasksOpen, items: [
      ["Planejamento Mensal", "planejamento-mensal"], ["Tarefas", "tarefas"],
    ] },
    { id: "people", label: "Pessoas", Icon: UsersRound, open: peopleOpen, setOpen: setPeopleOpen, items: [
      ["Férias", "ferias"], ["Diário de Ocorrências", "diario-ocorrencias"], ["Passivos", "passivos"],
    ] },
  ];
  if (canView("auditoria") || canView("parametros")) sidebarGroups.push({
    id:"admin", label:"Administração", Icon:Settings, open:adminOpen, setOpen:setAdminOpen,
    items:[["Auditoria do Sistema","auditoria"],[isConsulta ? "Configurações e feriados" : "Usuários e permissões / convites","parametros"]],
  });
  const groups = sidebarGroups.map(group => ({
    ...group,
    items: group.items.filter(([,key])=>canView(key)).map(([label, key]) => [label, key, getScreenIcon(label)] as const),
  })).filter(group=>group.items.length>0);

  const ManualTimeIcon = getScreenIcon("Ponto Avulso");
  const activeGroup = groups.find(group => group.items.some(([, key]) => key === screen))?.id;
  const openCollapsedGroup = (event: MouseEvent<HTMLButtonElement>, groupId: string) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setCollapsedFlyout(current => current?.group === groupId ? null : { group: groupId, top: rect.top });
  };

  return (
    <div className={isConsulta ? "role-consulta min-h-screen bg-background" : "min-h-screen bg-background"}>
      <MobileMenu.Root open={mobileMenuOpen} onOpenChange={(open) => {
        if (open) groups.find(group => group.id === activeGroup)?.setOpen(true);
        setMobileMenuOpen(open);
      }}>
        <div className="dp-mobile-topbar sticky top-0 z-30 flex items-center justify-between gap-2 border-b bg-background/95 px-4 shadow-sm backdrop-blur lg:hidden">
          <a {...planningBrandLink} className="flex min-w-0 items-center gap-2.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Clock3 className="h-5 w-5 shrink-0 dp-sidebar-brand-icon" strokeWidth={1.8} aria-hidden="true" />
            <span className="truncate font-display text-sm font-semibold tracking-tight dp-sidebar-brand-title">DPSUCCESS</span>
          </a>
          <MobileMenu.Trigger asChild>
            <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-2 border px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Menu className="h-4 w-4" aria-hidden="true" /> Menu
            </button>
          </MobileMenu.Trigger>
        </div>

        <MobileMenu.Portal>
          <MobileMenu.Overlay className="fixed inset-0 z-[70] bg-foreground/40 lg:hidden" />
          <MobileMenu.Content aria-describedby={undefined} asChild>
            <aside className="dp-sidebar dp-mobile-nav fixed inset-y-0 left-0 z-[71] flex w-[min(88vw,22rem)] flex-col border-r lg:hidden">
              <MobileMenu.Title className="sr-only">Menu de navegação</MobileMenu.Title>
              <div className="dp-sidebar-header flex h-[76px] shrink-0 items-center justify-between border-b px-4">
                <a {...planningBrandLink} className="flex min-w-0 items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
                  <Clock3 className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <div className="min-w-0"><p className="font-display text-base font-bold tracking-tight">DP SUCCESS</p><p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em]">RH · DP · GESTÃO</p></div>
                </a>
                <MobileMenu.Close asChild>
                  <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring" aria-label="Fechar menu"><X className="h-5 w-5" strokeWidth={1.8} /></button>
                </MobileMenu.Close>
              </div>
              <nav aria-label="Navegação principal" className="dp-sidebar-nav min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
                {groups.map(group => (
                  <section key={group.id} className="dp-sidebar-group mb-3">
                    <button type="button" onClick={() => group.setOpen(value => !value)} className={sectionButtonClass(group.id === activeGroup)} aria-expanded={group.open}>
                      <span>{group.label}</span><ChevronDown className={`h-4 w-4 transition-transform duration-150 ${group.open ? "rotate-0" : "-rotate-90"}`} strokeWidth={1.8} />
                    </button>
                    {group.open && <div className="mt-1 space-y-1">
                      {group.items.map(([label, key, Icon]) => (
                        <button key={key} type="button" onClick={() => go(key)} aria-current={screen === key ? "page" : undefined} className={`dp-sidebar-item relative flex min-h-10 w-full items-center gap-3 px-3 py-2 text-left text-sm font-medium transition-colors duration-150 ${screen === key ? "dp-sidebar-item-active font-semibold" : ""}`}>
                          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} /><span>{label}</span>
                        </button>
                      ))}
                    </div>}
                  </section>
                ))}
                {canView("ponto-avulso") && <button type="button" onClick={() => go("ponto-avulso")} aria-current={screen === "ponto-avulso" ? "page" : undefined} className={`dp-sidebar-item relative flex min-h-10 w-full items-center gap-3 px-3 py-2 text-left text-sm font-medium transition-colors duration-150 ${screen === "ponto-avulso" ? "dp-sidebar-item-active font-semibold" : ""}`}>
                  <ManualTimeIcon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} /><span>Ponto Avulso</span>
                </button>}
              </nav>
              <SidebarProfile canOpenSettings={canOpenSettings} collapsed={false} onNavigate={go} />
            </aside>
          </MobileMenu.Content>
        </MobileMenu.Portal>
      </MobileMenu.Root>

      <aside aria-label="Barra lateral principal" className={`dp-sidebar ${collapsed ? "dp-sidebar-collapsed" : ""} fixed inset-y-0 left-0 z-40 hidden border-r transition-[width] duration-300 ease-in-out lg:flex lg:flex-col ${collapsed ? "w-[76px]" : "w-[248px]"}`}>
        <div className={`dp-sidebar-header flex h-[82px] shrink-0 items-center border-b ${collapsed ? "flex-col justify-center gap-1 px-2" : "justify-between px-4"}`}>
          {!collapsed && (
            <a {...planningBrandLink} className="flex min-w-0 items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
              <Clock3 className="h-8 w-8 shrink-0 dp-sidebar-brand-icon" strokeWidth={1.7} aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-display text-[17px] font-bold leading-none tracking-[-0.035em] dp-sidebar-brand-title">DPSUCCESS</div>
                <div className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] dp-sidebar-brand-subtitle">RH · DP · GESTÃO</div>
              </div>
            </a>
          )}
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={`flex h-9 w-9 shrink-0 items-center justify-center transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring `}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            aria-expanded={!collapsed}
          >
            <Menu className="h-[19px] w-[19px]" strokeWidth={1.8} />
          </button>
        </div>

        <nav aria-label="Navegação principal" className="dp-sidebar-nav sidebar-scrollbar-hidden flex-1 space-y-2 overflow-x-visible overflow-y-auto">
          {groups.map(group => (
            <section key={group.id} className="dp-sidebar-group relative" data-sidebar-flyout-root>
              <button
                type="button"
                onClick={collapsed ? event => openCollapsedGroup(event, group.id) : () => group.setOpen(value => !value)}
                className={sectionButtonClass(group.id === activeGroup)}
                aria-expanded={collapsed ? collapsedFlyout?.group === group.id : group.open}
                aria-label={collapsed ? group.label : undefined}
                title={collapsed ? group.label : undefined}
              >
                <group.Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span className={collapsed ? "sr-only" : "truncate"}>{group.label}</span>
                {!collapsed && <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform duration-150 ${group.open ? "rotate-0" : "-rotate-90"}`} strokeWidth={1.8} />}
              </button>
              {!collapsed && group.open && (
                <div className="mt-1 space-y-1">
                  {group.items.map(([label, key, Icon]) => (
                    <button key={key} type="button" onClick={() => go(key)} aria-current={screen === key ? "page" : undefined} className={buttonClass(key)}>
                      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} /><span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
              {collapsed && collapsedFlyout?.group === group.id && (
                <div
                  className="dp-sidebar-flyout fixed z-[80] w-64 border p-2 shadow-xl"
                  style={{ top: `${Math.min(collapsedFlyout.top, Math.max(12, window.innerHeight - 390))}px`, left: "76px" }}
                  role="menu"
                  aria-label={group.label}
                  data-sidebar-flyout-root
                >
                  <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.12em]">{group.label}</p>
                  {group.items.map(([label, key, Icon]) => (
                    <button key={key} type="button" role="menuitem" onClick={() => go(key)} aria-current={screen === key ? "page" : undefined} className={`dp-sidebar-item relative flex min-h-10 w-full items-center gap-3 px-3 py-2 text-left text-sm font-medium ${screen === key ? "dp-sidebar-item-active font-semibold" : ""}`}>
                      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} /><span>{label}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
          {canView("ponto-avulso") && <button type="button" onClick={() => go("ponto-avulso")} aria-current={screen === "ponto-avulso" ? "page" : undefined} title={collapsed ? "Ponto Avulso" : undefined} className={buttonClass("ponto-avulso")}>
            <ManualTimeIcon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
            <span className={collapsed ? "sr-only" : "truncate"}>Ponto Avulso</span>
          </button>}
        </nav>
        <SidebarProfile canOpenSettings={canOpenSettings} collapsed={collapsed} onNavigate={go} />
      </aside>

      <main className={`dp-app-main min-h-screen min-w-0 transition-[padding] duration-300 ease-in-out ${collapsed ? "lg:pl-[76px]" : "lg:pl-[248px]"}`}>
        {children}
      </main>
    </div>
  );
}

function SidebarProfile({ collapsed, onNavigate, canOpenSettings }: { collapsed: boolean; canOpenSettings: boolean; onNavigate: (screen: ScreenKey) => void }) {
  const { name, role: profileRole } = useAccountIdentity();
  const role = accessRoleLabel(profileRole);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/login";
  };
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "DP";

  return (
    <div className="dp-sidebar-footer border-t border-sidebar-border p-3">
      <div className={`flex items-center ${collapsed ? "flex-col gap-2" : "gap-2"}`}>
        <div className={`flex min-w-0 flex-1 items-center ${collapsed ? "flex-col gap-2" : "gap-3"}`}>
          <div className="dp-sidebar-avatar flex h-10 w-10 shrink-0 items-center justify-center text-sm font-semibold" aria-hidden="true">{initials}</div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-sidebar-foreground">{name}</p>
              <p className="mt-0.5 truncate text-xs text-sidebar-foreground/80">{role}</p>
            </div>
          )}
        </div>
        <div className={`flex shrink-0 items-center ${collapsed ? "flex-col gap-1" : "gap-1"}`}>
          {canOpenSettings && <button
            type="button"
            onClick={() => onNavigate("parametros")}
            className="flex h-10 w-10 items-center justify-center text-sidebar-foreground/80 transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            title="Configurações"
            aria-label="Configurações"
          >
            <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className={`dp-sidebar-logout flex min-h-10 items-center justify-center gap-2 px-2 text-sm font-medium transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring ${collapsed ? "w-10" : ""}`}
            title="Sair do sistema"
            aria-label="Sair do sistema"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.8} />
            {!collapsed && <span>Sair</span>}
          </button>
        </div>
      </div>
    </div>
  );
}

function EmployeeDonut({ label, slices, colors, onSelect }: {
  label: string;
  slices: { name: string; minutes: number; contributors: ChartEmployee[]; id?: string }[];
  colors: string[];
  onSelect: (name: string, people: ChartEmployee[]) => void;
}) {
  const total = slices.reduce((sum, item) => sum + Math.max(0, item.minutes), 0);
  let angle = 0;
  const point = (radians: number) => `${100 + 72 * Math.cos(radians)} ${100 + 72 * Math.sin(radians)}`;
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" role="group" aria-label={label}>
      {slices.map((item, index) => {
        if (item.minutes <= 0 || !total) return null;
        const sweep = item.minutes / total * 2 * Math.PI;
        const start = angle;
        angle += sweep;
        const props = {
          fill: "none", stroke: colors[index % colors.length], strokeWidth: 28,
          className: "cursor-pointer", onClick: () => onSelect(item.name, item.contributors),
        };
        return item.minutes === total
          ? <circle key={item.id ?? item.name} cx="100" cy="100" r="72" {...props} />
          : <path key={item.id ?? item.name} d={`M ${point(start)} A 72 72 0 ${sweep > Math.PI ? 1 : 0} 1 ${point(angle)}`} {...props} />;
      })}
    </svg>
  );
}

function DashboardHome({ canManageDivergences }: { canManageDivergences: boolean }) {
  const chart = useChartEmployees();
  const navigate = useNavigate();
  const [companyFilter, setCompanyFilter] = useState("");
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState("");
  const [loadingAttendance, setLoadingAttendance] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [bankTotals, setBankTotals] = useState<{ bankBalance: number; payableBalance: number } | "loading" | "error" | null>("loading");
  const [metrics, setMetrics] = useState({ periodId: "", expected: 0, allowances: 0, employees: 0, absenceDays: 0, certificates: 0, absenteeism: 0, turnover: 0, admissions: 0, terminations: 0, period: "Nenhuma competência" });
  const [departments, setDepartments] = useState<Array<{ name: string; minutes: number; contributors: ChartEmployee[] }>>([]);
  const [individualDebits, setIndividualDebits] = useState<Array<ChartEmployee & { minutes: number }>>([]);
  const [occurrenceHours, setOccurrenceHours] = useState<Array<{ name: string; minutes: number; contributors: ChartEmployee[] }>>([]);
  const [absencePeople, setAbsencePeople] = useState<Array<{ name: string; count: number }>>([]);
  const [folgaPeople, setFolgaPeople] = useState<Array<{ name: string; count: number }>>([]);
  const [declarationPeople, setDeclarationPeople] = useState<Array<{ name: string; count: number }>>([]);
  const [certificatePeople, setCertificatePeople] = useState<Array<{ name: string; count: number }>>([]);
  const [competenceNote, setCompetenceNote] = useState("");
  const [competenceNotes, setCompetenceNotes] = useState<Array<{ id: string; note: string; created_at: string; completed: boolean }>>([]);
  const [savingNote, setSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [noteActionId, setNoteActionId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("Usuário RH");
  const [userRoleLabel, setUserRoleLabel] = useState("Usuário RH");

  useEffect(() => {
    let cancelled = false;
    setLoadingAttendance(true);
    setLoadError("");
    setBankTotals("loading");
    void (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (cancelled) return;
      if (!sessionData.session) {
        await navigate({ to: "/login", replace: true });
        return;
      }
      setUserEmail(sessionData.session.user.email || "Usuário RH");
      const db = supabase;
      const { data: profile } = await (supabase as any)
        .from("profiles")
        .select("role")
        .eq("id", sessionData.session.user.id)
        .maybeSingle();
      setUserRoleLabel(profile?.role === "administrador" ? "Administrador" : "Convidado");
      // Carrega primeiro apenas o contexto necessário para a primeira pintura.
      // Os dados operacionais são buscados depois, já filtrados pela competência.
      const [emps, comp] = await Promise.all([
        db.from("employees").select("id,full_name,department_id,work_schedule_id,hire_date,termination_date,status,company_id,departments(name)"),
        db.from("time_periods").select("*").lte("start_date", todayInSaoPaulo()).order("start_date", { ascending: false }),
      ]);

      if (cancelled) return;
      if (emps.error || comp.error) throw new Error(emps.error?.message ?? comp.error?.message);
      const available = comp.data ?? [];
      setPeriods(available.filter(period => period.end_date > HISTORICAL_ATTENDANCE_CUTOFF));
      const competence = available.find(period => period.id === selectedPeriodId) ?? available[0];

      // Mantém no Dashboard as mesmas datas de desligamento já validadas
      // e usadas na tela de KPIs quando o cadastro antigo está incompleto.
      const confirmedTerminationDates: Record<string, string> = {
        "ANILEI APARECIDO ALVES": "2026-05-22",
        "ANTONIO LUIS LIMA JUNIOR": "2026-07-30",
        "EDINILSON DE ALMEIDA SILVA": "2026-05-29",
        "EMILIO PICOLI FRACAROLLI": "2026-06-05",
        "FELIPE HILMANN": "2026-07-30",
      };
      const allEmployees = (emps.data ?? []).filter((employee: any) => !companyFilter || employee.company_id === companyFilter).map((employee: any) => {
        const normalizedName = String(employee.full_name ?? "")
          .normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
        return {
          ...employee,
          hireDate: employee.hire_date ?? null,
          status: String(employee.status ?? "ativo").trim().toLowerCase(),
          termination_date: employee.termination_date ?? confirmedTerminationDates[normalizedName] ?? null,
        };
      });
      if (competence) {
        const { data: noteRows, error: notesError } = await db
          .from("dashboard_competence_notes")
          .select("id,note,created_at,completed")
          .eq("period_id", competence.id)
          .order("created_at", { ascending: true });
        if (cancelled) return;
        if (notesError) {
          console.error("Falha ao carregar comentários da competência:", notesError.message);
          setCompetenceNotes([]);
        } else {
          setCompetenceNotes((noteRows ?? []).map((row: any) => ({
            id: String(row.id),
            note: String(row.note ?? ""),
            created_at: String(row.created_at ?? ""),
            completed: Boolean(row.completed),
          })));
        }
        setCompetenceNote("");
      } else {
        setCompetenceNotes([]);
        setCompetenceNote("");
      }
      const employees = competence
        ? allEmployees.filter(employee => employeeOverlapsPeriod({
            hireDate: employee.hireDate,
            terminationDate: employee.termination_date,
            status: employee.status,
          }, competence))
        : allEmployees.filter((e: any) => e.status === "ativo");
      const activeEmployeeIds = new Set(employees.map((e: any) => e.id));

      const [
        overtimeRows,
        occ,
        cert,
        timeRows,
        bankRows,
        scheduleRows,
        overrideRows,
        holidayRows,
      ] = competence
        ? await Promise.all([
            fetchAllRows((from, to) => db.from("overtime_records")
              .select("employee_id,minutes,period_id,launch_type,reference_date,launch_group_id,notes")
              .or(`period_id.eq.${competence.id},and(period_id.is.null,reference_date.gte.${competence.start_date},reference_date.lte.${competence.end_date})`)
              .order("id").range(from, to)),
            fetchAllRows((from, to) => db.from("occurrences").select("employee_id,quantity,unit,occurrence_type_id,occurrence_date,end_date,period_id,occurrence_types(code)").eq("period_id", competence.id).order("id").range(from, to)),
            fetchAttendanceCertificates(competence.start_date, competence.end_date),
            fetchAllRows((from, to) => db.from("time_records").select("employee_id,period_id,expected_minutes,worked_minutes").eq("period_id", competence.id).order("id").range(from, to)),
            fetchAllRows((from, to) => db.from("bank_hours_read").select("employee_id,period_id,minutes,kind,adjustment_direction").or(`period_id.eq.${competence.id},and(period_id.is.null,entry_date.gte.${competence.start_date},entry_date.lte.${competence.end_date})`).eq("kind", "debito").order("id").range(from, to)),
            db.from("work_schedules").select("id,weekly_minutes"),
            fetchAllRows((from, to) => db.from("point_closing_overrides").select("employee_id,period_id,expected_minutes,worked_minutes,absence_quantity,certificate_minutes,declaration_minutes,allowance_minutes,debit_minutes,he_60_minutes,he_60_night_minutes,he_100_minutes,he_20_minutes,interjornada_minutes").eq("period_id", competence.id).order("employee_id").order("period_id").range(from, to)),
            db.from("holidays").select("holiday_date").eq("is_demo", false),
          ])
        : [
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
            { data: [], error: null },
          ];
      if (cancelled) return;
      const overrideMissing = overrideRows.error?.code === "PGRST205" || overrideRows.error?.code === "42P01";
      const attendanceError = [overtimeRows, occ, cert, timeRows, bankRows, scheduleRows, holidayRows,
        ...(overrideMissing ? [] : [overrideRows])].find(result => result.error)?.error;
      if (attendanceError) throw new Error(attendanceError.message);
      const scheduleMap = new Map<string, number>((scheduleRows.data ?? []).map((s: any) => [String(s.id), Number(s.weekly_minutes || 0)]));
      const additionalHolidayDates = new Set(
        (holidayRows.data ?? []).map((row: any) => String(row.holiday_date).slice(0, 10)),
      );
      const overtimeData = overtimeRows.data ?? [];
      const occurrences = occ.data ?? [];
      const overrides = (overrideRows.data ?? []) as any[];
      const overrideByEmployee = new Map<string, any>(
        overrides.map((row: any) => [String(row.employee_id), row]),
      );

      const overtimeByEmployee = groupBy(overtimeData, row => String(row.employee_id));
      const overtimeByPerson = allEmployees.map(employee => {
        const id = String(employee.id);
        const override = overrideByEmployee.get(id);
        const composition = override
          ? closingComposition(override)
          : composeMinutes(overtimeByEmployee.get(id) ?? [], []);
        return { id, minutes: overtimeMinutes(composition) };
      });

      const periodId = competence?.id ?? null;
      const currentOccurrences = occurrences.filter((x: any) => periodId && x.period_id === periodId && activeEmployeeIds.has(x.employee_id));
      const codeOf = (x: any) => String(x.occurrence_types?.code ?? "").toLowerCase();
      const absenceRows = currentOccurrences.filter((x: any) => ["falta", "falta_justificada", "falta_injustificada"].includes(codeOf(x)));
      const folgaRows = currentOccurrences.filter((x: any) => ["folga_abonada", "folga_descontada", "folga"].includes(codeOf(x)));
      const declarationRows = currentOccurrences.filter((x: any) => ["declaracao_horas", "declaracao"].includes(codeOf(x)));
      const employeeMap = new Map<string, string>(allEmployees.map((e: any) => [String(e.id), String(e.full_name || "Funcionário")]));
      const countByEmployee = (rows: any[]) => {
        const counts = new Map<string, number>();
        rows.forEach((row: any) => counts.set(String(row.employee_id), (counts.get(String(row.employee_id)) ?? 0) + 1));
        return [...counts.entries()].map(([id, count]) => ({ name: employeeMap.get(id) || "Funcionário", count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
      };
      setAbsencePeople(countByEmployee(absenceRows));
      setFolgaPeople(countByEmployee(folgaRows));
      setDeclarationPeople(countByEmployee(declarationRows));
      const certificateRows = (cert.data ?? []).filter((x: any) => {
        if (!competence) return false;
        return x.start_date <= competence.end_date && x.end_date >= competence.start_date && activeEmployeeIds.has(x.employee_id);
      });
      setCertificatePeople(countByEmployee(certificateRows));

      const occurrencesByEmployee = groupBy(currentOccurrences, row => String(row.employee_id));
      const certificatesByEmployee = groupBy(certificateRows, (row: any) => String(row.employee_id));
      const timeByEmployee = groupBy(timeRows.data ?? [], row => String(row.employee_id));
      const debitsByEmployee = groupBy(bankRows.data ?? [], row => String(row.employee_id));
      const attendance = competence ? employees.map(employee => {
        const id = String(employee.id);
        return {
          id,
          name: employeeMap.get(id) ?? "Funcionário",
          ...summarizeAttendance(competence, {
            hireDate: employee.hireDate,
            terminationDate: employee.termination_date,
            status: employee.status,
          }, {
            weeklyMinutes: scheduleMap.get(String(employee.work_schedule_id ?? "")),
            occurrences: occurrencesByEmployee.get(id) ?? [],
            certificates: certificatesByEmployee.get(id) ?? [],
            timeRecords: timeByEmployee.get(id) ?? [],
            debits: debitsByEmployee.get(id) ?? [],
            manual: overrideByEmployee.get(id),
            holidays: additionalHolidayDates,
          }),
        };
      }) : [];

      const totals = attendance.reduce((sum, row) => ({
        absenceDays: sum.absenceDays + row.absenceDays,
        expected: sum.expected + row.expected,
        lost: sum.lost + row.lost,
        allowances: sum.allowances + row.allowances,
      }), { absenceDays: 0, expected: 0, lost: 0, allowances: 0 });
      setOccurrenceHours(([
        ["Faltas", "absence"],
        ["Folgas", "daysOff"],
        ["Atestados", "certificateMinutes"],
        ["Declarações de horas", "declarations"],
      ] as const).map(([name, field]) => ({
        name,
        minutes: attendance.reduce((sum, row) => sum + row[field], 0),
        contributors: attendance.filter(row => row[field] > 0).map(({ id, name }) => ({ id, name })),
      })));
      setIndividualDebits(attendance
        .filter(row => row.debit > 0)
        .map(({ id, name, debit }) => ({ id, name, minutes: debit }))
        .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name, "pt-BR")));

      const departmentByEmployee = new Map(
        allEmployees.map(employee => [String(employee.id), employee.departments?.name || "Sem departamento"]),
      );
      const deptMap = new Map<string, { name: string; minutes: number; contributors: ChartEmployee[] }>();
      for (const row of overtimeByPerson) {
        if (!row.minutes) continue;
        const name = departmentByEmployee.get(row.id) ?? "Sem departamento";
        const department: { name: string; minutes: number; contributors: ChartEmployee[] } = deptMap.get(name) ?? { name, minutes: 0, contributors: [] };
        department.minutes += row.minutes;
        department.contributors.push({ id: row.id, name: employeeMap.get(row.id) ?? "Funcionário" });
        deptMap.set(name, department);
      }
      setDepartments([...deptMap.values()].sort((a, b) => b.minutes - a.minutes));
      // Renderiza os indicadores principais antes do cálculo mais pesado do Banco de Horas.
      // O saldo detalhado continua sendo carregado em seguida, sem bloquear a primeira pintura.
      const periodLabel = competence ? periodRangeLabel(competence) : "Nenhuma competência";
      const turnoverHeadcount = competence && competence.end_date > "2026-07-20"
        ? allEmployees.filter((employee: any) => (!employee.hire_date || employee.hire_date <= competence.end_date) &&
            (!employee.termination_date || employee.termination_date > competence.end_date)).length
        : employees.length;
      setMetrics({
        employees: employees.length,
        periodId: competence?.id ?? "",
        absenceDays: totals.absenceDays,
        certificates: certificateRows.length,
        expected: totals.expected,
        allowances: totals.allowances,
        absenteeism: absenteeismRate(totals.expected, totals.lost),
        turnover: turnoverHeadcount > 0
          ? (((allEmployees.filter((e: any) => competence && e.hire_date >= competence.start_date && e.hire_date <= competence.end_date).length +
              allEmployees.filter((e: any) => competence && e.termination_date && e.termination_date >= competence.start_date && e.termination_date <= competence.end_date).length) / 2) / turnoverHeadcount) * 100
          : 0,
        admissions: allEmployees.filter((e: any) => competence && e.hire_date >= competence.start_date && e.hire_date <= competence.end_date).length,
        terminations: allEmployees.filter((e: any) => competence && e.termination_date && e.termination_date >= competence.start_date && e.termination_date <= competence.end_date).length,
        period: periodLabel,
      });

      setLoadingAttendance(false);
      if (!competence) {
        setBankTotals(null);
        return;
      }
      const balanceEmployeeIds = allEmployees.filter(employee =>
        (!employee.hire_date || employee.hire_date <= competence.end_date) &&
        (!employee.termination_date || employee.termination_date >= competence.start_date)
      ).map(employee => employee.id);
      const balances = await balancesByEmployees(balanceEmployeeIds).catch(error => {
        console.error("Falha ao carregar o Banco de Horas:", error);
        return null;
      });
      if (cancelled) return;
      if (!balances) {
        setBankTotals("error");
        return;
      }
      const balanceTotals = balanceEmployeeIds.reduce((sum, id) => {
        const rows = balances[id] ?? [];
        return {
          bankBalance: sum.bankBalance + (rows.find(row => row.period.id === competence.id)?.accumulated ?? 0),
          payableBalance: sum.payableBalance + availableForPayment(rows, competence.id),
        };
      }, { bankBalance: 0, payableBalance: 0 });
      setBankTotals(balanceTotals);
    })().catch((error: unknown) => {
      if (cancelled) return;
      setLoadError(error instanceof Error ? error.message : "Não foi possível carregar a competência.");
      setLoadingAttendance(false);
    });
    return () => { cancelled = true; };
  }, [companyFilter, selectedPeriodId, navigate]);

  async function saveCompetenceNote() {
    const text = competenceNote.trim();
    if (!text) {
      window.alert("Escreva um comentário antes de concluir o checkpoint da competência.");
      return;
    }

    setSavingNote(true);
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session) {
      window.alert("Sua sessão expirou. Entre novamente para salvar os comentários.");
      setSavingNote(false);
      return;
    }

    if (!metrics.periodId || loadingAttendance || loadError) {
      window.alert("Não foi possível identificar a competência para salvar os comentários.");
      setSavingNote(false);
      return;
    }

    const { data: savedRow, error } = await supabase
      .from("dashboard_competence_notes")
      .insert({
        period_id: metrics.periodId,
        note: text,
        updated_by: sessionData.session.user.id,
      })
      .select("id,note,created_at,completed")
      .single();

    if (error || !savedRow) {
      console.error("Falha ao salvar comentário da competência:", error?.message);
      window.alert("Não foi possível salvar o comentário. Tente novamente.");
      setSavingNote(false);
      return;
    }

    setCompetenceNotes(current => [...current, {
      id: String(savedRow.id),
      note: String(savedRow.note ?? text),
      created_at: String(savedRow.created_at ?? new Date().toISOString()),
      completed: Boolean(savedRow.completed),
    }]);
    setCompetenceNote("");
    setSavingNote(false);
  }

  async function updateCompetenceNote(id: string) {
    const text = editingNoteText.trim();
    if (!text) {
      window.alert("O comentário não pode ficar vazio.");
      return;
    }
    setNoteActionId(id);
    const { data, error } = await supabase
      .from("dashboard_competence_notes")
      .update({ note: text })
      .eq("id", id)
      .select("id,note,created_at,completed")
      .single();
    if (error || !data) {
      window.alert("Não foi possível atualizar o comentário. " + (error?.message ?? ""));
      setNoteActionId(null);
      return;
    }
    setCompetenceNotes(rows => rows.map(row => row.id === id ? {
      id: String(data.id),
      note: String(data.note ?? text),
      created_at: String(data.created_at ?? row.created_at),
      completed: Boolean(data.completed),
    } : row));
    setEditingNoteId(null);
    setEditingNoteText("");
    setNoteActionId(null);
  }

  async function deleteCompetenceNote(id: string) {
    if (!window.confirm("Deseja excluir este comentário? Essa ação não pode ser desfeita.")) return;
    setNoteActionId(id);
    const { error } = await supabase
      .from("dashboard_competence_notes")
      .delete()
      .eq("id", id);
    if (error) {
      window.alert("Não foi possível excluir o comentário. " + error.message);
      setNoteActionId(null);
      return;
    }
    setCompetenceNotes(rows => rows.filter(row => row.id !== id));
    if (editingNoteId === id) {
      setEditingNoteId(null);
      setEditingNoteText("");
    }
    setNoteActionId(null);
  }

  async function toggleCompetenceNoteCompleted(id: string, completed: boolean) {
    setNoteActionId(id);
    const { data, error } = await supabase
      .from("dashboard_competence_notes")
      .update({ completed })
      .eq("id", id)
      .select("id,completed")
      .single();
    if (error || !data) {
      window.alert("Não foi possível atualizar o status do comentário. " + (error?.message ?? ""));
      setNoteActionId(null);
      return;
    }
    setCompetenceNotes(rows => rows.map(row => row.id === id ? { ...row, completed: Boolean(data.completed) } : row));
    setNoteActionId(null);
  }

  async function signOut() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  const debitSegments = individualDebits.slice(0, 5).map(item => ({ ...item, contributors: [item] }));
  const otherDebits = individualDebits.slice(5);
  if (otherDebits.length) {
    debitSegments.push({
      id: "outros", name: "Outros",
      minutes: otherDebits.reduce((sum, item) => sum + item.minutes, 0),
      contributors: otherDebits,
    });
  }

  const departmentOvertimeTotal = departments.reduce((sum, department) => sum + department.minutes, 0);
  const cards = [
    ["Funcionários ativos", String(metrics.employees), UsersRound, "ativos na competência"],
    ["Absenteísmo", metrics.expected > 0 ? formatPercentage(metrics.absenteeism) : "Sem dados", CalendarX, `${minutesToHours(metrics.allowances)} de abonos`],
    ["Turnover", metrics.turnover.toFixed(1) + "%", TrendingUp, metrics.admissions + " admissões · " + metrics.terminations + " desligamentos"],
    ["Banco de horas", bankTotals && typeof bankTotals === "object" ? fmt(bankTotals.bankBalance) : "—", WalletCards,
      bankTotals === "loading" ? "Carregando saldo…" : bankTotals === "error" ? "Falha ao consultar o saldo" :
        bankTotals ? `acumulado · ${minutesToHours(bankTotals.payableBalance)} disponível para pagamento` : "Sem competência"],
  ] as const;

  return (
    <div className="min-h-screen bg-background">
        <header className="dp-screen-topbar border-b bg-card/80 px-4 py-4 backdrop-blur sm:px-6">
          <div className="mx-auto flex w-full max-w-[1500px] items-center justify-between gap-4">
            <a href="/" className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
              <ChevronLeft className="h-4 w-4" />Voltar
            </a>
            <ScreenBrand name="Dashboard" />
          </div>
        </header>
        <div className="dp-screen-content mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-6">
          <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-[#102b35] via-[#123c40] to-[#075c50] px-5 py-6 text-white shadow-lg sm:px-7 sm:py-7">
            <div className="pointer-events-none absolute -right-10 -top-20 -z-10 h-56 w-56 rounded-full bg-[#06CAA0]/20 blur-3xl" />
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#7cebd0]">ANÁLISE • DP SUCCESS</p>
                <h1 style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff" }} className="!text-white text-2xl font-semibold tracking-tight sm:text-[30px]">Dashboard</h1>
                <p className="mt-2 text-sm text-slate-200">Resumo executivo de RH e DP da competência selecionada.</p>
              </div>
              <div className="min-w-[190px] rounded-xl border border-white/15 bg-white/[0.08] px-5 py-3 backdrop-blur-sm">
                <p className="text-xs font-medium text-slate-200">Competência</p>
                <p className="mt-1 text-lg font-semibold text-white">{loadingAttendance ? "Carregando…" : metrics.period}</p>
              </div>
            </div>
          </section>
          <Card className="mt-6 grid min-w-0 gap-4 p-3 sm:grid-cols-2 sm:p-4">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Empresa
              <CompanyFilter value={companyFilter} onChange={setCompanyFilter} />
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Competência
              <select value={selectedPeriodId} disabled={savingNote || noteActionId !== null}
                onChange={event => {
                  setLoadingAttendance(true);
                  setCompetenceNotes([]);
                  setCompetenceNote("");
                  setEditingNoteId(null);
                  setEditingNoteText("");
                  setSelectedPeriodId(event.target.value);
                }} className="dp-filter-control dp-filter-select">
                <option value="">Competência atual</option>
                {periods.map(period => <option key={period.id} value={period.id}>{periodRangeLabel(period)}</option>)}
              </select>
            </label>
          </Card>
          {loadError && <p role="alert" className="mt-3 text-sm text-destructive">Falha ao carregar os dados. {loadError}</p>}
          <section className="mt-6 grid gap-3 min-[375px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {cards.map(([label, value, Icon, detail]) => (
              <Card key={label} className="min-w-0 p-3.5 sm:p-5">
                <div className="flex items-start justify-between gap-2 sm:gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-2 break-words text-xl font-bold tracking-tight tabular-nums sm:text-2xl">{loadingAttendance || loadError ? "—" : value}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{loadingAttendance || loadError ? "" : detail}</p>
                  </div>
                  <div className="shrink-0 rounded-xl bg-primary/10 p-1.5 text-primary sm:p-2.5"><Icon className="h-4 w-4 sm:h-5 sm:w-5" /></div>
                </div>
              </Card>
            ))}
          </section>
          <section className="mt-6">
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Resumo da competência</p>
              <h2 className="mt-1 text-xl font-bold">Ocorrências por funcionário</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("dp-success:navigate", { detail: "ocorrencias" }))} className="text-left">
                <Card className="h-full p-3.5 transition-shadow hover:shadow-md">
                  <CalendarX className="h-4 w-4 text-primary" />
                  <p className="mt-2 text-xs text-muted-foreground">Faltas</p>
                  <p className="mt-1 text-lg font-bold">{absencePeople.reduce((sum, item) => sum + item.count, 0)} registros</p>
                  <div className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t pt-2">
                    {absencePeople.map(item => <div key={item.name} className="flex items-start justify-between gap-2 text-[11px]"><span className="min-w-0 truncate font-medium">{item.name}</span><span className="shrink-0 font-semibold">{item.count}</span></div>)}
                    {!absencePeople.length && <p className="text-[11px] text-muted-foreground">Nenhuma falta registrada.</p>}
                  </div>
                </Card>
              </button>
              <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("dp-success:navigate", { detail: "ocorrencias" }))} className="text-left">
                <Card className="h-full p-3.5 transition-shadow hover:shadow-md">
                  <CalendarCheck className="h-4 w-4 text-primary" />
                  <p className="mt-2 text-xs text-muted-foreground">Folgas</p>
                  <p className="mt-1 text-lg font-bold">{folgaPeople.reduce((sum, item) => sum + item.count, 0)} registros</p>
                  <div className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t pt-2">
                    {folgaPeople.map(item => <div key={item.name} className="flex items-start justify-between gap-2 text-[11px]"><span className="min-w-0 truncate font-medium">{item.name}</span><span className="shrink-0 font-semibold">{item.count}</span></div>)}
                    {!folgaPeople.length && <p className="text-[11px] text-muted-foreground">Nenhuma folga registrada.</p>}
                  </div>
                </Card>
              </button>
              <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("dp-success:navigate", { detail: "atestados" }))} className="text-left">
                <Card className="h-full p-3.5 transition-shadow hover:shadow-md">
                  <ClipboardCheck className="h-4 w-4 text-primary" />
                  <p className="mt-2 text-xs text-muted-foreground">Declarações</p>
                  <p className="mt-1 text-lg font-bold">{declarationPeople.reduce((sum, item) => sum + item.count, 0)} registros</p>
                  <div className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t pt-2">
                    {declarationPeople.map(item => <div key={item.name} className="flex items-start justify-between gap-2 text-[11px]"><span className="min-w-0 truncate font-medium">{item.name}</span><span className="shrink-0 font-semibold">{item.count}</span></div>)}
                    {!declarationPeople.length && <p className="text-[11px] text-muted-foreground">Nenhuma declaração registrada.</p>}
                  </div>
                </Card>
              </button>
              <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("dp-success:navigate", { detail: "atestados" }))} className="text-left">
                <Card className="h-full p-3.5 transition-shadow hover:shadow-md">
                  <Stethoscope className="h-4 w-4 text-primary" />
                  <p className="mt-2 text-xs text-muted-foreground">Atestados</p>
                  <p className="mt-1 text-lg font-bold">{certificatePeople.reduce((sum, item) => sum + item.count, 0)} registros</p>
                  <div className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t pt-2">
                    {certificatePeople.map(item => <div key={item.name} className="flex items-start justify-between gap-2 text-[11px]"><span className="min-w-0 truncate font-medium">{item.name}</span><span className="shrink-0 font-semibold">{item.count}</span></div>)}
                    {!certificatePeople.length && <p className="text-[11px] text-muted-foreground">Nenhum atestado registrado.</p>}
                  </div>
                </Card>
              </button>
            </div>
          </section>

          <section className="mt-6">
            <Card className="p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">Registro da competência</p>
                  <h2 className="mt-1 text-xl font-bold">Comentários da competência</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Registre observações importantes sobre o fechamento desta competência.</p>
                </div>
                {competenceNotes.length > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"><ClipboardCheck className="h-4 w-4" />{competenceNotes.length} {competenceNotes.length === 1 ? "comentário salvo" : "comentários salvos"}</span>}
              </div>
              {competenceNotes.length > 0 && (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {competenceNotes.map((item, index) => (
                    <article key={item.id} className={`rounded-xl border p-4 shadow-sm transition-colors ${item.completed ? "border-primary/40 bg-primary/[0.04]" : "bg-background"}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.completed ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
                          {item.completed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ClipboardCheck className="h-3.5 w-3.5" />}
                          {item.completed ? "Concluído" : `Registro ${index + 1}`}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {item.created_at && !Number.isNaN(new Date(item.created_at).getTime())
                            ? new Date(item.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
                            : ""}
                        </span>
                      </div>
                      {editingNoteId === item.id ? (
                        <div className="mt-3 space-y-2">
                          <textarea value={editingNoteText} onChange={event => setEditingNoteText(event.target.value)} rows={3} className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                          <div className="flex flex-wrap justify-end gap-2">
                            <button type="button" onClick={() => { setEditingNoteId(null); setEditingNoteText(""); }} disabled={noteActionId === item.id} className="rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">Cancelar</button>
                            <button data-role-sensitive type="button" onClick={() => void updateCompetenceNote(item.id)} disabled={noteActionId === item.id || !editingNoteText.trim()} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-60">
                              <Save className="h-3.5 w-3.5" />{noteActionId === item.id ? "Salvando..." : "Salvar edição"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className={`mt-3 whitespace-pre-wrap break-words text-sm leading-6 ${item.completed ? "text-muted-foreground" : ""}`}>{item.note}</p>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                        <button data-role-sensitive type="button" onClick={() => void toggleCompetenceNoteCompleted(item.id, !item.completed)} disabled={noteActionId === item.id || editingNoteId === item.id} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50">
                          {item.completed ? <RotateCcw className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                          {item.completed ? "Reabrir" : "Marcar como concluído"}
                        </button>
                        <button data-role-sensitive type="button" onClick={() => { setEditingNoteId(item.id); setEditingNoteText(item.note); }} disabled={noteActionId === item.id || editingNoteId !== null} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50">
                          <Pencil className="h-3.5 w-3.5" />Editar
                        </button>
                        <button data-role-sensitive type="button" onClick={() => void deleteCompetenceNote(item.id)} disabled={noteActionId === item.id || editingNoteId === item.id} className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/5 disabled:opacity-50">
                          <Trash2 className="h-3.5 w-3.5" />{noteActionId === item.id ? "Processando..." : "Excluir"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              <textarea
                data-role-sensitive
                value={competenceNote}
                onChange={event => setCompetenceNote(event.target.value)}
                placeholder="Escreva uma nova observação sobre o fechamento desta competência..."
                rows={3}
                className="mt-4 w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              />
              <div className="mt-3 flex justify-end">
                <button data-role-sensitive type="button" onClick={() => void saveCompetenceNote()} disabled={loadingAttendance || Boolean(loadError) || savingNote || !competenceNote.trim()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60">
                  <Save className="h-4 w-4" />
                  {savingNote ? "Salvando..." : "Adicionar comentário"}
                </button>
              </div>
            </Card>
          </section>

          {canManageDivergences && <DashboardDivergences competence={metrics.periodId && !loadingAttendance ? metrics.period : ""} />}

          <section className="mt-6">
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Ocorrências da competência</p>
              <h2 className="mt-1 text-xl font-bold">Horas por tipo de ocorrência</h2>
              <p className="mt-1 text-xs text-muted-foreground">Comparativo de horas de faltas, folgas, atestados e declarações, considerando a competência e a empresa selecionadas.</p>
              <div className="mt-5 grid items-center gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
                <div className="relative mx-auto h-52 w-52">
                  <EmployeeDonut label="Gráfico de rosca das horas por tipo de ocorrência" slices={occurrenceHours}
                    colors={["#06CAA0", "#3B82F6", "#8B5CF6", "#F59E0B"]} onSelect={chart.show} />
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xs text-muted-foreground">Total de horas</span>
                    <span className="text-xl font-bold tabular-nums">{fmt(occurrenceHours.reduce((sum, item) => sum + item.minutes, 0))}</span>
                  </div>
                </div>
                <div className="min-w-0 space-y-3">
                  {occurrenceHours.map((item, index) => {
                    const colors = ["#06CAA0", "#3B82F6", "#8B5CF6", "#F59E0B"];
                    const total = occurrenceHours.reduce((sum, value) => sum + value.minutes, 0);
                    const percent = total > 0 ? Math.round(item.minutes / total * 100) : 0;
                    return <button type="button" key={item.name} onClick={() => chart.show(item.name, item.contributors)} className="flex w-full items-center gap-3 border-b pb-3 text-left hover:bg-muted/40 last:border-0">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: colors[index] }} />
                      <span className="min-w-0 flex-1 text-sm font-medium">{item.name}</span>
                      <span className="text-sm font-semibold tabular-nums">{fmt(item.minutes)}</span>
                      <span className="w-10 text-right text-xs text-muted-foreground">{percent}%</span>
                    </button>;
                  })}
                </div>
              </div>
            </Card>
          </section>

          <section className="mt-6 grid items-stretch gap-4 lg:grid-cols-2">
            <Card className="flex h-[390px] min-h-0 flex-col p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Visão rápida</p>
              <h2 className="mt-1 text-xl font-bold">Horas extras por departamento</h2>
              <div className="mt-5 min-h-0 flex-1 space-y-3 overflow-y-auto pr-2">
                {departments.map(d => {
                  const total = Math.max(departmentOvertimeTotal, 1);
                  const width = Math.min(100, (d.minutes / total) * 100);
                  return (
                    <button type="button" key={d.name} onClick={() => chart.show(`Horas extras · ${d.name}`, d.contributors)} className="block w-full rounded text-left hover:bg-muted/40">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium">{d.name}</span>
                        <span className="font-semibold">{fmt(d.minutes)}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary/70" style={{ width: width + "%" }} />
                      </div>
                    </button>
                  );
                })}
                {!departments.length && <p className="py-6 text-sm text-muted-foreground">Nenhum departamento com horas extras registradas.</p>}
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3 text-sm">
                <span className="font-medium">Total de horas extras</span>
                <span className="font-bold tabular-nums">{loadingAttendance || loadError ? "—" : fmt(departmentOvertimeTotal)}</span>
              </div>
            </Card>
            <Card className="flex h-[390px] min-h-0 flex-col p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Controle de horas</p>
              <h2 className="mt-1 text-xl font-bold">Débitos individuais na competência</h2>
              <p className="mt-1 text-xs text-muted-foreground">Débitos registrados por funcionário na competência selecionada.</p>
              <div className="mt-4 grid min-h-0 flex-1 items-center gap-4 sm:grid-cols-[170px_minmax(0,1fr)]">
                <div className="relative mx-auto h-40 w-40">
                  <EmployeeDonut label="Gráfico de rosca dos débitos por funcionário" slices={debitSegments}
                    colors={["#06CAA0", "#3B82F6", "#8B5CF6", "#F97316", "#EF4444", "#FBBF24"]}
                    onSelect={(name, people) => chart.show(`Débitos · ${name}`, people)} />
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xs text-muted-foreground">Total de débitos</span>
                    <span className="text-lg font-bold tabular-nums">{fmt(-individualDebits.reduce((sum, item) => sum + item.minutes, 0))}</span>
                  </div>
                </div>
                <div className="min-h-0 space-y-2 overflow-y-auto pr-1">
                  {(() => {
                    const values = debitSegments;
                    const colors = ["#06CAA0", "#3B82F6", "#8B5CF6", "#F97316", "#EF4444", "#FBBF24"];
                    const total = values.reduce((sum, item) => sum + item.minutes, 0);
                    return values.map((item, index) => <button type="button" key={item.id} onClick={() => chart.show(`Débitos · ${item.name}`, item.contributors)} className="flex w-full items-center gap-2 border-b pb-2 text-left text-sm hover:bg-muted/40 last:border-0">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[index % colors.length] }} />
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{fmt(-item.minutes)}</span>
                      <span className="w-9 text-right text-xs text-muted-foreground">{total > 0 ? Math.round(item.minutes / total * 100) : 0}%</span>
                    </button>);
                  })()}
                  {!individualDebits.length && <p className="py-5 text-sm text-muted-foreground">Nenhum débito individual registrado nesta competência.</p>}
                </div>
              </div>
              <div className="mt-4 border-t pt-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">Total de débitos</span>
                  <span className="font-bold tabular-nums">{fmt(-individualDebits.reduce((sum, item) => sum + item.minutes, 0))}</span>
                </div>
              </div>
            </Card>
          </section>

        </div>
      <ChartEmployeesDialog selection={chart.selection} close={chart.close} />
    </div>
  );
}
