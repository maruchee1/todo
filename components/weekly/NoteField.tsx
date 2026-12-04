"use client";

import { useId, useState } from "react";
import { errorMessage } from "@/lib/client";

interface Props {
  label: string;
  placeholder?: string;
  initialValue: string;
  /** 포커스를 벗어날 때 바뀐 내용을 저장한다. */
  save: (value: string) => Promise<unknown>;
}

export function NoteField({ label, placeholder, initialValue, save }: Props) {
  const id = useId();
  const [value, setValue] = useState(initialValue);
  const [saved, setSaved] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleBlur() {
    if (value === saved) return;
    setError(null);
    setSaving(true);
    try {
      await save(value);
      setSaved(value);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  const status = saving ? "저장 중…" : value === saved ? "저장됨" : "저장 안 됨";

  return (
    <section className="card">
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span role="status" className="text-xs text-slate-500">
          {status}
        </span>
      </div>
      <textarea
        id={id}
        className="input"
        rows={4}
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void handleBlur()}
      />
      {error && (
        <p role="alert" className="error mt-2">
          {error}
        </p>
      )}
    </section>
  );
}
