"use client";

export default function TravelSupportError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      className="rounded-md border border-red-200 bg-red-50 px-4 py-5 text-sm text-red-800"
      role="alert"
    >
      <p>Seyahat destek sayfası yüklenirken beklenmeyen bir hata oluştu.</p>
      <button
        className="mt-3 rounded-md border border-red-300 px-3 py-2 font-medium outline-none hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-red-500"
        onClick={reset}
        type="button"
      >
        Yeniden dene
      </button>
    </div>
  );
}
