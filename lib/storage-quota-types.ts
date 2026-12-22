export type StorageQuotaSnapshot = {
  /** 平台总配额（字节） */
  totalQuotaBytes: number;
  /** 平台当前已用（字节） */
  totalUsedBytes: number;
  /** 平台剩余（字节，最小为 0） */
  totalRemainingBytes: number;
  /** 单个项目配额（字节） */
  projectQuotaBytes: number;
  /** 当前项目已用（字节） */
  projectUsedBytes: number;
  /** 当前项目剩余（字节，最小为 0） */
  projectRemainingBytes: number;
};
