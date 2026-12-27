import { notFound } from "next/navigation";
import { PortalFormPage } from "@/components/portal/page-header";
import { requireGradeStaff } from "@/lib/auth";
import { archiveWithGrades, archivedRecord, resolveArchive } from "@/lib/classes/archived-grades";
import { prisma } from "@/lib/prisma";
import { parseRecordId, formatDateTime } from "@/lib/utils";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";

export default async function ArchiveVersionPage({ params }: { params: Promise<{ classId: string; version: string }> }) {
  await requireGradeStaff();
  const input = await params;
  const id = parseRecordId(input.classId);
  if (!id || !/^[1-9]\d{0,8}$/.test(input.version)) notFound();
  const version = Number(input.version);
  const record = await prisma.class.findFirst({
    where: { id, teacher: visibleClassTeacherWhere },
    select: { classCode: true, subjectName: true, archives: archiveWithGrades(undefined, version) },
  });
  if (!record) notFound();
  const archive = resolveArchive(record.archives, version);
  if (!archive) notFound();
  const rows = archive.grades.map(archivedRecord).sort((a,b) => a.studentName.localeCompare(b.studentName));
  const periods = [...new Map(archive.grades.flatMap(g => g.periods.map(p => [p.gradingPeriod.key,p] as const))).values()].sort((a,b) => a.position-b.position);
  return <PortalFormPage label="Grade archive" title={record.classCode + " · " + record.subjectName}
      description={`Version ${archive.version} · ${archive.isCurrent ? "Official" : "Previous"} · ${formatDateTime(archive.lockedAt)}`}
      backHref={`/portal/classes/${id}`} backLabel="Back to class">
    <div role="region" aria-label="Archived grades" tabIndex={0}
      className="max-h-[calc(100dvh-8rem)] overflow-auto rounded-xl border bg-card">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="sticky top-0 z-10 bg-muted text-xs shadow-xs"><tr>{["Student number","Student","Equivalent",...periods.map(p=>p.periodName),"Average","Notes"].map((h,i)=><th key={i} scope="col" className="whitespace-nowrap p-3">{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.studentId} className="border-t">
          {[r.studentNumber,r.studentName,r.remarks,...periods.map(p=>r.periodGrades[p.gradingPeriod.key]),r.average,r.note].map((v,i)=><td key={i} className={i === 2 ? "p-3 font-semibold text-violet-800" : "p-3"}>{v ?? "—"}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </PortalFormPage>;
}
