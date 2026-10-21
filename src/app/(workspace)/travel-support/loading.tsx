export default function TravelSupportLoading() {
  return (
    <div
      aria-label="Seyahat destek kayıtları yükleniyor"
      className="mx-auto flex w-full max-w-[1600px] flex-col gap-6"
      role="status"
    >
      <div className="h-20 animate-pulse rounded-md bg-white" />
      <div className="h-12 animate-pulse rounded-md bg-white" />
      <div className="h-72 animate-pulse rounded-md bg-white" />
      <span className="sr-only">Seyahat ve transfer desteği yükleniyor...</span>
    </div>
  );
}
