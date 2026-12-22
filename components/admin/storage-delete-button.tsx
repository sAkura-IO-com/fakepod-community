"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertDialog, Button, Spinner, toast } from "@heroui/react";

import { deleteStoredObject } from "@/lib/actions/admin";

export function StorageDeleteButton({ objectKey }: { objectKey: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function onDelete() {
    setPending(true);
    try {
      const result = await deleteStoredObject(objectKey);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("已删除");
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
        aria-label="删除存储对象"
        onPress={() => setOpen(true)}
      >
        删除
      </Button>
      <AlertDialog.Backdrop isOpen={open} onOpenChange={setOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[440px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>删除存储对象</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p className="break-all">
                将删除 {objectKey}，关联的固件记录也会一并移除。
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
