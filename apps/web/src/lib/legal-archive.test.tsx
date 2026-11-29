import { createHash } from "node:crypto";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import archive from "./legal-archive/draft-2026-10-29.json";
import businessRevision from "./legal-archive/draft-2026-11-29.json";
import supportRevision from "./legal-archive/draft-2026-10-29-v2.json";
import { LEGAL_DRAFT_VERSION, privacyDocument, termsDocument } from "./legal-content";
import ArchivedLegalPage from "@/app/legal/versions/[version]/[document]/page";
import LegalVersionsPage from "@/app/legal/versions/page";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
afterEach(cleanup);

test("the previous legal bundle remains byte-equivalent after canonical JSON serialization", () => {
  expect(createHash("sha256").update(JSON.stringify(archive)).digest("hex")).toBe("ed9517ce59b5c9b8ba902c1b8da8538fcd75d0d55ce9cb201d706c6dc68f84ab");
  expect(createHash("sha256").update(JSON.stringify(supportRevision)).digest("hex")).toBe("991a021f6acd8426e63bafe2d4815db13626a9a8158439b7affdb6bd795d0360");
  expect(createHash("sha256").update(JSON.stringify(businessRevision)).digest("hex")).toBe("6c8ae1ac67594d87801008568eb96b8949161a7f79d8606268a08bf6e12dbadf");
  expect(archive.privacy.version).toBe(archive.version);
  expect(archive.terms.version).toBe(archive.version);
  expect(LEGAL_DRAFT_VERSION).not.toBe(archive.version);
  expect(privacyDocument.version).toBe(termsDocument.version);
  expect(privacyDocument.draft).toBe(true);
});

test.each(["privacy", "terms"])("historical %s identifies itself and offers the current document", async (document) => {
  render(await ArchivedLegalPage({ params: Promise.resolve({ version: archive.version, document }) }));
  expect(screen.getByRole("complementary", { name: "גרסה קודמת" })).toBeVisible();
  expect(screen.getByRole("link", { name: "מעבר לנוסח העדכני" })).toHaveAttribute("href", `/${document}`);
  expect(screen.getByText(archive.version)).toBeVisible();
  expect(screen.getByRole("link", { name: "גרסאות המסמכים" })).toHaveAttribute("href", "/legal/versions");
});

test.each([
  { version: "unknown", document: "privacy" },
  { version: archive.version, document: "__proto__" },
  { version: LEGAL_DRAFT_VERSION, document: "terms" },
])("unknown archive selection cannot substitute another document: %j", async (params) => {
  await expect(ArchivedLegalPage({ params: Promise.resolve(params) })).rejects.toThrow("NOT_FOUND");
});

test("archive navigation separates current documents from previous versions", () => {
  render(<LegalVersionsPage />);
  expect(screen.getByRole("link", { name: "מדיניות פרטיות עדכנית" })).toHaveAttribute("href", "/privacy");
  expect(screen.getByRole("link", { name: `מדיניות פרטיות קודמת ${archive.version}`, exact: true })).toHaveAttribute("href", `/legal/versions/${archive.version}/privacy`);
});
