import Link from "next/link";

export default function TravelSupportNotFound() {
  return (
    <div className="rounded-md border border-[var(--line)] bg-white px-6 py-10 text-center">
      <h1 className="text-lg font-semibold text-[var(--ink)]">
        Seyahat destek kaydı bulunamadı
      </h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Kayıt mevcut olmayabilir veya görüntüleme yetkiniz olmayabilir.
      </p>
      <Link
        className="mt-5 inline-flex min-h-10 items-center justify-center rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        href="/travel-support"
      >
        Seyahat destek kayıtlarına dön
      </Link>
    </div>
  );
}
