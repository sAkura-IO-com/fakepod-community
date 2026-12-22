"use client";

import { buttonVariants } from "@heroui/styles";
import { Plus } from "lucide-react";

import { useAuthDialog } from "@/components/auth-dialog";
import { cn } from "@/lib/utils";

export function NewProjectAuthButton({ label = "新建项目" }: { label?: string }) {
  const { openAuth } = useAuthDialog();

  return (
    <button
      type="button"
      onClick={() =>
        openAuth({ mode: "login", callbackUrl: "/projects/new" })
      }
      className={cn(
        buttonVariants({ variant: "primary", size: "md" }),
        "rounded-full",
      )}
    >
      <Plus className="size-4" />
      {label}
    </button>
  );
}
