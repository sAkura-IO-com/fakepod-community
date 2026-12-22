import { Suspense } from "react";
import Link from "next/link";
import { buttonVariants } from "@heroui/styles";

import { AccountLinkLoginButton } from "@/components/account-link-login-button";
import { PageHeader } from "@/components/page-header";
import { PageShell } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { authRedirectError } from "@/lib/better-auth/zh-errors";
import { getSession } from "@/lib/session";
import { cn } from "@/lib/utils";

type AccountLinkSearchParams = Record<string, string | string[] | undefined>;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function AccountLinkFallback() {
  return (
    <PageShell>
      <div className="flex flex-1 items-center justify-center p-4 sm:p-5">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-2xl border border-separator bg-surface p-5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-11 w-36 rounded-full" />
        </div>
      </div>
    </PageShell>
  );
}

async function AccountLinkContent({
  searchParams,
}: {
  searchParams: Promise<AccountLinkSearchParams>;
}) {
  const session = await getSession();
  const params = await searchParams;
  const error = firstParam(params.error);
  const isAccountNotLinked = !error || error === "account_not_linked";

  const heading = isAccountNotLinked
    ? "此登录渠道对应的邮箱已在本站注册过"
    : "登录失败";
  const description = isAccountNotLinked
    ? "为保证账号安全，请先使用原有方式登录，然后前往个人资料页主动绑定。"
    : authRedirectError(error!);

  return (
    <PageShell>
      <PageHeader
        title={isAccountNotLinked ? "账号绑定提示" : "登录提示"}
        backHref="/"
        backLabel="返回首页"
      />

      <div className="flex flex-1 items-center justify-center p-4 sm:p-5">
        <section className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-2xl border border-separator bg-surface p-5">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-base font-semibold">{heading}</h2>
            </div>
          </div>

          <p className="text-sm text-muted">{description}</p>

          <div className="flex flex-wrap items-center gap-2">
            {session ? (
              <Link
                href="/profile"
                className={cn(
                  buttonVariants({ variant: "primary", size: "md" }),
                  "rounded-full",
                )}
              >
                前往个人资料绑定
              </Link>
            ) : (
              <AccountLinkLoginButton />
            )}
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "md" }),
                "rounded-full",
              )}
            >
              返回首页
            </Link>
          </div>
        </section>
      </div>
    </PageShell>
  );
}

export default function AccountLinkPage({
  searchParams,
}: {
  searchParams: Promise<AccountLinkSearchParams>;
}) {
  return (
    <Suspense fallback={<AccountLinkFallback />}>
      <AccountLinkContent searchParams={searchParams} />
    </Suspense>
  );
}
