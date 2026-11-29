import Link from "@/components/SafeLink";

export default function MoverPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto max-w-5xl">
      <p className="eyebrow">אזור העבודה למובילים</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-3 max-w-2xl text-lg leading-8 text-slate-600">{description}</p>
      <Link href="/mover/profile" className="button button-primary mt-6">פרופיל עסקי</Link>
    </div>
  );
}
