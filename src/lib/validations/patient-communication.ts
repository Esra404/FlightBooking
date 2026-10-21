import {
  PatientCommunicationType,
  PatientFollowUpStatus,
} from "@/generated/prisma/enums";
import type {
  PatientCommunicationType as PatientCommunicationTypeValue,
  PatientFollowUpStatus as PatientFollowUpStatusValue,
} from "@/generated/prisma/enums";
import {
  APPOINTMENT_TIME_ZONE,
  parseAppointmentLocalDateTime,
} from "@/lib/validations/appointment";

export const PATIENT_COMMUNICATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PATIENT_COMMUNICATION_TYPE_LABELS: Record<
  PatientCommunicationTypeValue,
  string
> = {
  PHONE: "Telefon",
  IN_PERSON: "Yüz yüze",
  EMAIL: "E-posta",
  OTHER: "Diğer",
};

export const PATIENT_FOLLOW_UP_STATUS_LABELS: Record<
  PatientFollowUpStatusValue,
  string
> = {
  NOT_REQUIRED: "Takip gerekmiyor",
  PENDING: "Bekliyor",
  WAITING_FOR_RESPONSE: "Geri dönüş bekleniyor",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal edildi",
};

export type PatientCommunicationFormInput = {
  patientId: string;
  type: string;
  contactedAt: string;
  summary: string;
  followUpAt: string;
  followUpStatus: string;
  assignedToUserId: string;
  appointmentId: string;
  treatmentPlanId: string;
  freeTreatmentApplicationId: string;
};

export type PatientCommunicationFieldErrors = Partial<
  Record<keyof PatientCommunicationFormInput | "communicationId", string>
>;

export type PatientCommunicationActionState = {
  message?: string;
  messageType?: "error" | "success";
  fieldErrors?: PatientCommunicationFieldErrors;
};

export type PatientCommunicationWriteData = {
  patientId: string;
  type: PatientCommunicationTypeValue;
  contactedAt: Date | null;
  summary: string | null;
  followUpAt: Date | null;
  followUpStatus: PatientFollowUpStatusValue;
  assignedToUserId: string | null;
  appointmentId: string | null;
  treatmentPlanId: string | null;
  freeTreatmentApplicationId: string | null;
};

export function patientCommunicationInputFromFormData(
  formData: FormData,
): PatientCommunicationFormInput {
  const read = (key: keyof PatientCommunicationFormInput) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };

  return {
    patientId: read("patientId"),
    type: read("type"),
    contactedAt: read("contactedAt"),
    summary: read("summary"),
    followUpAt: read("followUpAt"),
    followUpStatus: read("followUpStatus"),
    assignedToUserId: read("assignedToUserId"),
    appointmentId: read("appointmentId"),
    treatmentPlanId: read("treatmentPlanId"),
    freeTreatmentApplicationId: read("freeTreatmentApplicationId"),
  };
}

function parseOptionalId(value: string): string | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  return PATIENT_COMMUNICATION_ID_PATTERN.test(normalized)
    ? normalized
    : undefined;
}

function parseLocalDateTime(value: string): Date | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  const [date, time, extra] = normalized.split("T");
  if (!date || !time || extra !== undefined) return undefined;
  return parseAppointmentLocalDateTime(date, time) ?? undefined;
}

function isCommunicationType(
  value: string,
): value is PatientCommunicationTypeValue {
  return Object.values(PatientCommunicationType).some((type) => type === value);
}

function isFollowUpStatus(value: string): value is PatientFollowUpStatusValue {
  return Object.values(PatientFollowUpStatus).some(
    (status) => status === value,
  );
}

export function validatePatientCommunicationInput(
  input: PatientCommunicationFormInput,
):
  | { success: true; data: PatientCommunicationWriteData }
  | { success: false; errors: PatientCommunicationFieldErrors } {
  const errors: PatientCommunicationFieldErrors = {};
  const patientId = input.patientId.trim();
  const type = input.type;
  const contactedAt = parseLocalDateTime(input.contactedAt);
  const followUpAt = parseLocalDateTime(input.followUpAt);
  const summary = input.summary.trim();
  const followUpStatus = input.followUpStatus;
  const assignedToUserId = parseOptionalId(input.assignedToUserId);
  const appointmentId = parseOptionalId(input.appointmentId);
  const treatmentPlanId = parseOptionalId(input.treatmentPlanId);
  const freeTreatmentApplicationId = parseOptionalId(
    input.freeTreatmentApplicationId,
  );

  if (!PATIENT_COMMUNICATION_ID_PATTERN.test(patientId)) {
    errors.patientId = "Geçerli bir hasta seçin.";
  }
  if (!isCommunicationType(type)) {
    errors.type = "Geçerli bir iletişim türü seçin.";
  }
  if (contactedAt === undefined) {
    errors.contactedAt = `Geçerli bir iletişim tarihi girin (${APPOINTMENT_TIME_ZONE}).`;
  }
  if (followUpAt === undefined) {
    errors.followUpAt = `Geçerli bir takip tarihi girin (${APPOINTMENT_TIME_ZONE}).`;
  }
  if (summary.length > 1000) {
    errors.summary = "Görüşme özeti en fazla 1000 karakter olabilir.";
  }
  if (contactedAt instanceof Date && !summary) {
    errors.summary = "Gerçekleşen iletişim için kısa bir sonuç yazın.";
  }
  if (!(contactedAt instanceof Date) && !(followUpAt instanceof Date)) {
    errors.contactedAt = "İletişim veya takip tarihi girin.";
  }
  if (!isFollowUpStatus(followUpStatus)) {
    errors.followUpStatus = "Geçerli bir takip durumu seçin.";
  }
  if (
    (followUpStatus === PatientFollowUpStatus.PENDING ||
      followUpStatus === PatientFollowUpStatus.WAITING_FOR_RESPONSE) &&
    !(followUpAt instanceof Date)
  ) {
    errors.followUpAt = "Bekleyen takip için geri dönüş tarihi girin.";
  }
  if (
    followUpStatus === PatientFollowUpStatus.NOT_REQUIRED &&
    followUpAt instanceof Date
  ) {
    errors.followUpAt = "Takip gerekmiyorsa geri dönüş tarihi boş olmalıdır.";
  }
  if (
    contactedAt instanceof Date &&
    followUpAt instanceof Date &&
    followUpAt <= contactedAt
  ) {
    errors.followUpAt =
      "Geri dönüş tarihi iletişim tarihinden sonra olmalıdır.";
  }
  if (assignedToUserId === undefined) {
    errors.assignedToUserId = "Geçerli bir sorumlu seçin.";
  }
  if (appointmentId === undefined) {
    errors.appointmentId = "Geçerli bir randevu seçin.";
  }
  if (treatmentPlanId === undefined) {
    errors.treatmentPlanId = "Geçerli bir tedavi planı seçin.";
  }
  if (freeTreatmentApplicationId === undefined) {
    errors.freeTreatmentApplicationId = "Geçerli bir başvuru seçin.";
  }

  if (
    Object.keys(errors).length > 0 ||
    !isCommunicationType(type) ||
    !isFollowUpStatus(followUpStatus) ||
    contactedAt === undefined ||
    followUpAt === undefined ||
    assignedToUserId === undefined ||
    appointmentId === undefined ||
    treatmentPlanId === undefined ||
    freeTreatmentApplicationId === undefined
  ) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      patientId,
      type,
      contactedAt,
      summary: summary || null,
      followUpAt,
      followUpStatus,
      assignedToUserId,
      appointmentId,
      treatmentPlanId,
      freeTreatmentApplicationId,
    },
  };
}

export function communicationDateTimeInputValue(value: Date | null): string {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APPOINTMENT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const dateTime = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return `${dateTime.year}-${dateTime.month}-${dateTime.day}T${dateTime.hour}:${dateTime.minute}`;
}
