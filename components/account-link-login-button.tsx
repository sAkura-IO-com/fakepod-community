"use client";

import { Button } from "@heroui/react";

import { useAuthDialog } from "@/components/auth-dialog";

export function AccountLinkLoginButton() {
  const { openAuth } = useAuthDialog();

  return (
    <Button
      size="md"
      onPress={() => openAuth({ mode: "login", callbackUrl: "/profile" })}
    >
      登录已有账号
    </Button>
  );
}
