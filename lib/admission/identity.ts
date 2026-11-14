import type { Prisma } from "@/lib/generated/prisma/client";
import type { AdmissionIdentityInput } from "@/lib/types/admission";
import {
  literalInsensitiveEquality,
  normalizeName,
  parseDateRange,
  sanitizeInputText,
} from "@/lib/utils";

/** Bulk admissions save these three identity fields before the rest of the profile. */
export function normalizeAdmissionIdentity(
  input: AdmissionIdentityInput | null | undefined,
) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const firstName = normalizeName(sanitizeInputText(input.firstName));
  const lastName = normalizeName(sanitizeInputText(input.lastName));
  const birthDate = sanitizeInputText(input.birthDate);
  if (
    !firstName ||
    !lastName ||
    firstName.length > 150 ||
    lastName.length > 150 ||
    !parseDateRange(birthDate)
  )
    return null;
  return { firstName, lastName, birthDate };
}

export function admissionIdentityWhere(
  input: AdmissionIdentityInput | null | undefined,
): Prisma.StudentWhereInput | null {
  const identity = normalizeAdmissionIdentity(input);
  if (!identity) return null;
  const range = parseDateRange(identity.birthDate)!;
  return {
    firstName: literalInsensitiveEquality(identity.firstName),
    lastName: literalInsensitiveEquality(identity.lastName),
    birthDate: { gte: range.start, lt: range.end },
  };
}

export class AdmissionAlreadyExistsError extends Error {
  constructor() {
    super(
      "It looks like you already have an admission or student record. Confirm your saved email to recover your admission details or account access.",
    );
    this.name = "AdmissionAlreadyExistsError";
  }
}
