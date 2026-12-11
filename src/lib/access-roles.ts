export const MANAGER_SCREENS = [
  ["dashboard", "Dashboard"],
  ["comparativos", "Comparativos"],
  ["banco-horas", "Banco de Horas"],
  ["ocorrencias", "Faltas e Folgas"],
  ["atestados", "Declarações e Atestados"],
  ["ferias", "Férias"],
  ["planejamento-mensal", "Planejamento Mensal"],
  ["diario-ocorrencias", "Diário de Ocorrências"],
] as const;

export const DIARY_SCREEN = "diario-ocorrencias";

export function isManagerScreen(screen: string) {
  return MANAGER_SCREENS.some(([key]) => key === screen);
}

export function canReadFinancials(role: string | null | undefined) {
  return role === "administrador" || role === "convidado_master";
}

export function accessRoleLabel(role: string | null | undefined) {
  if (role === "administrador") return "Administrador";
  if (role === "master" || role === "convidado_master") return "Sócio";
  if (role === "junior" || role === "convidado_junior" || role === "convidado") return "Gestor";
  return "Usuário";
}
