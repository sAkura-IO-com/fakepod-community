"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  Input,
  Label,
  ProgressBar,
  Spinner,
  toast,
} from "@heroui/react";
import { ImagePlus, Trash2 } from "lucide-react";

import { CategoryPicker, type CategoryOption } from "@/components/category-picker";
import { GitHubIcon } from "@/components/github-icon";
import { GiteeIcon } from "@/components/gitee-icon";
import { ImageCropModal } from "@/components/image-crop-modal";
import { MarkdownEditor } from "@/components/markdown-editor-lazy";
import {
  clearProjectCover,
  createProject,
  fetchRepositoryInfo,
  requestProjectCoverUpload,
  setProjectCover,
  updateProject,
} from "@/lib/actions/projects";
import { prepareImageUpload } from "@/lib/image-compress";
import { parseRepositoryUrl } from "@/lib/repo-url";
import { putFileWithProgress, UploadRequestError } from "@/lib/upload-client";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { cn } from "@/lib/utils";

export function ProjectForm({
  categories,
  project,
  deleteButton,
  fillHeight = false,
}: {
  categories: CategoryOption[];
  project?: {
    id: string;
    title: string;
    summary: string;
    readme: string;
    repoUrl: string;
    coverUrl?: string | null;
    categoryId?: string | null;
  };
  deleteButton?: ReactNode;
  fillHeight?: boolean;
}) {
  const router = useRouter();
  const [initial] = useState(() => ({
    title: project?.title ?? "",
    summary: project?.summary ?? "",
    readme: project?.readme ?? "",
    repoUrl: project?.repoUrl ?? "",
    categoryId: project?.categoryId ?? null,
  }));
  const initialCoverUrl = project?.coverUrl ?? null;
  const [title, setTitle] = useState(initial.title);
  const [summary, setSummary] = useState(initial.summary);
  const [readme, setReadme] = useState(initial.readme);
  const [repoUrl, setRepoUrl] = useState(initial.repoUrl);
  const [categoryId, setCategoryId] = useState<string | null>(
    initial.categoryId,
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [coverRemoved, setCoverRemoved] = useState(false);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [fetching, setFetching] = useState(false);

  useEffect(
    () => () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    },
    [coverPreview],
  );

  const shownCoverUrl =
    coverPreview ?? (coverRemoved ? null : initialCoverUrl);
  const dirty =
    title !== initial.title ||
    summary !== initial.summary ||
    readme !== initial.readme ||
    repoUrl !== initial.repoUrl ||
    categoryId !== initial.categoryId ||
    coverFile !== null ||
    (coverRemoved && Boolean(initialCoverUrl));
  useUnsavedChanges(dirty);

  async function onFetchRepository() {
    if (fetching) return;
    const trimmed = repoUrl.trim();
    if (trimmed === "") {
      toast.danger("请先填写 GitHub 或 Gitee 仓库链接");
      return;
    }
    setFetching(true);
    try {
      const result = await fetchRepositoryInfo(trimmed);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      setTitle(result.title);
      setSummary(result.summary);
      setReadme(result.readme);
      setRepoUrl(result.repoUrl);
      toast.success("已从仓库拉取项目信息");
    } catch (error) {
      console.error(error);
      toast.danger("拉取仓库信息失败，请稍后重试");
    } finally {
      setFetching(false);
    }
  }

  function onCoverSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    if (!["jpg", "jpeg", "png", "webp", "avif"].includes(ext)) {
      toast.danger("只支持 JPG / PNG / WebP / AVIF 图片");
      return;
    }
    setCropFile(file);
  }

  function onCoverCropped(cropped: File) {
    setCropFile(null);
    setCoverPreview(URL.createObjectURL(cropped));
    setCoverFile(cropped);
    setCoverRemoved(false);
  }

  function onRemoveCover() {
    setCoverFile(null);
    setCoverPreview(null);
    if (initialCoverUrl) setCoverRemoved(true);
  }

  async function uploadCover(
    projectId: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!coverFile) return { ok: true };
    try {
      setCoverProgress(0);
      const prepared = await prepareImageUpload(coverFile, {
        maxEdge: 1600,
        quality: 0.85,
        forceReencode: true,
      });
      const uploadFile = prepared.file;
      if (uploadFile.type !== "image/webp") {
        return { ok: false, error: "封面图片压缩失败，请换一张图片" };
      }
      const request = await requestProjectCoverUpload({
        projectId,
        fileSize: uploadFile.size,
      });
      if (!request.ok) return request;
      await putFileWithProgress(
        request.uploadUrl,
        uploadFile,
        request.contentType,
        (percent) => setCoverProgress(percent),
      );
      const saved = await setProjectCover({
        projectId,
        fileSize: uploadFile.size,
      });
      if (!saved.ok) return saved;
      return { ok: true };
    } catch (error) {
      console.error(error);
      return {
        ok: false,
        error:
          error instanceof UploadRequestError
            ? error.message
            : "封面上传失败，请重试",
      };
    } finally {
      setCoverProgress(null);
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { title, summary, readme, repoUrl, categoryId };
    setPending(true);
    try {
      if (project) {
        const result = await updateProject(project.id, input);
        if (!result.ok) {
          toast.danger(result.error);
          return;
        }
        if (coverFile) {
          const coverResult = await uploadCover(project.id);
          if (!coverResult.ok) {
            toast.danger(coverResult.error);
            return;
          }
        } else if (coverRemoved && initialCoverUrl) {
          const clearResult = await clearProjectCover(project.id);
          if (!clearResult.ok) {
            toast.danger(clearResult.error);
            return;
          }
        }
        toast.success("已保存");
        router.push(`/projects/${project.id}`);
        router.refresh();
      } else {
        const result = await createProject(input);
        if (!result.ok) {
          toast.danger(result.error);
          return;
        }
        if (coverFile) {
          const coverResult = await uploadCover(result.id);
          if (!coverResult.ok) {
            toast.danger(
              `${coverResult.error}。项目已创建，可稍后在编辑页重新上传封面`,
            );
            router.push(`/projects/${result.id}/edit`);
            router.refresh();
            return;
          }
        }
        router.push(`/projects/${result.id}`);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        "flex flex-col gap-5",
        fillHeight && "lg:min-h-0 lg:flex-1",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="repoUrl">仓库链接（可选）</Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <Input
              id="repoUrl"
              name="repoUrl"
              className="w-full"
              placeholder="https://github.com/owner/repo 或 https://gitee.com/owner/repo"
              maxLength={300}
              value={repoUrl}
              onChange={(event) => setRepoUrl(event.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            className="w-fit! shrink-0"
            isDisabled={fetching || pending || repoUrl.trim() === ""}
            onPress={() => void onFetchRepository()}
          >
            {fetching ? (
              <Spinner color="current" size="sm" />
            ) : parseRepositoryUrl(repoUrl.trim())?.provider === "gitee" ? (
              <GiteeIcon />
            ) : (
              <GitHubIcon />
            )}
            {fetching ? "拉取中…" : "从仓库拉取"}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="title">标题</Label>
        <Input
          id="title"
          name="title"
          placeholder="项目名称"
          required
          maxLength={80}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="summary">简介</Label>
        <Input
          id="summary"
          name="summary"
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
        />
      </div>
      <CategoryPicker
        categories={categories}
        value={categoryId}
        onChange={setCategoryId}
      />
      <div className="flex flex-col gap-1.5">
        <Label>封面</Label>
        <input
          ref={coverInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          onChange={onCoverSelected}
        />
        <div className="relative aspect-[4/3] w-full max-w-md">
          <button
            type="button"
            aria-label={shownCoverUrl ? "更换封面" : "上传封面"}
            className={cn(
              "group relative h-full w-full overflow-hidden rounded-xl border transition",
              shownCoverUrl
                ? "border-separator bg-default"
                : "border-dashed border-separator bg-surface-secondary hover:bg-default",
            )}
            disabled={pending}
            onClick={() => coverInputRef.current?.click()}
          >
            {shownCoverUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shownCoverUrl}
                  alt="项目封面预览"
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm text-white opacity-0 transition group-hover:opacity-100">
                  点击更换封面
                </span>
              </>
            ) : (
              <span className="flex h-full w-full items-center justify-center text-sm text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <ImagePlus className="size-4" />
                  点击上传封面
                </span>
              </span>
            )}
          </button>
          {shownCoverUrl ? (
            <Button
              type="button"
              variant="danger-soft"
              isIconOnly
              aria-label="移除封面"
              className="absolute right-2 top-2"
              isDisabled={pending}
              onPress={onRemoveCover}
            >
              <Trash2 className="size-4" />
            </Button>
          ) : null}
        </div>
        {coverProgress !== null ? (
          <ProgressBar
            aria-label="封面上传进度"
            value={coverProgress}
            color="accent"
            size="sm"
          >
            <Label>正在处理封面…</Label>
            <ProgressBar.Output />
            <ProgressBar.Track>
              <ProgressBar.Fill />
            </ProgressBar.Track>
          </ProgressBar>
        ) : null}
      </div>
      <ImageCropModal
        file={cropFile}
        title="裁剪封面（4:3）"
        maxEdge={1600}
        onCancel={() => setCropFile(null)}
        onConfirm={onCoverCropped}
      />
      <div className="flex flex-col gap-1.5">
        <Label>README（Markdown）</Label>
        <MarkdownEditor
          value={readme}
          onChange={setReadme}
          allowSplit={false}
          projectId={project?.id}
        />
      </div>
      <div className="flex items-center gap-2">
        {deleteButton}
        <Button type="submit" isDisabled={pending}>
          {pending ? (
            <>
              <Spinner color="current" size="sm" />
              请稍候…
            </>
          ) : project ? (
            "保存"
          ) : (
            "创建"
          )}
        </Button>
      </div>
    </form>
  );
}
