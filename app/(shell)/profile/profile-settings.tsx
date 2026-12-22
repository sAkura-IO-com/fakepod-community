"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, Input, Label, Modal, toast } from "@heroui/react";
import {
  Fingerprint,
  Image as ImageIcon,
  KeyRound,
  Mail,
  UserRound,
} from "lucide-react";

import { GitHubIcon } from "@/components/github-icon";
import { GiteeIcon } from "@/components/gitee-icon";
import { authClient } from "@/lib/auth-client";
import { isPasskeyCancelled } from "@/lib/better-auth/passkey";

import { setAccountPassword, updateProfileName, uploadAvatar } from "./actions";

export type ProfilePasskeyData = {
  id: string;
  name: string | null;
  authenticator: string;
  iconSrc: string | null;
  createdAt: string | null;
  synced: boolean;
  deviceBound: boolean;
};

type LinkedAccount = {
  id: string;
  providerId: string;
};

function Row({
  icon,
  title,
  description,
  indented = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  indented?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={
        indented
          ? "flex items-center justify-between gap-4 py-3 pl-7"
          : "flex items-center justify-between gap-4 py-3"
      }
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 shrink-0 text-muted [&>svg]:size-4">{icon}</span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          {description ? (
            <p className="mt-0.5 text-xs break-words text-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {children ? (
        <div className="flex shrink-0 items-center gap-2">{children}</div>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="flex flex-col gap-1">{children}</div>
    </section>
  );
}

function PasskeyLogo({ iconSrc }: { iconSrc: string | null }) {
  if (iconSrc) {
    return (
      // AAGUID 列表里是 data-uri 图标，不能用 next/image
      // eslint-disable-next-line @next/next/no-img-element
      <img src={iconSrc} alt="" width={16} height={16} className="object-contain" />
    );
  }
  return <Fingerprint />;
}

function passkeyTitle(passkey: ProfilePasskeyData) {
  return passkey.name || passkey.authenticator;
}

function passkeyDetails(passkey: ProfilePasskeyData) {
  const parts: string[] = [];
  if (passkey.name) parts.push(passkey.authenticator);
  if (passkey.synced) parts.push("已同步");
  else if (passkey.deviceBound) parts.push("仅此设备");
  if (passkey.createdAt) parts.push(`添加于 ${passkey.createdAt}`);
  return parts.join(" · ");
}

async function fileToAvatarDataUrl(file: File, size = 256): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法处理图片");
  const scale = Math.max(size / bitmap.width, size / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.drawImage(
    bitmap,
    (size - width) / 2,
    (size - height) / 2,
    width,
    height,
  );
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.9);
}

type ModalKind =
  | null
  | "name"
  | "email"
  | "password"
  | "passkey-add"
  | "passkey-rename"
  | "passkey-delete"
  | "github-unlink"
  | "gitee-unlink";

export function ProfileSettings({
  name,
  email,
  emailVerified,
  image,
  hasCredential,
  passkeys,
  linkedAccounts,
  githubEnabled,
  giteeEnabled,
}: {
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  hasCredential: boolean;
  passkeys: ProfilePasskeyData[];
  linkedAccounts: LinkedAccount[];
  githubEnabled: boolean;
  giteeEnabled: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const [avatarPending, startAvatarTransition] = useTransition();

  const [modal, setModal] = useState<ModalKind>(null);
  const [nameValue, setNameValue] = useState(name);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(image);

  const [newEmail, setNewEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [passkeyName, setPasskeyName] = useState("");
  const [passkeyTarget, setPasskeyTarget] = useState<ProfilePasskeyData | null>(
    null,
  );
  const [renameValue, setRenameValue] = useState("");

  const githubAccount = linkedAccounts.find(
    (account) => account.providerId === "github",
  );
  const giteeAccount = linkedAccounts.find(
    (account) => account.providerId === "gitee",
  );

  function closeModal() {
    setModal(null);
  }

  // ── 头像 ──
  function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.danger("请选择图片文件");
      return;
    }
    startAvatarTransition(async () => {
      try {
        const dataUrl = await fileToAvatarDataUrl(file);
        const result = await uploadAvatar(dataUrl);
        if ("error" in result) {
          toast.danger(result.error);
          return;
        }
        setAvatarPreview(dataUrl);
        toast.success("头像已更新");
        router.refresh();
      } catch {
        toast.danger("头像上传失败，请重试");
      }
    });
  }

  // ── 昵称 ──
  function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateProfileName(nameValue);
      if ("error" in result) {
        toast.danger(result.error);
        return;
      }
      toast.success("昵称已更新");
      closeModal();
      router.refresh();
    });
  }

  // ── 邮箱 ──
  function sendEmailCode() {
    const target = newEmail.trim();
    if (!target) {
      toast.danger("请输入新邮箱");
      return;
    }
    startTransition(async () => {
      const { error } = await authClient.emailOtp.requestEmailChange({
        newEmail: target,
      });
      if (error) {
        toast.danger(error.message || "验证码发送失败");
        return;
      }
      setEmailOtpSent(true);
      toast.success("验证码已发送到新邮箱");
    });
  }

  function confirmEmailChange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const { error } = await authClient.emailOtp.changeEmail({
        newEmail: newEmail.trim(),
        otp: emailOtp.trim(),
      });
      if (error) {
        toast.danger(error.message || "邮箱更换失败");
        return;
      }
      toast.success("邮箱已更换");
      setNewEmail("");
      setEmailOtp("");
      setEmailOtpSent(false);
      closeModal();
      router.refresh();
    });
  }

  // ── 密码 ──
  function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword.length < 8) {
      toast.danger("新密码至少 8 位");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.danger("两次输入的新密码不一致");
      return;
    }
    startTransition(async () => {
      if (hasCredential) {
        const { error } = await authClient.changePassword({
          currentPassword,
          newPassword,
          revokeOtherSessions: true,
        });
        if (error) {
          toast.danger(error.message || "修改密码失败");
          return;
        }
        toast.success("密码已更新");
      } else {
        const result = await setAccountPassword(newPassword);
        if ("error" in result) {
          toast.danger(result.error);
          return;
        }
        toast.success("密码已设置，之后可用邮箱密码登录");
        router.refresh();
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      closeModal();
    });
  }

  // ── 通行密钥 ──
  function addPasskey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const { error } = await authClient.passkey.addPasskey({
        name: passkeyName.trim() || undefined,
      });
      if (error) {
        if (!isPasskeyCancelled(error)) {
          toast.danger(error.message || "绑定通行密钥失败");
        }
        return;
      }
      toast.success("通行密钥已添加");
      setPasskeyName("");
      closeModal();
      router.refresh();
    });
  }

  function renamePasskey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!passkeyTarget) return;
    const nextName = renameValue.trim();
    if (!nextName) {
      toast.danger("请输入通行密钥名称");
      return;
    }
    startTransition(async () => {
      const { error } = await authClient.passkey.updatePasskey({
        id: passkeyTarget.id,
        name: nextName,
      });
      if (error) {
        toast.danger(error.message || "重命名失败");
        return;
      }
      toast.success("通行密钥名称已更新");
      setPasskeyTarget(null);
      setRenameValue("");
      closeModal();
      router.refresh();
    });
  }

  function deletePasskey() {
    if (!passkeyTarget) return;
    startTransition(async () => {
      const { error } = await authClient.passkey.deletePasskey({
        id: passkeyTarget.id,
      });
      if (error) {
        toast.danger(error.message || "删除通行密钥失败");
        return;
      }
      toast.success("已删除通行密钥");
      setPasskeyTarget(null);
      closeModal();
      router.refresh();
    });
  }

  // ── 第三方登录 ──
  function linkSocial(provider: "github" | "gitee", label: string) {
    startTransition(async () => {
      const { error } = await authClient.linkSocial({
        provider,
        callbackURL: "/profile",
        errorCallbackURL: "/profile",
      });
      if (error) {
        toast.danger(error.message || `${label} 绑定失败`);
      }
    });
  }

  function unlinkSocial(
    account: LinkedAccount | undefined,
    provider: "github" | "gitee",
  ) {
    const label = provider === "github" ? "GitHub" : "Gitee";
    if (!account) {
      toast.danger("未找到已绑定账号");
      return;
    }
    startTransition(async () => {
      const { error } = await authClient.unlinkAccount({
        accountId: account.id,
      });
      if (error) {
        toast.danger(error.message || "解除绑定失败");
        return;
      }
      toast.success(`已解除 ${label} 绑定`);
      closeModal();
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-col gap-6">
        <Section title="个人资料">
          <Row icon={<ImageIcon />} title="头像">
            <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-secondary text-xs font-medium">
              {avatarPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarPreview}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                name.trim().slice(0, 1).toUpperCase() || "?"
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              isDisabled={avatarPending}
              onPress={() => fileRef.current?.click()}
            >
              更换头像
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </Row>
          <Row icon={<UserRound />} title="昵称" description={name}>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onPress={() => {
                setNameValue(name);
                setModal("name");
              }}
            >
              修改
            </Button>
          </Row>
        </Section>

        <Section title="登录方式">
          <Row
            icon={<Mail />}
            title="邮箱"
            description={`${email}`}
            // ${emailVerified ? " · 已验证" : " · 未验证"}
          >
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onPress={() => setModal("email")}
            >
              更换邮箱
            </Button>
          </Row>
          <Row
            icon={<KeyRound />}
            title="密码"
            description={hasCredential ? "已设置" : "未设置"}
          >
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onPress={() => setModal("password")}
            >
              {hasCredential ? "修改密码" : "设置密码"}
            </Button>
          </Row>
          <Row
            icon={<Fingerprint />}
            title="通行密钥"
            description={
              passkeys.length > 0 ? `${passkeys.length} 个已添加` : "未添加"
            }
          >
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onPress={() => {
                setPasskeyName("");
                setModal("passkey-add");
              }}
            >
              添加密钥
            </Button>
          </Row>
          {passkeys.map((passkey) => (
            <Row
              key={passkey.id}
              indented
              icon={<PasskeyLogo iconSrc={passkey.iconSrc} />}
              title={passkeyTitle(passkey)}
              description={passkeyDetails(passkey) || "已添加"}
            >
              <Button
                type="button"
                size="sm"
                variant="tertiary"
                onPress={() => {
                  setPasskeyTarget(passkey);
                  setRenameValue(passkey.name ?? "");
                  setModal("passkey-rename");
                }}
              >
                重命名
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger-soft"
                onPress={() => {
                  setPasskeyTarget(passkey);
                  setModal("passkey-delete");
                }}
              >
                删除
              </Button>
            </Row>
          ))}
          <Row
            icon={<GitHubIcon />}
            title="GitHub"
            description={
              githubEnabled
                ? githubAccount
                  ? "已绑定"
                  : "未绑定"
                : "暂未开启第三方登录"
            }
          >
            {githubEnabled ? (
              githubAccount ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isDisabled={isPending}
                  onPress={() => setModal("github-unlink")}
                >
                  解除绑定
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isDisabled={isPending}
                  onPress={() => linkSocial("github", "GitHub")}
                >
                  绑定
                </Button>
              )
            ) : null}
          </Row>
          <Row
            icon={<GiteeIcon />}
            title="Gitee"
            description={
              giteeEnabled
                ? giteeAccount
                  ? "已绑定"
                  : "未绑定"
                : "暂未开启第三方登录"
            }
          >
            {giteeEnabled ? (
              giteeAccount ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isDisabled={isPending}
                  onPress={() => setModal("gitee-unlink")}
                >
                  解除绑定
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isDisabled={isPending}
                  onPress={() => linkSocial("gitee", "Gitee")}
                >
                  绑定
                </Button>
              )
            ) : null}
          </Row>
        </Section>
      </div>

      {/* 昵称 */}
      <Modal.Backdrop
        isOpen={modal === "name"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>修改昵称</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <form onSubmit={saveName} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="profile-name">昵称</Label>
                  <Input
                    id="profile-name"
                    value={nameValue}
                    maxLength={40}
                    required
                    autoFocus
                    onChange={(event) => setNameValue(event.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="tertiary" onPress={closeModal}>
                    取消
                  </Button>
                  <Button type="submit" isDisabled={isPending}>
                    保存
                  </Button>
                </div>
              </form>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 邮箱 */}
      <Modal.Backdrop
        isOpen={modal === "email"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>更换邮箱</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <form onSubmit={confirmEmailChange} className="flex flex-col gap-4">
                <p className="text-xs text-muted">当前邮箱：{email}</p>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-email">新邮箱</Label>
                  <div className="flex gap-2">
                    <Input
                      id="new-email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={newEmail}
                      required
                      onChange={(event) => {
                        setNewEmail(event.target.value);
                        setEmailOtpSent(false);
                        setEmailOtp("");
                      }}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      isDisabled={isPending || !newEmail.trim()}
                      onPress={sendEmailCode}
                    >
                      {emailOtpSent ? "重新发送" : "发送验证码"}
                    </Button>
                  </div>
                </div>
                {emailOtpSent ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="email-change-otp">验证码</Label>
                    <Input
                      id="email-change-otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={emailOtp}
                      required
                      onChange={(event) => setEmailOtp(event.target.value)}
                    />
                  </div>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="tertiary" onPress={closeModal}>
                    取消
                  </Button>
                  <Button
                    type="submit"
                    isDisabled={isPending || (emailOtpSent && emailOtp.length !== 6)}
                  >
                    确认更换
                  </Button>
                </div>
              </form>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 密码 */}
      <Modal.Backdrop
        isOpen={modal === "password"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>{hasCredential ? "修改密码" : "设置密码"}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <form onSubmit={submitPassword} className="flex flex-col gap-4">
                {hasCredential ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="current-password">当前密码</Label>
                    <Input
                      id="current-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                    />
                  </div>
                ) : null}
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="new-password">新密码</Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="confirm-password">确认新密码</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </div>
                <p className="text-xs text-muted">
                  修改后其他设备上的登录会话将被注销。
                </p>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="tertiary" onPress={closeModal}>
                    取消
                  </Button>
                  <Button type="submit" isDisabled={isPending}>
                    {hasCredential ? "更新密码" : "设置密码"}
                  </Button>
                </div>
              </form>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 添加通行密钥 */}
      <Modal.Backdrop
        isOpen={modal === "passkey-add"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>添加通行密钥</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <form onSubmit={addPasskey} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="passkey-name">名称（可选）</Label>
                  <Input
                    id="passkey-name"
                    value={passkeyName}
                    onChange={(event) => setPasskeyName(event.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="tertiary" onPress={closeModal}>
                    取消
                  </Button>
                  <Button type="submit" isDisabled={isPending}>
                    添加
                  </Button>
                </div>
              </form>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 重命名通行密钥 */}
      <Modal.Backdrop
        isOpen={modal === "passkey-rename"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>重命名通行密钥</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <form onSubmit={renamePasskey} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="passkey-rename">名称</Label>
                  <Input
                    id="passkey-rename"
                    value={renameValue}
                    placeholder={passkeyTarget?.authenticator}
                    required
                    autoFocus
                    onChange={(event) => setRenameValue(event.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="tertiary" onPress={closeModal}>
                    取消
                  </Button>
                  <Button type="submit" isDisabled={isPending}>
                    保存
                  </Button>
                </div>
              </form>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 删除通行密钥 */}
      <Modal.Backdrop
        isOpen={modal === "passkey-delete"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>删除通行密钥？</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                将删除「{passkeyTarget ? passkeyTitle(passkeyTarget) : ""}
                」。删除后无法用该通行密钥登录，需要重新添加。
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button
                type="button"
                variant="tertiary"
                isDisabled={isPending}
                onPress={closeModal}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="danger"
                isDisabled={isPending}
                onPress={deletePasskey}
              >
                删除
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 解除 GitHub */}
      <Modal.Backdrop
        isOpen={modal === "github-unlink"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>解除 GitHub 绑定？</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                解除后将无法再用 GitHub 账号一键登录，需要重新绑定才能恢复。
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button
                type="button"
                variant="tertiary"
                isDisabled={isPending}
                onPress={closeModal}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="danger"
                isDisabled={isPending}
                onPress={() => unlinkSocial(githubAccount, "github")}
              >
                解除绑定
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>

      {/* 解除 Gitee */}
      <Modal.Backdrop
        isOpen={modal === "gitee-unlink"}
        onOpenChange={(open) => !open && closeModal()}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>解除 Gitee 绑定？</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <p className="text-sm text-muted">
                解除后将无法再用 Gitee 账号一键登录，需要重新绑定才能恢复。
              </p>
            </Modal.Body>
            <Modal.Footer>
              <Button
                type="button"
                variant="tertiary"
                isDisabled={isPending}
                onPress={closeModal}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="danger"
                isDisabled={isPending}
                onPress={() => unlinkSocial(giteeAccount, "gitee")}
              >
                解除绑定
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  );
}
