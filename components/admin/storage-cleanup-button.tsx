"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertDialog, Button, Spinner, toast } from "@heroui/react";

import { cleanupOrphanStorageObjects } from "@/lib/actions/admin";
import { formatBytes } from "@/lib/format";

export function StorageCleanupButton({
  orphanCount,
  orphanBytes,
  isDisabled = false,
}: {
  orphanCount: number;
  orphanBytes: number;
  isDisabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function onCleanup() {
    setPending(true);
    try {
      const result = await cleanupOrphanStorageObjects();
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success(
        result.deleted > 0
          ? `已清理 ${result.deleted} 个对象，释放 ${formatBytes(result.freedBytes)}`
          : "没有可清理的孤立对象",
      );
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        variant="tertiary"
        size="md"
        isDisabled={isDisabled || orphanCount === 0}
        onPress={() => setOpen(true)}
      >
        清理未关联对象
      </Button>
      <AlertDialog.Backdrop isOpen={open} onOpenChange={setOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[440px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>清理未关联对象</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>
                将删除 {orphanCount} 个没有数据库记录的固件 / 画廊 / 附件对象，释放约{" "}
                {formatBytes(orphanBytes)} 空间。头像对象不会被删除。
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                variant="tertiary"
                onPress={() => setOpen(false)}
                isDisabled={pending}
              >
                取消
              </Button>
              <Button variant="danger" onPress={onCleanup} isDisabled={pending}>
                {pending ? (
                  <>
                    <Spinner color="current" size="sm" />
                    清理中…
                  </>
                ) : (
                  "清理"
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
