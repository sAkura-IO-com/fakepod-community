"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Modal } from "@heroui/react";

import { LoginForm } from "@/app/login/login-form";

type AuthMode = "login" | "register";

type OpenAuthOptions = {
  mode?: AuthMode;
  callbackUrl?: string;
};

type AuthDialogContextValue = {
  openAuth: (options?: OpenAuthOptions) => void;
};

const AuthDialogContext = createContext<AuthDialogContextValue | null>(null);

/**
 * 登录 / 注册在弹窗中直接完成，不再跳转 /login 页面。
 */
export function AuthDialogProvider({
  children,
  githubEnabled = false,
  giteeEnabled = false,
}: {
  children: ReactNode;
  githubEnabled?: boolean;
  giteeEnabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("login");
  const [callbackUrl, setCallbackUrl] = useState("/");
  const [sessionKey, setSessionKey] = useState(0);

  function openAuth(options?: OpenAuthOptions) {
    setCallbackUrl(
      options?.callbackUrl ??
        (typeof window === "undefined" ? "/" : window.location.pathname),
    );
    setMode(options?.mode ?? "login");
    setSessionKey((key) => key + 1);
    setOpen(true);
  }

  return (
    <AuthDialogContext.Provider value={{ openAuth }}>
      {children}
      <Modal.Backdrop isOpen={open} onOpenChange={setOpen}>
        <Modal.Container placement="center">
          <Modal.Dialog className="sm:max-w-[400px]">
            <Modal.CloseTrigger />
            <Modal.Body>
              {open ? (
                <LoginForm
                  key={sessionKey}
                  embedded
                  callbackUrl={callbackUrl}
                  initialMode={
                    mode === "register" ? "sign-up" : "sign-in"
                  }
                  githubEnabled={githubEnabled}
                  giteeEnabled={giteeEnabled}
                  onSuccess={() => setOpen(false)}
                />
              ) : null}
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </AuthDialogContext.Provider>
  );
}

export function useAuthDialog() {
  const context = useContext(AuthDialogContext);
  if (!context) {
    throw new Error("useAuthDialog 必须在 AuthDialogProvider 内使用");
  }
  return context;
}
