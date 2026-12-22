"use client";

import { Avatar } from "@heroui/react";
import { ChevronDown, UserRound } from "lucide-react";

import { useAuthDialog } from "@/components/auth-dialog";
import { cn } from "@/lib/utils";

export function AuthMenuTrigger({
  compact = false,
  onBeforeOpen,
}: {
  compact?: boolean;
  /** 打开登录弹窗前调用（移动端菜单用来先收起抽屉）。 */
  onBeforeOpen?: () => void;
}) {
  const { openAuth } = useAuthDialog();

  return (
    <button
      type="button"
      aria-label="登录或注册"
      onClick={() => {
        onBeforeOpen?.();
        openAuth({ mode: "login" });
      }}
      className={cn(
        "flex items-center gap-2 rounded-full text-left transition-colors hover:bg-default",
        compact ? "size-9 justify-center p-0" : "w-full min-w-0 p-1.5",
      )}
    >
      <Avatar size="sm" color="default" className="shrink-0">
        <Avatar.Fallback>
          <UserRound className="size-4" />
        </Avatar.Fallback>
      </Avatar>
      {compact ? null : (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium leading-tight">
              未登录
            </span>
          </span>
        </>
      )}
    </button>
  );
}
