"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LifeBuoy, LogOut, Menu, ShieldAlert, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAuthSession } from "@/lib/auth-client";
import {
  APP_NAV_ITEMS,
  MOBILE_PRIMARY_NAV_HREFS,
  type AppRouteItem,
  type NavGroup,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";

const GROUP_LABELS: Record<NavGroup, string> = {
  core: "Recovery",
  signals: "Context & Events",
  support: "Support & Resources",
  account: "Account",
};

const GROUP_ORDER: NavGroup[] = ["core", "signals", "support", "account"];

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { session, hydrated, signOut } = useAuthSession();
  const [openMenuPath, setOpenMenuPath] = React.useState<string | null>(null);
  const mobileMenuOpen = openMenuPath === pathname;

  const currentItem = APP_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const mobilePrimaryItems = MOBILE_PRIMARY_NAV_HREFS.map((href) =>
    APP_NAV_ITEMS.find((item) => item.href === href)
  ).filter((item): item is AppRouteItem => Boolean(item));

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary application navigation"
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border/80 lg:bg-card/70"
      >
        <div className="flex h-16 items-center px-5">
          <BrandLogo href="/" />
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3.5 py-3">
          {GROUP_ORDER.map((group) => {
            const items = APP_NAV_ITEMS.filter((item) => item.group === group);
            return (
              <div key={group} className="space-y-1.5">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {GROUP_LABELS[group]}
                </p>
                <ul className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          prefetch={false}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isActive
                              ? "bg-forest text-cream shadow-xs dark:bg-teal/20 dark:text-mint"
                              : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{item.label}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="p-4">
          {hydrated && session ? (
            <div className="rounded-2xl bg-secondary/70 p-4 text-xs">
              <p className="truncate font-semibold text-foreground">
                {session.displayName || session.email}
              </p>
              <p className="mt-0.5 truncate text-muted-foreground">
                {session.email}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 w-full justify-center bg-card/80"
                onClick={signOut}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          ) : (
            <div className="rounded-2xl bg-secondary/70 p-4 text-xs">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-foreground">
                <ShieldAlert
                  className="h-3.5 w-3.5 text-teal dark:text-mint"
                  aria-hidden="true"
                />
                Private &amp; personal
              </div>
              <p className="leading-relaxed text-muted-foreground">
                Sign in to save your quit plan, daily progress, and craving notes.
              </p>
              <Button asChild size="sm" className="mt-3 w-full">
                <Link href="/login" prefetch={false}>Sign in</Link>
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/70 bg-background/85 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={
                mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
              }
              aria-expanded={mobileMenuOpen}
              onClick={() =>
                setOpenMenuPath((prev) => (prev === pathname ? null : pathname))
              }
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
            <div className="lg:hidden">
              <BrandLogo href="/" />
            </div>
            <div className="hidden lg:block">
              <p className="text-sm font-semibold text-foreground">
                {currentItem?.label ?? "Workspace"}
              </p>
              <p className="text-xs text-muted-foreground">
                {currentItem?.description ?? "Your personal smoke-free space"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="teal" size="sm" className="hidden sm:inline-flex">
              <Link href="/craving-rescue" prefetch={false}>
                <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                Craving Rescue
              </Link>
            </Button>
            {hydrated && session ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="lg:hidden"
                onClick={signOut}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Sign out</span>
              </Button>
            ) : null}
            <ThemeToggle />
          </div>
        </header>

        {/* Mobile Full-Menu Drawer */}
        {mobileMenuOpen ? (
          <div className="border-b border-border bg-card px-4 py-4 lg:hidden">
            <nav aria-label="Mobile navigation drawer" className="space-y-4">
              {GROUP_ORDER.map((group) => {
                const items = APP_NAV_ITEMS.filter(
                  (item) => item.group === group
                );
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {GROUP_LABELS[group]}
                    </p>
                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const isActive = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            prefetch={false}
                            className={cn(
                              "flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium",
                              isActive
                                ? "bg-forest text-cream dark:bg-teal/20 dark:text-mint"
                                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                            )}
                          >
                            <span className="flex items-center gap-2.5">
                              <Icon className="h-4 w-4" aria-hidden="true" />
                              <span>{item.label}</span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>
          </div>
        ) : null}

        {/* Page Content */}
        <main className="flex-1 px-4 py-7 pb-24 sm:px-8 lg:px-10 lg:py-9 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Quick mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-card/95 backdrop-blur-md lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {mobilePrimaryItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={false}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
                    isActive
                      ? "text-forest dark:text-mint"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{item.shortLabel ?? item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
