import type { Metadata } from "next";
import { notFound } from "next/navigation";
import InformationPage from "@/components/InformationPage";
import { archivedPolicies } from "@/lib/legal-archive";

export const metadata: Metadata = { title: "גרסה קודמת של מסמך", robots: { index: false, follow: true } };

export default async function ArchivedLegalPage({ params }: { params: Promise<{ version: string; document: string }> }) {
  const { version, document } = await params;
  const previous = archivedPolicies.find((entry) => entry.version === version);
  if (!previous || (document !== "privacy" && document !== "terms")) notFound();
  return <InformationPage document={{ ...previous[document], updatedOn: previous.updatedOn }} currentHref={document === "privacy" ? "/privacy" : "/terms"} />;
}
