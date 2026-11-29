import original from "@/lib/legal-archive/draft-2026-10-29.json";
import supportRevision from "@/lib/legal-archive/draft-2026-10-29-v2.json";

import businessRevision from "@/lib/legal-archive/draft-2026-11-29.json";

export const archivedPolicies = [
  { ...businessRevision, updatedOn: "2026-11-29" },
  { ...supportRevision, updatedOn: "2026-10-29" },
  { ...original, updatedOn: "2026-10-29" },
];
