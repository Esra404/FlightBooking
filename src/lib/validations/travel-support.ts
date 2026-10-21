import {
  TravelSupportStatus,
  TravelSupportTaskStatus,
} from "@/generated/prisma/enums";
import type {
  TravelSupportStatus as TravelSupportStatusType,
  TravelSupportTaskStatus as TravelSupportTaskStatusType,
} from "@/generated/prisma/enums";

export const TRAVEL_SUPPORT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TravelSupportFormInput = {
  patientId: string;
  appointmentId: string;
  treatmentPlanId: string;
  assignedToUserId: string;
  travelStartDate: string;
  travelEndDate: string;
  originCountry: string;
  originCity: string;
  preferredLanguage: string;
  status: string;
  transferStatus: string;
  arrivalTransferInfo: string;
  departureTransferInfo: string;
  accommodationStatus: string;
  accommodationNotes: string;
  organizationNotes: string;
};

export type TravelSupportFieldErrors = Partial<
  Record<keyof TravelSupportFormInput, string>
>;

export type TravelSupportActionState = {
  message?: string;
  messageType?: "error" | "success";
  fieldErrors?: TravelSupportFieldErrors;
};

export type TravelSupportWriteData = {
  patientId: string;
  appointmentId: string | null;
  treatmentPlanId: string | null;
  assignedToUserId: string | null;
  travelStartDate: Date | null;
  travelEndDate: Date | null;
  originCountry: string | null;
  originCity: string | null;
  preferredLanguage: string | null;
  status: TravelSupportStatusType;
  transferStatus: TravelSupportTaskStatusType;
  arrivalTransferInfo: string | null;
  departureTransferInfo: string | null;
  accommodationStatus: TravelSupportTaskStatusType;
  accommodationNotes: string | null;
  organizationNotes: string | null;
};

export type TravelSupportValidationResult =
  | { success: true; data: TravelSupportWriteData }
  | { success: false; errors: TravelSupportFieldErrors };

export function travelSupportInputFromFormData(
  formData: FormData,
): TravelSupportFormInput {
  const read = (key: keyof TravelSupportFormInput) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };

  return {
    patientId: read("patientId"),
    appointmentId: read("appointmentId"),
    treatmentPlanId: read("treatmentPlanId"),
    assignedToUserId: read("assignedToUserId"),
    travelStartDate: read("travelStartDate"),
    travelEndDate: read("travelEndDate"),
    originCountry: read("originCountry"),
    originCity: read("originCity"),
    preferredLanguage: read("preferredLanguage"),
    status: read("status"),
    transferStatus: read("transferStatus"),
    arrivalTransferInfo: read("arrivalTransferInfo"),
    departureTransferInfo: read("departureTransferInfo"),
    accommodationStatus: read("accommodationStatus"),
    accommodationNotes: read("accommodationNotes"),
    organizationNotes: read("organizationNotes"),
  };
}

function parseOptionalId(value: string): string | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  return TRAVEL_SUPPORT_ID_PATTERN.test(normalized) ? normalized : undefined;
}

function parseDate(value: string): Date | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return undefined;

  const date = new Date(`${normalized}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === normalized
    ? date
    : undefined;
}

export function parseTravelSupportStatus(
  value: string,
): TravelSupportStatusType | null {
  return Object.values(TravelSupportStatus).find((status) => status === value) ?? null;
}

export function parseTravelSupportTaskStatus(
  value: string,
): TravelSupportTaskStatusType | null {
  return Object.values(TravelSupportTaskStatus).find((status) => status === value) ?? null;
}

function optionalText(
  value: string,
  maxLength: number,
  field: keyof TravelSupportFormInput,
  errors: TravelSupportFieldErrors,
): string | null {
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    errors[field] = `Bu alan en fazla ${maxLength} karakter olabilir.`;
  }
  return normalized || null;
}

export function validateTravelSupportInput(
  input: TravelSupportFormInput,
): TravelSupportValidationResult {
  const errors: TravelSupportFieldErrors = {};
  const patientId = input.patientId.trim();
  const appointmentId = parseOptionalId(input.appointmentId);
  const treatmentPlanId = parseOptionalId(input.treatmentPlanId);
  const assignedToUserId = parseOptionalId(input.assignedToUserId);
  const travelStartDate = parseDate(input.travelStartDate);
  const travelEndDate = parseDate(input.travelEndDate);
  const status = parseTravelSupportStatus(input.status);
  const transferStatus = parseTravelSupportTaskStatus(input.transferStatus);
  const accommodationStatus = parseTravelSupportTaskStatus(input.accommodationStatus);

  if (!TRAVEL_SUPPORT_ID_PATTERN.test(patientId)) {
    errors.patientId = "Geçerli bir hasta seçin.";
  }
  if (appointmentId === undefined) errors.appointmentId = "Geçerli bir randevu seçin.";
  if (treatmentPlanId === undefined) errors.treatmentPlanId = "Geçerli bir tedavi planı seçin.";
  if (assignedToUserId === undefined) errors.assignedToUserId = "Geçerli bir sorumlu seçin.";

  if (travelStartDate === undefined) {
    errors.travelStartDate = "Geçerli bir seyahat başlangıç tarihi girin.";
  }
  if (travelEndDate === undefined) {
    errors.travelEndDate = "Geçerli bir seyahat bitiş tarihi girin.";
  }
  if ((travelStartDate === null) !== (travelEndDate === null)) {
    errors.travelStartDate ??= "Başlangıç ve bitiş tarihlerini birlikte girin.";
    errors.travelEndDate ??= "Başlangıç ve bitiş tarihlerini birlikte girin.";
  } else if (
    travelStartDate instanceof Date &&
    travelEndDate instanceof Date &&
    travelStartDate > travelEndDate
  ) {
    errors.travelEndDate = "Bitiş tarihi başlangıç tarihinden önce olamaz.";
  }

  if (!status) errors.status = "Geçerli bir organizasyon durumu seçin.";
  if (!transferStatus) errors.transferStatus = "Geçerli bir transfer durumu seçin.";
  if (!accommodationStatus) {
    errors.accommodationStatus = "Geçerli bir konaklama durumu seçin.";
  }

  const originCountry = optionalText(input.originCountry, 100, "originCountry", errors);
  const originCity = optionalText(input.originCity, 100, "originCity", errors);
  const preferredLanguage = optionalText(
    input.preferredLanguage,
    80,
    "preferredLanguage",
    errors,
  );
  const arrivalTransferInfo = optionalText(
    input.arrivalTransferInfo,
    2000,
    "arrivalTransferInfo",
    errors,
  );
  const departureTransferInfo = optionalText(
    input.departureTransferInfo,
    2000,
    "departureTransferInfo",
    errors,
  );
  const accommodationNotes = optionalText(
    input.accommodationNotes,
    2000,
    "accommodationNotes",
    errors,
  );
  const organizationNotes = optionalText(
    input.organizationNotes,
    5000,
    "organizationNotes",
    errors,
  );

  if (
    Object.keys(errors).length > 0 ||
    !status ||
    !transferStatus ||
    !accommodationStatus ||
    travelStartDate === undefined ||
    travelEndDate === undefined ||
    appointmentId === undefined ||
    treatmentPlanId === undefined ||
    assignedToUserId === undefined
  ) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      patientId,
      appointmentId,
      treatmentPlanId,
      assignedToUserId,
      travelStartDate,
      travelEndDate,
      originCountry,
      originCity,
      preferredLanguage,
      status,
      transferStatus,
      arrivalTransferInfo,
      departureTransferInfo,
      accommodationStatus,
      accommodationNotes,
      organizationNotes,
    },
  };
}
