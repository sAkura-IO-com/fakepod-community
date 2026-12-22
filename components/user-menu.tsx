"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Avatar,
  Dropdown,
  Label,
  Separator,
  toast,
} from "@heroui/react";
import { ChevronDown, LogOut, Moon, Sun, UserRound } from "lucide-react";

import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function UserMenu({
  name,
  email,
  image,
  compact = false,
  onNavigate,
}: {
  name: string;
  email: string;
  image?: string | null;
  compact?: boolean;
  /** 跳转或退出登录前调用（移动端菜单用来先收起抽屉）。 */
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";

  async function handleAction(key: string) {
    if (key === "toggle-theme") {
      setTheme(isDark ? "light" : "dark");
    } else if (key === "profile") {
      onNavigate?.();
      router.push("/profile");
    } else if (key === "sign-out") {
      onNavigate?.();
      const { error } = await signOut();
      if (error) {
        toast.danger(error.message ?? "退出失败");
        return;
      }
      router.push("/");
      router.refresh();
    }
  }

  const initial = name.trim().slice(0, 1).toUpperCase() || "?";

  return (
    <Dropdown>
      <Dropdown.Trigger
        className={cn(
          "flex items-center gap-2 rounded-full text-left transition-colors hover:bg-default data-[pressed=true]:bg-default",
          compact ? "size-9 justify-center p-0" : "w-full min-w-0 p-1.5",
        )}
      >
        <Avatar size="sm" color="accent" className="shrink-0">
          {image ? <Avatar.Image src={image} alt={name} /> : null}
          <Avatar.Fallback>{initial}</Avatar.Fallback>
        </Avatar>
        {compact ? null : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium leading-tight">
                {name}
              </span>
              <span className="block truncate text-xs text-muted">{email}</span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted" />
          </>
        )}
      </Dropdown.Trigger>
      <Dropdown.Popover
        placement="top start"
        className={cn(
          compact
            ? "min-w-56"
            : "w-[var(--trigger-width)] min-w-0 max-w-[var(--trigger-width)]",
        )}
      >
        <Dropdown.Menu
          onAction={(key) => {
            void handleAction(String(key));
          }}
        >
          <Dropdown.Item id="profile" textValue="个人资料">
            <UserRound className="size-4 shrink-0 text-muted" />
            <Label>个人资料</Label>
          </Dropdown.Item>
          <Separator />
          <Dropdown.Item id="toggle-theme" textValue="切换主题">
            {isDark ? (
              <Sun className="size-4 shrink-0 text-muted" />
            ) : (
              <Moon className="size-4 shrink-0 text-muted" />
            )}
            <Label>
              {mounted
                ? isDark
                  ? "切换到浅色模式"
                  : "切换到深色模式"
                : "切换主题"}
            </Label>
          </Dropdown.Item>
          <Separator />
          <Dropdown.Item id="sign-out" textValue="退出登录" variant="danger">
            <LogOut className="size-4 shrink-0 text-danger" />
            <Label>退出登录</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
