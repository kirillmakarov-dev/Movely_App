"use client";

import { useRef, useState } from "react";
import Icon from "@/components/Icon";

type Props = {
  name: string;
  description: string;
  disabled?: boolean;
  canDownload: boolean;
  serialize: () => string | null;
  restore: (raw: string) => "restored" | "cancelled" | "invalid";
};

export default function DraftFileActions({ name, description, disabled, canDownload, serialize, restore }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [reading, setReading] = useState(false);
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
  async function open(file: File) {
    setReading(true);
    setStatus("");
    try {
      if (file.size > 1_000_000) throw new Error();
      const text = await file.text();
      if (!input.current) return;
      const result = restore(text);
      if (result === "invalid") setStatus(invalid);
    } catch { setStatus(invalid); }
    finally { setReading(false); }
  }
  return <div className="draft-files">
    <h4>להמשיך אחרי סגירת הדפדפן</h4>
    <p>{description}</p>
    <div className="file-actions">
      {canDownload && <button type="button" className="button button-secondary" disabled={disabled || reading} onClick={download}>
        <Icon name="download" />הורדת טיוטה
      </button>}
      <button type="button" className="button button-secondary" disabled={disabled || reading} onClick={() => input.current?.click()}>
        <Icon name="open" />פתיחת קובץ טיוטה
      </button>
      <input hidden ref={input} type="file" accept=".json,application/json" aria-label="קובץ טיוטה"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void open(file);
        }} />
    </div>
    {status && <p role="status">{status}</p>}
  </div>;
}
