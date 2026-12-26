export type SheetRosterStudent = {
  rowNumber: number;
  studentNumber: string;
  studentName: string;
};

export type DatabaseRosterStudent = {
  id: string;
  studentNumber: string | null;
  name: string;
  /** Structured names let the comparison ignore middle names without dropping given-name words. */
  firstName?: string;
  lastName?: string;
  suffix?: string | null;
};

export type CrossMatchIssue =
  | "missing_number"
  | "missing_name"
  | "duplicate_number"
  | "duplicate_name"
  | "ambiguous_database"
  | "not_found"
  | "name_mismatch"
  | "not_enrolled";

export type ClassRosterComparison = {
  rows: {
    rowNumber: number;
    studentNumber: string;
    sheetName: string;
    databaseId: string | null;
    databaseName: string | null;
    enrolled: boolean;
    issues: CrossMatchIssue[];
  }[];
  missingStudents: DatabaseRosterStudent[];
  /** Sheet rows with no issues: an exact, unique, enrolled identity and matching name. */
  matchedCount: number;
  /** Affected sheet rows counted once, plus enrolled students missing from the sheet. */
  issueCount: number;
};

/** A name mismatch can be reviewed during enrollment. Ambiguous identities must be resolved first. */
export function canEnrollRosterRow(row: ClassRosterComparison["rows"][number]) {
  return Boolean(row.databaseId) && !row.enrolled && row.issues.includes("not_enrolled") &&
    row.issues.every((issue) => issue === "not_enrolled" || issue === "name_mismatch");
}

export function canAdmitRosterRow(row: ClassRosterComparison["rows"][number]) {
  return Boolean(row.studentNumber) && row.issues.includes("not_found") &&
    row.issues.every((issue) => issue === "not_found" || issue === "missing_name");
}

export function rosterReviewSummary(comparison: ClassRosterComparison) {
  const { issueCount, rows, missingStudents } = comparison;
  const attention = missingStudents.length > 0 || rows.some((row) => row.issues.some((issue) => issue !== "name_mismatch"));
  return {
    issueCount,
    issueRows: rows.length - comparison.matchedCount,
    missingStudents: missingStudents.length,
    nameDifferences: rows.filter((row) => row.issues.includes("name_mismatch")).length,
    severity: !issueCount ? null : attention ? "attention" as const : "warning" as const,
  };
}

const cleanPart = (value: string | null | undefined) => value?.trim().replace(/\s+/gu, " ") ?? "";

export function formatRosterSurname(student: { lastName: string; suffix?: string | null }) {
  const surname = cleanPart(student.lastName);
  const suffix = cleanPart(student.suffix);
  const suffixAlreadyPresent = suffix && suffixKey(surname.split(/[\s,]+/u).at(-1) ?? "") === suffixKey(suffix);
  return [surname, suffix && !/^n\/a$/iu.test(suffix) && !suffixAlreadyPresent ? suffix : ""].filter(Boolean).join(" ");
}

/** Match INPUT's surname-first layout while retaining the saved suffix for display. */
export function formatClassRosterName(student: { firstName: string; middleName?: string | null; lastName: string; suffix?: string | null }) {
  const lastName = formatRosterSurname(student);
  const givenNames = [cleanPart(student.firstName), cleanPart(student.middleName)].filter(Boolean).join(" ");
  return [lastName, givenNames].filter(Boolean).join(", ");
}

function normalizedName(name: string) {
  return name.normalize("NFC").trim().replace(/\s+/gu, " ").replace(/\s*,\s*/gu, ", ").toLowerCase();
}

const recognizedSuffixes = new Set(["jr", "junior", "sr", "senior", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]);
const suffixKey = (value: string) => value.toLowerCase().replace(/\./gu, "");

function surnameWithoutSuffix(value: string) {
  const match = /^(.*?)[\s,]+([^\s,]+)$/u.exec(value);
  return match && recognizedSuffixes.has(suffixKey(match[2])) ? match[1].trim() : value;
}

function matchesGivenNames(value: string, firstName: string) {
  // Keep every saved given-name word; only subsequent middle-name/suffix text is optional.
  return value === firstName || value.startsWith(firstName) && /^[\s,]/u.test(value.slice(firstName.length));
}

function matchesStudentName(sheetName: string, student: DatabaseRosterStudent) {
  if (student.firstName === undefined && student.lastName === undefined) {
    return normalizedName(sheetName) === normalizedName(student.name);
  }
  if (student.firstName === undefined || student.lastName === undefined) return false;
  const firstName = normalizedName(student.firstName);
  const lastName = normalizedName(student.lastName);
  if (!firstName || !lastName) return false;
  const name = normalizedName(sheetName);
  const separator = name.indexOf(",");
  if (separator === -1) return false;
  const sheetSurname = name.slice(0, separator).trim();
  // The structured surname stays authoritative: never discard one of its words.
  if (sheetSurname !== lastName && surnameWithoutSuffix(sheetSurname) !== lastName) return false;
  const givenNames = name.slice(separator + 1).trim();
  if (matchesGivenNames(givenNames, firstName)) return true;
  // Some INPUT sheets place the suffix between surname and given names: Santos, Jr., Juan.
  const leadingSuffix = /^([^\s,]+)[\s,]+(.+)$/u.exec(givenNames);
  return Boolean(leadingSuffix && recognizedSuffixes.has(suffixKey(leadingSuffix[1])) && matchesGivenNames(leadingSuffix[2], firstName));
}

function compareText(first: string, second: string) {
  return first < second ? -1 : first > second ? 1 : 0;
}

/**
 * Compare a sheet snapshot with saved students; never infer identity from a name.
 * Keep sheet order, copy missing records, and leave all supplied arrays untouched.
 */
export function compareClassRoster(
  sheetStudents: readonly SheetRosterStudent[],
  databaseStudents: readonly DatabaseRosterStudent[],
  enrolledStudentIds: readonly string[],
): ClassRosterComparison {
  const studentsById = new Map<string, DatabaseRosterStudent>();
  const studentsByNumber = new Map<string, DatabaseRosterStudent[]>();
  for (const student of databaseStudents) {
    // Joins can repeat a student. Only distinct saved identities cause ambiguity.
    if (studentsById.has(student.id)) continue;
    studentsById.set(student.id, student);
    const number = student.studentNumber?.trim();
    if (number) {
      const matches = studentsByNumber.get(number) ?? [];
      matches.push(student);
      studentsByNumber.set(number, matches);
    }
  }

  const enrolledIds = new Set(enrolledStudentIds);
  const numberCounts = new Map<string, number>();
  const nameCounts = new Map<string, number>();
  const preparedRows = sheetStudents.map((student) => {
    const number = student.studentNumber.trim();
    const name = student.studentName.trim();
    const nameKey = normalizedName(name);
    if (number) numberCounts.set(number, (numberCounts.get(number) ?? 0) + 1);
    if (nameKey) nameCounts.set(nameKey, (nameCounts.get(nameKey) ?? 0) + 1);
    return { rowNumber: student.rowNumber, number, name, nameKey };
  });

  const rows = preparedRows.map(({ rowNumber, number, name, nameKey }) => {
    const issues: CrossMatchIssue[] = [];
    if (!number) issues.push("missing_number");
    if (!nameKey) issues.push("missing_name");
    if (number && (numberCounts.get(number) ?? 0) > 1) issues.push("duplicate_number");
    if (nameKey && (nameCounts.get(nameKey) ?? 0) > 1) issues.push("duplicate_name");

    const matches = number ? studentsByNumber.get(number) ?? [] : [];
    const student = matches.length === 1 ? matches[0] : null;
    if (matches.length > 1) issues.push("ambiguous_database");
    else if (number && matches.length === 0) issues.push("not_found");
    const enrolled = student !== null && enrolledIds.has(student.id);
    if (student) {
      if (nameKey && !matchesStudentName(name, student)) issues.push("name_mismatch");
      if (!enrolled) issues.push("not_enrolled");
    }

    return {
      rowNumber,
      studentNumber: number,
      sheetName: name,
      databaseId: student?.id ?? null,
      databaseName: student?.name ?? null,
      enrolled,
      issues,
    };
  });

  const missingStudents = [...studentsById.values()]
    .filter((student) => enrolledIds.has(student.id) &&
      (!student.studentNumber?.trim() || !numberCounts.has(student.studentNumber.trim())))
    .sort((first, second) => compareText(normalizedName(first.name), normalizedName(second.name)) ||
      compareText(first.id, second.id))
    .map(({ id, studentNumber, name }) => ({ id, studentNumber, name }));

  const matchedCount = rows.filter((row) => row.issues.length === 0).length;
  return {
    rows,
    missingStudents,
    matchedCount,
    // Count affected records once even when one sheet row has several problems.
    issueCount: rows.length - matchedCount + missingStudents.length,
  };
}
