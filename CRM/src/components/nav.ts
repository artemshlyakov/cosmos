import {
  LayoutDashboard, CarFront, Warehouse, Users, CalendarClock, Wallet, Tags, BarChart3, Settings, MoreHorizontal, Contact, CalendarDays, Receipt,
} from "lucide-react";
import type { Role } from "@/lib/format";

export const navIcons = {
  dashboard: LayoutDashboard, orders: CarFront, bays: Warehouse, employees: Users, shifts: CalendarClock,
  payroll: Wallet, customers: Contact, calendar: CalendarDays, expenses: Receipt, services: Tags, stats: BarChart3, settings: Settings, more: MoreHorizontal,
} as const;

export type NavItem = { href: string; label: string; short?: string; icon: keyof typeof navIcons; roles: Role[]; group: string };

const ALL: Role[] = ["owner", "admin", "worker"];
export const NAV: NavItem[] = [
  { href: "/", label: "Обзор", icon: "dashboard", roles: ALL, group: "Работа" },
  { href: "/orders", label: "Машины и заказы", short: "Заказы", icon: "orders", roles: ALL, group: "Работа" },
  { href: "/bays", label: "Боксы", icon: "bays", roles: ALL, group: "Работа" },
  { href: "/shifts", label: "Смены", icon: "shifts", roles: ALL, group: "Работа" },
  { href: "/calendar", label: "Календарь", icon: "calendar", roles: ALL, group: "Работа" },
  { href: "/customers", label: "Клиенты", icon: "customers", roles: ["owner", "admin"], group: "Работа" },
  { href: "/payroll", label: "Зарплаты", icon: "payroll", roles: ALL, group: "Деньги" },
  { href: "/expenses", label: "Расходы", icon: "expenses", roles: ["owner"], group: "Деньги" },
  { href: "/employees", label: "Сотрудники", icon: "employees", roles: ["owner", "admin"], group: "Управление" },
  { href: "/services", label: "Услуги и цены", icon: "services", roles: ["owner", "admin"], group: "Управление" },
  { href: "/stats", label: "Статистика", icon: "stats", roles: ["owner", "admin"], group: "Управление" },
  { href: "/settings", label: "Настройки", icon: "settings", roles: ["owner", "admin"], group: "Управление" },
];

export function navFor(role: Role) {
  return NAV.filter((n) => n.roles.includes(role));
}
