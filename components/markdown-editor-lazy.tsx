"use client";

import dynamic from "next/dynamic";

import type { MarkdownEditorProps } from "@/components/markdown-editor";

const MarkdownEditorInner = dynamic(
  () =>
    import("@/components/markdown-editor").then((mod) => mod.MarkdownEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-96 min-h-96 items-center justify-center rounded-lg border border-separator text-sm text-muted">
        编辑器加载中…
      </div>
    ),
  },
);

export function MarkdownEditor(props: MarkdownEditorProps) {
  return <MarkdownEditorInner {...props} />;
}
