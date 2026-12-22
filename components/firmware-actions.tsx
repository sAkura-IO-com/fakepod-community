"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertDialog, Button, Spinner, toast } from "@heroui/react";
import { Pencil, Trash2 } from "lucide-react";

import { FirmwareVersionModal } from "@/components/firmware-version-modal";
import { deleteFirmware } from "@/lib/actions/projects";
import { useCanManageProject } from "@/lib/session-client";

export function FirmwareActions({
  firmware,
  ownerId,
  compact = false,
  redirectTo,
}: {
  firmware: {
    id: string;
    version: string;
    notes: string;
    flashAddress: string;
  };
  ownerId: string;
  compact?: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const canManage = useCanManageProject(ownerId);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, setPending] = useState(false);

  if (!canManage) return null;

  async function onDelete() {
    setPending(true);
    try {
      const result = await deleteFirmware(firmware.id);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("已删除");
      setDeleteOpen(false);
      if (redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="flex shrink-0 gap-1">
        <Button
          variant="tertiary"
          size="md"
          isIconOnly={compact}
          aria-label="编辑版本"
          onPress={() => setEditOpen(true)}
        >
          <Pencil className="size-4" />
          {compact ? null : "编辑"}
        </Button>
        <Button
          variant="tertiary"
          size="md"
          isIconOnly={compact}
          aria-label="删除版本"
          onPress={() => setDeleteOpen(true)}
        >
          <Trash2 className="size-4" />
          {compact ? null : "删除"}
        </Button>
      </div>

      <FirmwareVersionModal
        mode="edit"
        firmware={firmware}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <AlertDialog.Backdrop
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>删除版本</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>将删除 {firmware.version} 及其固件文件。</p>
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
