"use client";

import { useState } from "react";
import { Button } from "@heroui/react";

import { FirmwareVersionModal } from "@/components/firmware-version-modal";
import { useCanManageProject } from "@/lib/session-client";
import type { StorageQuotaSnapshot } from "@/lib/storage-quota-types";

export function FirmwareUploadModal({
  projectId,
  ownerId,
  quota = null,
}: {
  projectId: string;
  ownerId: string;
  quota?: StorageQuotaSnapshot | null;
}) {
  const [open, setOpen] = useState(false);
  const canManage = useCanManageProject(ownerId);
  if (!canManage) return null;

  return (
    <>
      <Button size="md" variant="secondary" onPress={() => setOpen(true)}>
        上传版本
      </Button>
      <FirmwareVersionModal
        mode="create"
        projectId={projectId}
        quota={quota}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
