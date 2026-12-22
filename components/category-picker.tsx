"use client";

import { useState } from "react";
import { Button, Input, Label, Modal, Spinner, toast } from "@heroui/react";
import { Check, Plus } from "lucide-react";

import { createProjectCategory } from "@/lib/actions/categories";

export type CategoryOption = { id: string; name: string };

/**
 * 项目硬件分类选择器：从社区共享分类里选，或输入新名称即时创建并选中。
 * 新建/复用统一走 server action `createProjectCategory`。
 */
export function CategoryPicker({
  categories: initialCategories,
  value,
  onChange,
  label = "硬件分类",
}: {
  categories: CategoryOption[];
  value: string | null;
  onChange: (id: string | null) => void;
  label?: string;
}) {
  const [categories, setCategories] = useState(initialCategories);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const selected = categories.find((item) => item.id === value) ?? null;
  const trimmedQuery = query.trim();
  const loweredQuery = trimmedQuery.toLowerCase();
  const filtered = loweredQuery
    ? categories.filter((item) => item.name.toLowerCase().includes(loweredQuery))
    : categories;
  const exact =
    categories.find((item) => item.name.toLowerCase() === loweredQuery) ??
    null;
  const canCreate = trimmedQuery !== "" && !exact;

  function close() {
    setOpen(false);
    setQuery("");
  }

  function choose(id: string | null) {
    onChange(id);
    close();
  }

  async function handleCreate() {
    if (creating || !canCreate) return;
    setCreating(true);
    try {
      const result = await createProjectCategory(trimmedQuery);
      if (!result.ok) {
        toast.danger(result.error);
        return;
      }
      const created = result.category;
      setCategories((prev) =>
        prev.some((item) => item.id === created.id)
          ? prev
          : [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      onChange(created.id);
      toast.success(
        result.created
          ? `已创建分类「${created.name}」`
          : `已选择分类「${created.name}」`,
      );
      close();
    } catch (error) {
      console.error(error);
      toast.danger("创建分类失败，请稍后重试");
    } finally {
      setCreating(false);
    }
  }

  function handleEnter(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter") return;
    // 输入框里的回车不提交外层项目表单，而是选择/创建分类
    event.preventDefault();
    if (exact) choose(exact.id);
    else if (canCreate) void handleCreate();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="w-fit!"
          onPress={() => setOpen(true)}
        >
          {selected ? selected.name : "选择分类"}
        </Button>
        {selected ? (
          <Button
            type="button"
            size="sm"
            variant="tertiary"
            className="w-fit!"
            onPress={() => onChange(null)}
          >
            清除
          </Button>
        ) : null}
      </div>

      <Modal.Backdrop
        isOpen={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <Modal.Container>
          <Modal.Dialog className="sm:max-w-sm">
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>选择硬件分类</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <div className="flex flex-col gap-3" onKeyDown={handleEnter}>
                <Input
                  aria-label="搜索或输入新分类名称"
                  placeholder="搜索分类，或输入新分类名称"
                  maxLength={30}
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {canCreate ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="w-fit!"
                    isDisabled={creating}
                    onPress={() => void handleCreate()}
                  >
                    {creating ? (
                      <Spinner color="current" size="sm" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    {creating
                      ? "创建中…"
                      : `新建分类「${trimmedQuery}」`}
                  </Button>
                ) : null}
                <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                  {categories.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted">
                      还没有分类，输入名称新建一个吧
                    </p>
                  ) : filtered.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted">
                      没有匹配的分类
                    </p>
                  ) : (
                    filtered.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => choose(item.id)}
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface-secondary"
                      >
                        <span className="truncate">{item.name}</span>
                        {item.id === value ? (
                          <Check className="size-4 shrink-0 text-accent" />
                        ) : null}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </Modal.Body>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </div>
  );
}
