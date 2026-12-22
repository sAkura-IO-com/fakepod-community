"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertDialog, Button, Spinner, toast } from "@heroui/react";

import { deleteUserById, setUserRole } from "@/lib/actions/admin";

export function UserActions({
  user,
  isSelf,
}: {
  user: { id: string; name: string; email: string; role: string };
  isSelf: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function onToggleRole() {
    setPending(true);
    try {
      const nextRole = user.role === "admin" ? "user" : "admin";
      const result = await setUserRole(user.id, nextRole);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success(nextRole === "admin" ? "已设为管理员" : "已取消管理员");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function onDelete() {
    setPending(true);
    try {
      const result = await deleteUserById(user.id);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("已删除");
      setDeleteOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="flex justify-end gap-1">
        <Button
          variant="tertiary"
          size="md"
          onPress={onToggleRole}
          isDisabled={pending || (isSelf && user.role === "admin")}
        >
          {user.role === "admin" ? "取消管理员" : "设为管理员"}
        </Button>
        <Button
          variant="danger-soft"
          size="md"
          onPress={() => setDeleteOpen(true)}
          isDisabled={pending || isSelf}
        >
          删除
        </Button>
      </div>

      <AlertDialog.Backdrop
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[440px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>删除用户</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>将删除 {user.email} 及其全部项目与固件。</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                variant="tertiary"
                onPress={() => setDeleteOpen(false)}
                isDisabled={pending}
              >
                取消
              </Button>
              <Button variant="danger" onPress={onDelete} isDisabled={pending}>
                {pending ? (
                  <>
                    <Spinner color="current" size="sm" />
                    删除中…
                  </>
                ) : (
                  "删除"
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
