export default function FreeTreatmentApplicationsLoading() {
  return (
    <div
      aria-label="Başvurular yükleniyor"
      className="min-h-64 animate-pulse rounded-md border border-[var(--line)] bg-white"
      role="status"
    >
      <span className="sr-only">Başvurular yükleniyor...</span>
    </div>
  );
}
