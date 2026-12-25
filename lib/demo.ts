import type { DemoRole } from "./api";

/** Set while the browser is in the demo, so that its end leads back to /demo and not to the sign-in page. */
const MARK = "arqau-demo";

export function markDemo(on: boolean) {
  if (on) localStorage.setItem(MARK, "1");
  else localStorage.removeItem(MARK);
}
export const wasDemo = () => localStorage.getItem(MARK) !== null;

/** Where a role starts. */
export const DEMO_HOME: Record<DemoRole, string> = { employee: "/dashboard", manager: "/business", owner: "/business" };

type Say = (en: string, ru: string) => string;

export const DEMO_ROLES: DemoRole[] = ["employee", "manager", "owner"];
export const demoRoleText = (role: DemoRole, tx: Say) => ({
  employee: tx("Employee", "Сотрудник"),
  manager: tx("Manager", "Менеджер"),
  owner: tx("Owner", "Владелец"),
}[role]);

/** The next step of the early-pay journey on the pages that belong to it. */
export function demoStep(role: DemoRole, pathname: string, tx: Say): { text: string; next: DemoRole; href: string } | null {
  if (role === "employee" && pathname === "/dashboard/get-money") {
    return { text: tx("Request an amount here. The department's manager decides on it.", "Запросите сумму здесь. Решение примет менеджер отдела."), next: "manager", href: "/business/requests" };
  }
  if (role === "manager" && pathname === "/business/requests") {
    return { text: tx("Approve the request, or reject it with a reason. The owner pays approved ones.", "Одобрите запрос или отклоните с причиной. Одобренные выплачивает владелец."), next: "owner", href: "/business/requests" };
  }
  if (role === "owner" && pathname === "/business/requests") {
    return { text: tx("Mark an approved request as paid. No money moves: this only records it.", "Отметьте выплату по одобренному запросу. Деньги не переводятся, это только запись."), next: "employee", href: "/dashboard/history" };
  }
  return null;
}
