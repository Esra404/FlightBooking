import { FreeTreatmentApplicationStatus } from "@/generated/prisma/enums";

export const FREE_TREATMENT_APPLICATION_STATUS_LABELS: Record<
  FreeTreatmentApplicationStatus,
  string
> = {
  NEW: "Yeni",
  IN_REVIEW: "İnceleniyor",
  WAITING_FOR_INFORMATION: "Ek bilgi bekleniyor",
  EVALUATED: "Değerlendirildi",
  RESOLVED: "Sonuçlandırıldı",
  CANCELLED: "İptal edildi",
};

export function formatApplicationDate(value: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(value);
}
