"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/client";
import type { Goal, GoalInput } from "@/types";

interface Props {
  /** 수정할 목표. 없으면 새로 만든다. */
  goal?: Goal;
  onSubmit: (input: GoalInput) => Promise<unknown>;
  onCancel: () => void;
}

export function GoalForm({ goal, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [description, setDescription] = useState(goal?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSubmit({ title, description });
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="label" htmlFor="goal-title">
          제목
        </label>
        <input
          id="goal-title"
          className="input"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="goal-description">
          설명 (선택)
        </label>
        <textarea
          id="goal-description"
          className="input"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          저장
        </button>
      </div>
    </form>
  );
}
