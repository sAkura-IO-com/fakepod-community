"use client";

import { useEffect, useRef, useState } from "react";
import { loader, type Monaco } from "@monaco-editor/react";
import { Button, Spinner, toast } from "@heroui/react";
import { ImagePlus } from "lucide-react";
import { useTheme } from "next-themes";

import {
  createProjectImage,
  requestProjectImageUpload,
} from "@/lib/actions/projects";
import { renderMarkdownPreviewAction } from "@/lib/actions/markdown";
import { prepareImageUpload } from "@/lib/image-compress";
import { putFileWithProgress, UploadRequestError } from "@/lib/upload-client";
import { cn } from "@/lib/utils";
import "@/lib/monaco/loader";

type EditorView = "editor" | "both" | "preview";

function defineMonacoThemes(monaco: Monaco) {
  monaco.editor.defineTheme("site-light", {
    base: "vs",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#0a0a0a",
      "editorLineNumber.foreground": "#a3a3a3",
      "editor.lineHighlightBackground": "#f5f5f5",
      "editor.selectionBackground": "#e5e5e5",
      "editorCursor.foreground": "#0a0a0a",
    },
  });
  monaco.editor.defineTheme("site-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#0c0c0f",
      "editor.foreground": "#fafafa",
      "editorLineNumber.foreground": "#737373",
      "editor.lineHighlightBackground": "#262626",
      "editor.selectionBackground": "#404040",
      "editorCursor.foreground": "#fafafa",
    },
  });
}

type StandaloneEditor = ReturnType<Monaco["editor"]["create"]>;

const EDITOR_OPTIONS = {
  language: "markdown",
  wordWrap: "on",
  minimap: { enabled: false },
  lineNumbers: "off",
  scrollBeyondLastLine: false,
  automaticLayout: true,
  fontSize: 13.5,
  padding: { top: 10, bottom: 10 },
} as const;

function useMonacoInstance(): Monaco | null {
  const [monaco, setMonaco] = useState<Monaco | null>(null);
  useEffect(() => {
    let cancelled = false;
    void loader
      .init()
      .then((instance) => {
        if (!cancelled) setMonaco(instance);
      })
      .catch((error: { type?: string }) => {
        if (error?.type !== "cancelation") {
          console.error("Monaco initialization error:", error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return monaco;
}

const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "avif"];
const IMAGE_EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

type UploadedMarkdownImage = {
  url: string;
  alt: string;
};

/** Markdown 链接文字里的方括号与反斜杠要转义；URL 放在圆括号里按字面量解析。 */
function escapeLinkText(value: string): string {
  return value.replace(/[[\]\\]/g, (char) => `\\${char}`);
}

function buildMarkdownImage(item: UploadedMarkdownImage): string {
  return `![${escapeLinkText(item.alt)}](${item.url})`;
}

/** 图片按块级元素插入：与前后文之间补空行，避免粘在标题或段落的同一行。 */
function padBlockInsertion(
  lineAt: (lineNumber: number) => string,
  range: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  },
  text: string,
): string {
  const before = lineAt(range.startLineNumber).slice(0, range.startColumn - 1);
  const after = lineAt(range.endLineNumber).slice(range.endColumn - 1);
  const prefix = before.trim() !== "" ? "\n\n" : "";
  const suffix = after.trim() !== "" ? "\n\n" : "";
  return `${prefix}${text}${suffix}`;
}

/** 剪贴板截图常常没有文件名，按 MIME 补一个，服务端按扩展名校验。 */
function namedPastedFile(file: File, index: number): File | null {
  const name = file.name.trim();
  if (name) return file;
  const ext = IMAGE_EXT_BY_MIME[file.type];
  if (!ext) return null;
  return new File([file], `paste-${Date.now()}-${index + 1}.${ext}`, {
    type: file.type,
  });
}

/**
 * 上传一张图片到项目画廊（存储配额按项目统计），返回可直接写进 Markdown 的站内地址。
 * 与 ska-web 的粘贴上传同思路：压缩为 WebP 后走 presign → 直传 → 登记。
 */
async function uploadProjectImage(
  projectId: string,
  file: File,
): Promise<{ ok: true; image: UploadedMarkdownImage } | { ok: false; error: string }> {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return { ok: false, error: "只支持 JPG / PNG / WebP / GIF / AVIF 图片" };
  }
  try {
    const prepared = await prepareImageUpload(file);
    const uploadFile = prepared.file;
    const request = await requestProjectImageUpload({
      projectId,
      fileName: uploadFile.name,
      fileSize: uploadFile.size,
    });
    if (!request.ok) return request;
    await putFileWithProgress(
      request.uploadUrl,
      uploadFile,
      request.contentType,
      () => {},
    );
    const created = await createProjectImage({
      projectId,
      fileName: uploadFile.name,
      fileSize: uploadFile.size,
      storageKey: request.key,
    });
    if (!created.ok) return created;
    return {
      ok: true,
      image: {
        url: `/api/gallery/${created.id}`,
        alt: file.name.replace(/\.[^.]+$/, "") || "图片",
      },
    };
  } catch (error) {
    console.error(error);
    return {
      ok: false,
      error:
        error instanceof UploadRequestError
          ? error.message
          : "上传失败，请重试",
    };
  }
}

type UploadProgress = { done: number; total: number };

/**
 * 粘贴进来的图片：先上传，全部有结果后按剪贴板原顺序插到粘贴时的位置。
 * 位置由装饰（tracked range）锚定，上传期间继续打字时会跟着走，不会插错段落。
 */
async function insertPastedImages(
  editor: StandaloneEditor,
  monaco: Monaco,
  projectId: string,
  files: File[],
  resolveEditor: () => StandaloneEditor | null,
  onProgress: (state: UploadProgress | null) => void,
): Promise<void> {
  const selection = editor.getSelection();
  if (!selection) return;

  const anchor = editor.createDecorationsCollection([
    {
      range: selection,
      options: {
        description: "fakepod-paste-anchor",
        stickiness:
          monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
      },
    },
  ]);

  onProgress({ done: 0, total: files.length });
  const uploaded: UploadedMarkdownImage[] = [];
  const failed: string[] = [];
  try {
    for (const [index, file] of files.entries()) {
      const named = namedPastedFile(file, index);
      if (!named) {
        failed.push(`${file.type || "未命名内容"}（格式不支持）`);
        continue;
      }
      const result = await uploadProjectImage(projectId, named);
      if (result.ok) {
        uploaded.push(result.image);
      } else {
        failed.push(`${named.name}（${result.error}）`);
      }
      onProgress({ done: index + 1, total: files.length });
    }
  } finally {
    onProgress(null);
  }

  const text = uploaded.map(buildMarkdownImage).join("\n");
  if (text) {
    const target = resolveEditor();
    if (!target || !target.getModel()) {
      toast.warning("上传已完成，但编辑器已关闭，没能插入正文");
    } else {
      const sameEditor = target === editor;
      const range =
        (sameEditor ? anchor.getRange(0) : null) ?? target.getSelection();
      if (sameEditor) anchor.clear();
      if (range) {
        const model = target.getModel();
        const insert = model
          ? padBlockInsertion((line) => model.getLineContent(line), range, text)
          : text;
        target.pushUndoStop();
        target.executeEdits("image-upload", [{ range, text: insert }]);
        target.focus();
      }
    }
  }
  if (failed.length > 0) {
    toast.danger(`部分图片上传失败：${failed.join("、")}`);
  } else if (uploaded.length > 0) {
    toast.success(`已插入 ${uploaded.length} 张图片`);
  }
}

export type MarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  allowSplit?: boolean;
  className?: string;
  editorClassName?: string;
  /** 传入项目 id 后开启图片上传（写入项目画廊并计入项目存储配额）；新建项目时没有 id，不显示入口。 */
  projectId?: string;
};

/**
 * Markdown 编辑器（Monaco）+ 实时预览，预览走与页面一致的 renderMarkdown 管线。
 * 受控组件：value / onChange，父组件可把它当普通表单字段使用。
 */
export function MarkdownEditor({
  value,
  onChange,
  allowSplit = true,
  className,
  editorClassName,
  projectId,
}: MarkdownEditorProps) {
  const monaco = useMonacoInstance();
  const { resolvedTheme } = useTheme();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<StandaloneEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const valueRef = useRef(value);
  const themeRef = useRef(resolvedTheme);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [view, setView] = useState<EditorView>(
    allowSplit ? "both" : "editor",
  );
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(
    null,
  );

  const views = (
    [
      ["editor", "编辑"],
      ...(allowSplit ? (([["both", "双栏"]] as const)) : []),
      ["preview", "预览"],
    ] as const
  );

  // 外部改值（例如弹窗重置）时同步到编辑器
  useEffect(() => {
    valueRef.current = value;
    const editor = editorRef.current;
    if (editor && editor.getValue() !== value) {
      editor.setValue(value);
    }
  }, [value]);

  useEffect(() => {
    themeRef.current = resolvedTheme;
    monaco?.editor.setTheme(
      resolvedTheme === "dark" ? "site-dark" : "site-light",
    );
  }, [monaco, resolvedTheme]);

  // 输入停顿 200ms 后刷新预览
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void renderMarkdownPreviewAction(value)
        .then((html) => {
          if (!cancelled) setPreviewHtml(html);
        })
        .catch(() => {});
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value]);

  const editorVisible = view !== "preview";

  useEffect(() => {
    if (!editorVisible) return;
    const container = rootRef.current;
    if (!monaco || !container) return;

    defineMonacoThemes(monaco);
    monacoRef.current = monaco;
    const editor = monaco.editor.create(container, {
      ...EDITOR_OPTIONS,
      value: valueRef.current,
      theme: themeRef.current === "dark" ? "site-dark" : "site-light",
    });
    editorRef.current = editor;
    const disposable = editor.onDidChangeModelContent(() => {
      const next = editor.getValue();
      valueRef.current = next;
      onChangeRef.current(next);
    });

    // 剪贴板里带图片文件（截图等）时不交给 Monaco：捕获阶段先接管，纯文本粘贴仍走 Monaco 原逻辑。
    const onPaste = (event: ClipboardEvent) => {
      const projectId = projectIdRef.current;
      if (!projectId) return;
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      void insertPastedImages(
        editor,
        monaco,
        projectId,
        files,
        () => editorRef.current,
        setUploadProgress,
      );
    };
    container.addEventListener("paste", onPaste, true);

    return () => {
      container.removeEventListener("paste", onPaste, true);
      disposable.dispose();
      editor.dispose();
      editorRef.current = null;
      monacoRef.current = null;
      container.replaceChildren();
    };
  }, [monaco, editorVisible]);

  /** 在当前光标处插入文本；pushUndoStop 让这次插入自成一步撤销。 */
  function insertText(source: string, text: string) {
    const editor = editorRef.current;
    const monacoInstance = monacoRef.current;
    const position = editor?.getPosition();
    if (!editor || !monacoInstance || !position) return;
    const model = editor.getModel();
    const range = new monacoInstance.Range(
      position.lineNumber,
      position.column,
      position.lineNumber,
      position.column,
    );
    const insert = model
      ? padBlockInsertion((line) => model.getLineContent(line), range, text)
      : text;
    editor.pushUndoStop();
    editor.executeEdits(source, [{ range, text: insert }]);
    editor.focus();
  }

  async function onImagesSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const projectId = projectIdRef.current;
    if (files.length === 0 || !projectId) return;

    setUploadProgress({ done: 0, total: files.length });
    const uploaded: UploadedMarkdownImage[] = [];
    const failed: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const result = await uploadProjectImage(projectId, file);
        if (result.ok) {
          uploaded.push(result.image);
        } else {
          failed.push(`${file.name}（${result.error}）`);
        }
        setUploadProgress({ done: index + 1, total: files.length });
      }
    } finally {
      setUploadProgress(null);
    }

    if (uploaded.length > 0) {
      insertText("image-upload", uploaded.map(buildMarkdownImage).join("\n"));
    }
    if (failed.length > 0) {
      toast.danger(`部分图片上传失败：${failed.join("、")}`);
    } else if (uploaded.length > 0) {
      toast.success(`已插入 ${uploaded.length} 张图片`);
    }
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {views.map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="md"
              variant={view === key ? "secondary" : "tertiary"}
              onPress={() => setView(key)}
            >
              {label}
            </Button>
          ))}
        </div>
        {projectId ? (
          <div className="flex items-center gap-2">
            {uploadProgress ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <Spinner color="current" size="sm" />
                正在上传 {uploadProgress.done}/{uploadProgress.total}
              </span>
            ) : (
              <span className="hidden text-xs text-muted sm:inline">
                可 Ctrl+V 粘贴上传
              </span>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              multiple
              className="hidden"
              onChange={onImagesSelected}
            />
            <Button
              type="button"
              size="md"
              variant="secondary"
              isDisabled={uploadProgress !== null}
              onPress={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="size-4" />
              上传图片
            </Button>
          </div>
        ) : null}
      </div>

      <div
        className={cn(
          "grid overflow-hidden rounded-xl border border-separator bg-surface",
          view === "both" && "md:grid-cols-2",
        )}
      >
        {view !== "preview" ? (
          <div
            ref={rootRef}
            className={cn(
              "h-96 min-h-96 w-full [&_.monaco-editor]:rounded-none",
              editorClassName,
            )}
          />
        ) : null}
        {view !== "editor" ? (
          <div className="h-96 overflow-auto border-t border-separator p-3 md:border-t-0 md:border-l">
            {previewHtml ? (
              <article
                className="md-body"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <p className="text-sm text-muted">暂无内容</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
