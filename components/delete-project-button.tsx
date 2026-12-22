"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertDialog, Button, Spinner, toast } from "@heroui/react";

import { deleteProject } from "@/lib/actions/projects";

export function DeleteProjectButton({
  projectId,
  title,
  size = "md",
}: {
  projectId: string;
  title: string;
  size?: "sm" | "md" | "lg";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function onDelete() {
    setPending(true);
    try {
      const result = await deleteProject(projectId);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      toast.success("已删除");
      setOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="danger-soft"
        size={size}
        onPress={() => setOpen(true)}
      >
        删除项目
      </Button>
      <AlertDialog.Backdrop isOpen={open} onOpenChange={setOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[420px]">
            <AlertDialog.CloseTrigger />
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>删除项目</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <p>
                将删除「{title}」及其全部固件版本。
              </p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                type="button"
                variant="tertiary"
                onPress={() => setOpen(false)}
                isDisabled={pending}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="danger"
                onPress={onDelete}
                isDisabled={pending}
              >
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
