import { LogOut, Search } from "lucide-react";
import { requireUser, getTimezone } from "@/lib/auth";
import { formatLongDate, ROLE_LABEL } from "@/lib/format";
import { logoutAction } from "@/app/actions/auth";
import { navFor } from "@/components/nav";
import { SideNav, BottomNav, ThemeToggle } from "@/components/client-bits";
import { Logo } from "@/components/brand";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const tz = getTimezone(user.orgId);
  const items = navFor(user.role);
  const primary = items.slice(0, 4);
  const more = items.slice(4);

  // на телефоне приложение — экран высотой в окно: прокручивается только контент, шапка и нижняя панель всегда на месте
  return (
    <div className="max-lg:h-dvh max-lg:flex max-lg:flex-col max-lg:overflow-hidden lg:min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="hidden lg:flex flex-col gap-5 border-r border-line bg-surface px-3 pt-4 pb-3 sticky top-0 h-dvh">
        <div className="px-3 pt-1"><Logo className="text-lg" /></div>
        <SideNav items={items} />
        <div className="mt-auto flex items-center gap-3 rounded-[12px] border border-line bg-surface2/60 p-2.5">
          <span className="size-9 shrink-0 grid place-items-center rounded-full bg-accent text-onaccent text-sm font-semibold" aria-hidden>{initials(user.fullName)}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-sm font-semibold truncate">{user.fullName}</div>
            <div className="text-xs text-muted">{ROLE_LABEL[user.role]}</div>
          </div>
          <form action={logoutAction}>
            <button type="submit" aria-label="Выйти" title="Выйти"
              className="size-9 grid place-items-center rounded-[8px] text-muted hover:bg-surface hover:text-bad transition-colors">
              <LogOut className="size-[18px]" aria-hidden />
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex flex-col max-lg:flex-1 max-lg:min-h-0">
        <header className="sticky top-0 z-20 h-16 shrink-0 flex items-center gap-3 border-b border-line bg-surface/95 px-4 lg:px-8">
          <div className="lg:hidden"><Logo /></div>
          <div className="hidden xl:block text-sm text-muted first-letter:uppercase whitespace-nowrap">{formatLongDate(new Date(), tz)}</div>
          <form action="/orders" className="hidden md:block relative ml-auto lg:ml-6 w-full max-w-sm" role="search">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" aria-hidden />
            <input name="q" placeholder="Найти машину, клиента, телефон" aria-label="Быстрый поиск заказа"
              className="w-full h-10 rounded-[10px] border border-line bg-surface2/60 pl-9 pr-3 text-sm placeholder:text-muted/80 transition-[border-color,box-shadow,background-color] focus:bg-surface focus:border-bright focus:outline-none focus:ring-2 focus:ring-bright/25" />
          </form>
          <div className="ml-auto md:ml-0 flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <div className="text-right leading-tight lg:hidden">
              <div className="text-sm font-medium">{user.fullName}</div>
              <div className="text-xs text-muted">{ROLE_LABEL[user.role]}</div>
            </div>
            <form action={logoutAction} className="lg:hidden">
              <button type="submit" aria-label="Выйти" title="Выйти"
                className="size-10 grid place-items-center rounded-[10px] text-muted hover:bg-surface2 hover:text-ink transition-colors">
                <LogOut className="size-[18px]" aria-hidden />
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 max-lg:min-h-0 max-lg:overflow-y-auto max-lg:overscroll-contain px-4 lg:px-8 py-6 pb-8 lg:pb-10 w-full">
          <div className="max-w-[1280px] mx-auto">{children}</div>
        </main>
      </div>

      <BottomNav primary={primary} more={more} />
    </div>
  );
}
