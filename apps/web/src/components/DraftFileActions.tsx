"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";

type Props = {
  name: string;
  picker?: ReturnType<typeof useDraftPicker>;
  description: string;
  disabled?: boolean;
  canDownload: boolean;
  serialize: () => string | null;
  restore: (raw: string) => "restored" | "cancelled" | "invalid";
};

export function useDraftPicker() {
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<File | null>(null);
  return {
    selected, setSelected, choose: () => input.current?.click(),
    input: <input hidden ref={input} type="file" accept=".json,application/json" aria-label="קובץ טיוטה"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) setSelected(file);
      }} />,
  };
}

export default function DraftFileActions({ name, description, disabled, canDownload, serialize, restore, picker }: Props) {
  const localPicker = useDraftPicker();
  const { selected, setSelected, choose } = picker ?? localPicker;
  const [status, setStatus] = useState("");
  const message = useRef<HTMLParagraphElement>(null);
  const latestRestore = useRef(restore);
  useLayoutEffect(() => { latestRestore.current = restore; }, [restore]);
  const invalid = "לא הצלחנו לפתוח את הקובץ. בחרו קובץ טיוטה מתאים של Movely. הפרטים שהקלדתם לא השתנו.";
  function download() {
    try {
      const text = serialize();
      if (!text) throw new Error();
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "Movely-" + name + "-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus("בדקו שהקובץ נשמר בהורדות. אחרי שינוי בטופס הורידו עותק חדש.");
    } catch {
      setStatus("לא הצלחנו להכין את הקובץ. השאירו את הדף פתוח ונסו שוב.");
    }
  }
  useEffect(() => {
    if (!selected || disabled) return;
    let cancelled = false;
    async function open(file: File) {
      try {
        if (file.size > 1_000_000) throw new Error();
        const text = await file.text();
        if (!cancelled) setStatus(latestRestore.current(text) === "invalid" ? invalid : "");
      } catch { if (!cancelled) setStatus(invalid); }
      finally { if (!cancelled) setSelected(null); }
    }
    void open(selected);
    return () => { cancelled = true; };
  }, [selected, setSelected, disabled, invalid]);
  useEffect(() => {
    if (status === invalid && !selected) message.current?.focus();
  }, [status, invalid, selected]);
  return <div className="draft-files">
    <h4>להמשיך אחרי סגירת הדפדפן</h4>
    <p>{description}</p>
    <div className="file-actions">
      {canDownload && <button type="button" className="button button-secondary" disabled={disabled || !!selected} onClick={download}>
        <Icon name="download" />הורדת טיוטה
      </button>}
      <button type="button" className="button button-secondary" disabled={disabled || !!selected} onClick={choose}>
        <Icon name="open" />פתיחת קובץ טיוטה
      </button>
      {!picker && localPicker.input}
    </div>
    {status && !selected && <p ref={message} tabIndex={-1} role="status" data-error={status === invalid}>{status}</p>}
  </div>;
}
