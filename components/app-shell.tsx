"use client";

import { Suspense, type ReactNode, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonVariants } from "@heroui/styles";
import { Drawer, useOverlayState } from "@heroui/react";
import {
  HardDrive,
  Home,
  Info,
  LayoutGrid,
  Menu,
  Users,
  Wrench,
} from "lucide-react";

import { useAuthDialog } from "@/components/auth-dialog";
import { AuthMenuTrigger } from "@/components/auth-menu-trigger";
import { UserMenu } from "@/components/user-menu";
import { useSessionUser } from "@/lib/session-client";
import { cn } from "@/lib/utils";

export type AppUser = {
  name: string;
  email: string;
  image?: string | null;
  isAdmin: boolean;
};

function isActive(pathname: string, href: string) {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AppShellFrame({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const { openAuth } = useAuthDialog();
  const { user, isPending } = useSessionUser();
  const drawerState = useOverlayState();
  const closeDrawer = drawerState.close;

  // 路由变化后收起移动端菜单（点击导航项时也会通过 onNavigate 立即关闭）
  useEffect(() => {
    closeDrawer();
  }, [pathname, closeDrawer]);

  function handleNavClick(
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    if (isPending || user || (href !== "/projects/new" && href !== "/dashboard"))
      return;
    event.preventDefault();
    openAuth({ mode: "login", callbackUrl: href });
  }

  const navItems = [
    { href: "/", label: "首页", icon: Home },
    { href: "/dashboard", label: "我的项目", icon: LayoutGrid },
    { href: "/tools", label: "实用工具", icon: Wrench },
    { href: "/about", label: "关于平台", icon: Info },
    ...(user?.isAdmin
      ? [
          { href: "/admin/users", label: "用户管理", icon: Users },
          { href: "/admin/storage", label: "存储库", icon: HardDrive },
        ]
      : []),
  ];

  /** 桌面侧栏与移动端抽屉共用的菜单内容；onNavigate 用于在移动端点击后收起抽屉。 */
  function renderMenu(onNavigate?: () => void) {
    return (
      <>
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(event) => {
                  handleNavClick(event, item.href);
                  onNavigate?.();
                }}
                className={cn(
                  "flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm transition-colors hover:bg-default",
                  active
                    ? "bg-default font-semibold text-foreground"
                    : "text-foreground/85",
                )}
              >
                <Icon
                  className={cn(
                    "size-5 shrink-0",
                    active ? "text-foreground" : "text-muted",
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-4">
          <Link
            href="/projects/new"
            onClick={(event) => {
              handleNavClick(event, "/projects/new");
              onNavigate?.();
            }}
            className={cn(
              buttonVariants({ variant: "primary", fullWidth: true }),
              "h-11 rounded-full text-sm",
            )}
          >
            发布项目
          </Link>
        </div>

        <div className="mt-auto pt-3">
          {user ? (
            <div className="min-w-0">
              <UserMenu
                name={user.name}
                email={user.email}
                image={user.image}
                onNavigate={onNavigate}
              />
            </div>
          ) : isPending ? (
            <span className="block h-11 w-full" aria-hidden="true" />
          ) : (
            <div className="min-w-0">
              <AuthMenuTrigger onBeforeOpen={onNavigate} />
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-separator bg-background/85 px-4 backdrop-blur-md lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-bold">
          <span className="text-base leading-tight">
            FAKE POD NANO<wbr /><span className="whitespace-nowrap">第三方固件分享社区</span>
          </span>
        </Link>
        <Drawer state={drawerState}>
          <Drawer.Trigger
            aria-label="打开菜单"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-default data-[pressed=true]:bg-default"
          >
            <Menu className="size-5" />
          </Drawer.Trigger>
          <Drawer.Backdrop>
            <Drawer.Content placement="right">
              <Drawer.Dialog className="h-full w-[min(19rem,85vw)] max-w-[85vw] gap-3 p-4">
                <Drawer.CloseTrigger />
                <Drawer.Header>
                  <Drawer.Heading>菜单</Drawer.Heading>
                </Drawer.Header>
                <Drawer.Body className="flex flex-col">
                  {renderMenu(closeDrawer)}
                </Drawer.Body>
              </Drawer.Dialog>
            </Drawer.Content>
          </Drawer.Backdrop>
        </Drawer>
      </header>

      <div className="mx-auto flex w-full max-w-[1280px] lg:min-h-dvh">
        <aside className="sticky top-0 z-40 hidden h-dvh w-[var(--sidebar-width)] shrink-0 flex-col border-r border-separator bg-background px-3 py-4 lg:flex">
          <Link
            href="/"
            className="mb-4 flex items-center gap-2.5 rounded-full px-2 py-1.5"
          >
            <span className="min-w-0 text-center text-lg font-bold leading-tight">
              FAKE POD NANO<wbr /><span className="whitespace-nowrap">第三方固件分享社区</span>
            </span>
          </Link>

          {renderMenu()}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Cache Components：把 usePathname 放进 Suspense，避免挡住页面外壳预渲染。
 * fallback 渲染同一外壳但不带激活态，预渲染出的静态 HTML 仍是完整壳 + 页面主体。
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={<AppShellFrame pathname="">{children}</AppShellFrame>}
    >
      <PathnameProbe>
        {(pathname) => (
          <AppShellFrame pathname={pathname}>{children}</AppShellFrame>
        )}
      </PathnameProbe>
    </Suspense>
  );
}

function PathnameProbe({
  children,
}: {
  children: (pathname: string) => ReactNode;
}) {
  const pathname = usePathname() ?? "";
  return <>{children(pathname)}</>;
}
