import type { Metadata } from "next";
import BusinessProfile from "@/features/businesses/BusinessProfile";
export const metadata: Metadata = { title: "פרופיל עסקי", robots: { index: false, follow: false } };
export default function MoverProfilePage() {
  return <div className="space-y-4" dir="rtl">
    <h1 className="text-3xl font-bold">פרופיל עסקי</h1>
    <BusinessProfile />
  </div>;
}
