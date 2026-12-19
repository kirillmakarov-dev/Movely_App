"use client";
import { useCallback, useMemo, useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { localityLabel, matchesLocality } from "@/lib/locality-names";
import { getLocalities, type Locality } from "@/lib/movely-api";
import { useBusinessResource } from "./business-ui";
export default function ServiceAreas({ value, onChange, disabled, onCatalog }: {
  value: Locality[]; onChange: (value: Locality[]) => void; disabled: boolean; onCatalog?: (options: Locality[]) => void;
}) {
  const load = useCallback((signal: AbortSignal) => getLocalities(signal), []);
  const state = useBusinessResource(load, "business-localities");
  const [search, setSearch] = useState(""); const [selected, setSelected] = useState("");
  const data = state.kind === "ready" ? state.data : null;
  const options = useMemo(() => [...(data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "he")), [data]);
  useEffect(() => { if (data) onCatalog?.(data); }, [data, onCatalog]);
  const matches = options.filter(place => matchesLocality(place, search) && !value.some(existing => existing.code === place.code));
  const target = matches.find(place => place.code === selected) ?? (search.trim() && matches.length === 1 ? matches[0] : null);
  function add() {
    if (disabled || !target || value.length >= 20) return;
    onChange([...value, target]);
    setSelected(""); setSearch("");
  }
  return <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4" disabled={disabled}><legend className="px-2 font-bold">אזורי שירות</legend><p id="service-area-help" className="text-sm leading-6">בחרו בין יישוב אחד ל־20 יישובים שבהם העסק נותן שירות. אפשר לחפש שם ולהוסיף כמה יישובים.</p>
    <label className="field-label">חיפוש יישוב<input className="field-control" dir="auto" onKeyDown={event => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); add(); }
    }} value={search} onChange={(e) => { setSearch(e.target.value); setSelected(""); }} aria-describedby="service-area-help" /></label>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="field-label min-w-0 flex-1">יישוב להוספה
        <select className="field-control" value={target?.code ?? ""} onChange={event => setSelected(event.target.value)}>
          <option value="">בחרו יישוב</option>
          {matches.map(place => <option key={place.code} value={place.code}>{localityLabel(place)}</option>)}
        </select>
      </label>
      <button type="button" className="button button-secondary" disabled={!target || value.length >= 20} onClick={add}>
        <Icon name="plus" width="19" height="19" />הוספת יישוב
      </button>
    </div>
    {data && search.trim() && !matches.length && <p role="status">לא נמצאו יישובים נוספים. בדקו אם היישוב כבר נבחר או נסו איות אחר.</p>}
    {state.kind === "loading" ? <p role="status">טוענים יישובים…</p> : state.kind === "error" ? <div><p role="status">לא הצלחנו לטעון את היישובים. הבחירות שלכם נשמרו.</p><button type="button" className="button button-secondary" onClick={state.retry}><Icon name="reload" width="19" height="19" />טעינת יישובים מחדש</button></div> : <p className="text-sm text-slate-600">מקור שמות היישובים: <a className="underline" href="https://data.gov.il/he/datasets/population_authority/citiesandsettelments" target="_blank" rel="noopener noreferrer">רשות האוכלוסין וההגירה / data.gov.il (נפתח בלשונית חדשה)</a></p>}
    <p aria-live="polite">נבחרו {value.length} מתוך 20 יישובים</p><ul className="flex flex-wrap gap-2">{value.map((l) => <li key={l.code} className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white ps-3"><bdi>{localityLabel(l)}</bdi><button type="button" className="grid min-h-11 min-w-11 place-items-center rounded-lg hover:bg-slate-100" aria-label={`הסרת ${localityLabel(l)}`} onClick={() => onChange(value.filter((v) => v.code !== l.code))}><Icon name="close" width="18" height="18" /></button></li>)}</ul>
  </fieldset>;
}
