"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import {
  AlertDialog,
  Button,
  Input,
  Modal,
  Spinner,
  toast,
} from "@heroui/react";
import { KeyRound } from "lucide-react";

import {
  createProjectToken,
  deleteProjectToken,
} from "@/lib/actions/project-tokens";
import { formatDate } from "@/lib/format";

export type ProjectTokenRow = {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export function ProjectTokens({
  projectId,
  tokens,
}: {
  projectId: string;
  tokens: ProjectTokenRow[];
}) {
  const router = useRouter();
  const inputId = useId();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ProjectTokenRow | null>(
    null,
  );

  async function onCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim() === "") {
      toast.danger("请输入令牌名称");
      return;
    }
    setPending(true);
    try {
      const result = await createProjectToken(projectId, name);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      setCreatedToken(result.token.token);
      setName("");
      toast.success("令牌已创建");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function onRevoke() {
    if (!revokeTarget) return;
    setPending(true);
    try {
      const result = await deleteProjectToken(revokeTarget.id);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("令牌已撤销");
      setRevokeTarget(null);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function copyToken() {
    if (!createdToken) return;
    try {
      await navigator.clipboard.writeText(createdToken);
      toast.success("已复制到剪贴板");
    } catch {
      toast.danger("复制失败，请手动选择文本");
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <form onSubmit={onCreate} className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <label htmlFor={inputId} className="text-sm font-medium">
            令牌名称（令牌只能操作当前项目）
          </label>
          <Input
            id={inputId}
            maxLength={60}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <Button type="submit" isDisabled={pending}>
          {pending ? <Spinner color="current" size="sm" /> : null}
          创建令牌
        </Button>
      </form>

      {tokens.length === 0 ? (
        <p className="py-3 text-sm text-muted">还没有令牌</p>
      ) : (
        <div className="flex flex-col divide-y divide-separator">
          {tokens.map((token) => (
            <div
              key={token.id}
              className="flex items-center justify-between gap-4 py-3"
            >
              <div className="flex min-w-0 items-start gap-3">
                <KeyRound className="mt-0.5 size-4 shrink-0 text-muted" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{token.name}</p>
                  <p className="mt-0.5 text-xs break-words text-muted">
                    <span className="font-mono">{token.tokenPrefix}***************</span>
                    <br/>
                    创建于 {formatDate(token.createdAt)}&nbsp;&nbsp;
                    最近使用{" "}
                    {token.lastUsedAt ? formatDate(token.lastUsedAt) : "从未"}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="danger-soft"
                onPress={() => setRevokeTarget(token)}
              >
                撤销
              </Button>
            </div>
          ))}
        </div>
      )}

      <Modal.Backdrop
        isOpen={createdToken !== null}
        onOpenChange={(open) => {
          if (!open) setCreatedToken(null);
        }}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-md">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>令牌创建成功</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                完整令牌只显示这一次，请立即复制并保存到 GitHub Actions 的 secret 中。
              </p>
              <Input
                readOnly
                value={createdToken ?? ""}
                className="mt-3 font-mono text-xs"
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="tertiary" onPress={() => setCreatedToken(null)}>
                  我已保存
                </Button>
                <Button onPress={() => void copyToken()}>复制令牌</Button>
              </div>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      <AlertDialog.Backdrop
        isOpen={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[440px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>撤销令牌</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>
                撤销「{revokeTarget?.name}」后，使用该令牌的 CI 将立即无法发布固件。
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                variant="tertiary"
                onPress={() => setRevokeTarget(null)}
                isDisabled={pending}
              >
                取消
              </Button>
              <Button
                variant="danger"
                onPress={() => void onRevoke()}
                isDisabled={pending}
              >
                {pending ? (
                  <>
                    <Spinner color="current" size="sm" />
                    撤销中…
                  </>
                ) : (
                  "撤销"
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </section>
  );
}
