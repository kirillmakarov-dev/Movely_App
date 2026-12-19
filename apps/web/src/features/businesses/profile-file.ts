import type { Locality } from "@/lib/movely-api";
import type { BusinessInput } from "@/lib/business-api";

type Fields = Pick<BusinessInput, "name" | "registrationNumber" | "registeredAddress" | "representativeName">;

export function profileFile(fields: Fields, areas: Locality[]) {
  const { name, registrationNumber, registeredAddress, representativeName } = fields;
  return JSON.stringify({ format: "movely-business-1", name, registrationNumber, registeredAddress,
    representativeName, codes: areas.map(area => area.code) });
}

// Never import an owner, business identity, verification status, revision, or any declarations.
export function parseProfileFile(text: string, catalog: Locality[]) {
  if (text.length > 8000) return null;
  try {
    const data = JSON.parse(text);
    if (data?.format !== "movely-business-1") return null;
    const { name, registrationNumber, registeredAddress, representativeName, codes } = data;
    if (typeof name !== "string" || name.length > 120 ||
        typeof registrationNumber !== "string" || !/^[0-9]{0,9}$/.test(registrationNumber) ||
        typeof registeredAddress !== "string" || registeredAddress.length > 300 ||
        typeof representativeName !== "string" || representativeName.length > 120 ||
        !Array.isArray(codes) || codes.length > 20 || new Set(codes).size !== codes.length) return null;
    const areas: Locality[] = [];
    for (const code of codes) {
      const place = catalog.find(option => option.code === code);
      if (!place) return null;
      areas.push(place);
    }
    const fields: Fields = { name, registrationNumber, registeredAddress, representativeName };
    return { fields, areas };
  } catch { return null; }
}
