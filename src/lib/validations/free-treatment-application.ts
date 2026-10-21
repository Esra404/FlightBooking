import {
  FreeTreatmentApplicationStatus,
} from "@/generated/prisma/enums";
import type {
  FreeTreatmentApplicationStatus as FreeTreatmentApplicationStatusType,
} from "@/generated/prisma/enums";

export const FREE_TREATMENT_APPLICATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type FreeTreatmentApplicationFormInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  requestDescription: string;
  applicationNotes: string;
  applicationDate: string;
};

export type FreeTreatmentApplicationFieldErrors = Partial<
  Record<
    keyof FreeTreatmentApplicationFormInput |
      "applicationId" |
      "status" |
      "assignedToUserId" |
      "patientId" |
      "doctorId" |
      "assessmentNotes",
    string
  >
>;

export type FreeTreatmentApplicationActionState = {
  message?: string;
  messageType?: "error" | "success";
  fieldErrors?: FreeTreatmentApplicationFieldErrors;
};

export type FreeTreatmentApplicationWriteData = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  requestDescription: string;
  applicationNotes: string | null;
  applicationDate: Date;
};

export type FreeTreatmentApplicationValidationResult =
  | { success: true; data: FreeTreatmentApplicationWriteData }
  | { success: false; errors: FreeTreatmentApplicationFieldErrors };

export function freeTreatmentApplicationInputFromFormData(
  formData: FormData,
): FreeTreatmentApplicationFormInput {
  const read = (key: keyof FreeTreatmentApplicationFormInput) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };

  return {
    firstName: read("firstName"),
    lastName: read("lastName"),
    phone: read("phone"),
    email: read("email"),
    requestDescription: read("requestDescription"),
    applicationNotes: read("applicationNotes"),
    applicationDate: read("applicationDate"),
  };
}

export function validateFreeTreatmentApplicationInput(
  input: FreeTreatmentApplicationFormInput,
): FreeTreatmentApplicationValidationResult {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const phone = input.phone.trim();
  const email = input.email.trim().toLowerCase();
  const requestDescription = input.requestDescription.trim();
  const applicationNotes = input.applicationNotes.trim();
  const errors: FreeTreatmentApplicationFieldErrors = {};

  if (!firstName) errors.firstName = "Ad alanı zorunludur.";
  else if (firstName.length > 100) {
    errors.firstName = "Ad en fazla 100 karakter olabilir.";
  }

  if (!lastName) errors.lastName = "Soyad alanı zorunludur.";
  else if (lastName.length > 100) {
    errors.lastName = "Soyad en fazla 100 karakter olabilir.";
  }

  const digitCount = phone.replace(/\D/g, "").length;
  if (
    phone.length > 32 ||
    !/^\+?[0-9\s().-]{7,24}$/.test(phone) ||
    digitCount < 7 ||
    digitCount > 15
  ) {
    errors.phone = "Geçerli bir telefon numarası girin.";
  }

  if (
    email &&
    (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    errors.email = "Geçerli bir e-posta adresi girin.";
  }

  if (!requestDescription) {
    errors.requestDescription = "Tedavi talebi veya ihtiyaç açıklaması zorunludur.";
  } else if (requestDescription.length > 5000) {
    errors.requestDescription = "Açıklama en fazla 5000 karakter olabilir.";
  }

  if (applicationNotes.length > 10000) {
    errors.applicationNotes = "Başvuru notu en fazla 10000 karakter olabilir.";
  }

  const applicationDate = parseApplicationDate(input.applicationDate);
  if (!applicationDate) {
    errors.applicationDate = "Geçerli bir başvuru tarihi girin.";
  }

  if (Object.keys(errors).length > 0 || !applicationDate) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      firstName,
      lastName,
      phone,
      email: email || null,
      requestDescription,
      applicationNotes: applicationNotes || null,
      applicationDate,
    },
  };
}

export function parseFreeTreatmentApplicationStatus(
  value: string,
): FreeTreatmentApplicationStatusType | null {
  return Object.values(FreeTreatmentApplicationStatus).find(
    (status) => status === value,
  ) ?? null;
}

export function parseApplicationDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date
    : null;
}
