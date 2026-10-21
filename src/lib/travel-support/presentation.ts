import {
  TreatmentPlanStatus,
  TravelSupportStatus,
  TravelSupportTaskStatus,
} from "@/generated/prisma/enums";
import { APPOINTMENT_STATUS_LABELS } from "@/lib/validations/appointment";

export const TRAVEL_SUPPORT_APPOINTMENT_STATUS_LABELS =
  APPOINTMENT_STATUS_LABELS;

export const TRAVEL_SUPPORT_TREATMENT_PLAN_STATUS_LABELS: Record<
  TreatmentPlanStatus,
  string
> = {
  DRAFT: "Taslak",
  APPROVED: "Onaylandı",
  IN_PROGRESS: "Devam Ediyor",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal Edildi",
};

export const TRAVEL_SUPPORT_STATUS_LABELS: Record<
  TravelSupportStatus,
  string
> = {
  PLANNING: "Planlama Bekliyor",
  WAITING_FOR_INFORMATION: "Bilgi Bekleniyor",
  ORGANIZING: "Organize Ediliyor",
  CONFIRMED: "Onaylandı",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal Edildi",
};

export const TRAVEL_SUPPORT_TASK_STATUS_LABELS: Record<
  TravelSupportTaskStatus,
  string
> = {
  NOT_REQUIRED: "Gerekli Değil",
  PLANNING: "Planlama Bekliyor",
  WAITING_FOR_INFORMATION: "Bilgi Bekleniyor",
  ARRANGED: "Organize Edildi",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal Edildi",
};

export const TRAVEL_SUPPORT_AUDIT_LABELS: Record<string, string> = {
  TRAVEL_SUPPORT_CREATED: "Seyahat desteği kaydı oluşturuldu",
  TRAVEL_SUPPORT_UPDATED: "Seyahat desteği kaydı güncellendi",
  TRAVEL_SUPPORT_ASSIGNED: "Seyahat desteği sorumlusu değiştirildi",
  TRAVEL_SUPPORT_STATUS_CHANGED: "Genel organizasyon durumu değiştirildi",
  TRAVEL_SUPPORT_PROCESS_STATUS_CHANGED:
    "Transfer veya konaklama durumu değiştirildi",
};

export function formatTravelDate(value: Date | null): string {
  if (!value) return "Belirtilmedi";
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(value);
}
