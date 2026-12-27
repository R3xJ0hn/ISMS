import { formatAcademicLevel } from "@/lib/academic-levels";
import { academicSelection, getClassCalendar } from "@/lib/academics/calendar";
import { addressSelect, latestApplication } from "@/lib/admission/records";
import { formatClassRosterName } from "@/lib/classes/roster-cross-match";
import { getStudentClassGrades } from "@/lib/classes/student-grades";
import { createGradePdf, type ReportSubject } from "@/lib/classes/grade-pdf";
import { getCurrentStudent, studentClassMembershipWhere } from "@/lib/portal/student";
import { prisma } from "@/lib/prisma";
import { schoolBrand } from "@/lib/public/site";
import { getPublicSiteSettings } from "@/lib/site-settings/service";
import { formatAddress, formatDate } from "@/lib/utils";

const branch = { select: { id: true, title: true, phone: true, address: { select: addressSelect } } };
const program = { select: { id: true, label: true } };
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

function unavailable(status: number) {
  return new Response(null, { status, headers });
}

// One PNG for the full-page watermark and the smaller header logo.
async function schoolLogo(url: string) {
  if (!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/v\d+\/[\w./-]+$/.test(url)) return;
  try {
    const response = await fetch(url.replace("/upload/", "/upload/c_limit,w_720,h_720,f_png/"), {
      signal: AbortSignal.timeout(4000), redirect: "error", cache: "force-cache",
    });
    if (response.ok && response.headers.get("content-type")?.startsWith("image/png")) {
      return Buffer.from(await response.arrayBuffer());
    }
  } catch { /* The school name is still printed if the image host is offline. */ }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const { student, grades } = await getStudentClassGrades({
    schoolYear: params.get("schoolYear") ?? "",
    term: params.get("term") ?? "",
    classId: params.get("classId") ?? "",
  });
  if (!student || !grades.length) return unavailable(404);

  const settings = await getPublicSiteSettings();
  const brand = schoolBrand(settings);
  const [results, logo] = await Promise.all([
    Promise.all(grades.map(row => row.result)),
    schoolLogo(brand.logoUrl),
  ]);

  // Earlier sheets can finish well before the others. Check the student and every
  // class again before including personal details or releasing a final equivalent.
  const current = await getCurrentStudent();
  if (!current || current.id !== student.id || current.studentNumber !== student.studentNumber) return unavailable(409);
  const profile = await prisma.student.findUnique({
    where: { id: current.id },
    select: {
      email: true, phone: true, gender: true, birthDate: true, address: { select: addressSelect },
      applications: {
        ...latestApplication,
        where: { applicationStatus: { notIn: ["draft", "rejected"] } },
        select: { branch, program },
      },
      classes: {
        where: {
          classId: { in: grades.map(row => BigInt(row.classId)) },
          class: studentClassMembershipWhere(current.id),
        },
        select: { class: { select: {
          id: true, branch, program, yearLevel: true, schoolYear: true, ...academicSelection,
        } } },
      },
    },
  });
  if (!profile) return unavailable(409);
  const classes = new Map(profile.classes.map(({ class: row }) => [String(row.id), row]));
  const admission = profile.applications[0];
  const subjects: ReportSubject[] = [];
  for (const grade of results) {
    if (!grade) return unavailable(409);
    const row = classes.get(grade.classId);
    if (!row || row.schoolYear !== grade.schoolYear || String(row.academicTermId) !== grade.calendar.termId) {
      return unavailable(409);
    }
    const campus = row.branch ?? admission?.branch;
    const course = row.program ?? admission?.program;
    const calendar = getClassCalendar(row);
    const visible = calendar.periods.length > 0 && calendar.periods.every(p => p.visible)
      && grade.calendar.periods.every(p => p.visible);
    subjects.push({
      campusKey: `${campus?.id ?? ""}/${course?.id ?? ""}`,
      branch: campus?.title ?? "Branch not assigned",
      address: formatAddress(campus?.address ?? null) || settings.contactAddress,
      phone: campus?.phone?.trim() || settings.contactPhone,
      program: course?.label ?? "Program not assigned",
      schoolYear: row.schoolYear, yearLevel: formatAcademicLevel(row.yearLevel),
      termId: calendar.termId, term: calendar.name, position: calendar.position,
      code: grade.code, title: grade.subject, units: grade.units, instructor: grade.instructorName,
      equivalent: !visible ? "Hidden"
        : grade.gradeStatus === "Grades pending" ? "Pending"
        : grade.availability === "available" ? grade.remarks || "Pending" : "Unavailable",
    });
  }

  const pdf = await createGradePdf({
    school: brand.fullName, logo, subjects,
    student: {
      name: formatClassRosterName(current), number: current.studentNumber,
      gender: profile.gender, birthDate: formatDate(profile.birthDate),
      address: formatAddress(profile.address), phone: profile.phone, email: profile.email,
    },
  });
  return new Response(new Uint8Array(pdf), {
    headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="My-grades.pdf"' },
  });
}
