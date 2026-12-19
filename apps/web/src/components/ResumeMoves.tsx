"use client";

import { useEffect, useState } from "react";
import { readLocalDraft } from "@/features/request-flow/local-draft";
import Icon from "@/components/Icon";
import Link from "@/components/SafeLink";

export default function ResumeMoves() {
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    const check = () => setSaved(["ApartmentMove", "SmallMove"].filter(type =>
      readLocalDraft(Date.now(), type === "SmallMove" ? "SmallMove" : "ApartmentMove")));
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  if (!saved.length) return null;
  return <div className="resume-moves">
    <span><Icon name="resume" />המשך טיוטה בכרטיסייה זו</span>
    {saved.includes("ApartmentMove") && <Link href="/request/new/apartment"><Icon name="house" />דירה או בית</Link>}
    {saved.includes("SmallMove") && <Link href="/request/new/small-move"><Icon name="box" />הובלה קטנה</Link>}
  </div>;
}
