"use client";

import { useState } from "react";
import { Button, toast } from "@heroui/react";
import { Check, Copy } from "lucide-react";

export function PromptCard({
  title,
  prompt,
}: {
  title: string;
  prompt: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      toast.success("提示词已复制");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.danger("复制失败，请手动选择文本");
    }
  }

  return (
    <div className="relative flex h-full w-full flex-col rounded-xl border border-separator bg-surface-secondary">
      <div className="flex items-center justify-between gap-3 border-b border-separator px-4 py-2.5">
        <p className="text-sm font-medium">{title}</p>
        <Button size="sm" variant="tertiary" onPress={() => void copyPrompt()}>
          {copied ? (
            <Check className="size-4" />
          ) : (
            <Copy className="size-4" />
          )}
          {copied ? "已复制" : "复制提示词"}
        </Button>
      </div>
      <pre className="max-h-40 overflow-auto px-4 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-muted">
        {prompt}
      </pre>
    </div>
  );
}
