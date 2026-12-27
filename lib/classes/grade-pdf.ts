import { existsSync } from "node:fs";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";
import PDFDocument from "pdfkit";
import { GRADE_SCALE } from "../grade-equivalence";

export type ReportSubject = {
  campusKey: string;
  branch: string;
  address: string;
  phone: string;
  program: string;
  schoolYear: string;
  yearLevel: string;
  termId: string;
  term: string;
  position: number;
  code: string | null;
  title: string;
  units: string | null;
  instructor: string;
  equivalent: string;
};

export type GradePdfInput = {
  school: string;
  logo?: Buffer;
  student: {
    name: string;
    number: string | null;
    gender: string | null;
    birthDate: string;
    address: string;
    phone: string | null;
    email: string | null;
  };
  subjects: ReportSubject[];
};

// The evaluation sheet is printed on 8.5 × 13 inch paper. All distances are points.
const margin = 36;
const width = 612 - margin * 2;
const columns = [72, 226, 34, 148, 60];
const rowSize = 9.5;
const termSpacing = 10;
const columnHeaderHeight = 18;
const legendRowHeight = 10;
const legendHeight = GRADE_SCALE.length * legendRowHeight;
const legendGap = 12;
const legendHeadingHeight = 12;
const noteGap = 8;
const tableBottom = 936 - margin - legendGap - legendHeadingHeight - legendHeight - noteGap - 30;
const watermarkSize = 360;

// Use a complete Calibri family from the server without publishing font files as web assets.
const calibri = [
  process.env.CALIBRI_FONT_DIR,
  join(process.cwd(), "private/fonts"),
  process.env.WINDIR && join(process.env.WINDIR, "Fonts"),
].find(dir => dir && existsSync(join(dir, "calibri.ttf")) && existsSync(join(dir, "calibrib.ttf")));
const regular = calibri ? join(calibri, "calibri.ttf")
  : join(process.cwd(), "node_modules/@fontsource/roboto-condensed/files/roboto-condensed-latin-400-normal.woff");
const bold = calibri ? join(calibri, "calibrib.ttf")
  : join(process.cwd(), "node_modules/@fontsource/roboto-condensed/files/roboto-condensed-latin-700-normal.woff");

function clean(text: string | null) {
  return text?.replace(/\s+/g, " ").trim() || "—";
}

type Align = "center" | "left" | "right";

export async function createGradePdf({ school, logo, student, subjects }: GradePdfInput) {
  const doc = new PDFDocument({
    size: [612, 936], margin: 0, autoFirstPage: false, bufferPages: true, font: regular,
    info: { Title: "Student grade evaluation", Author: school },
  });
  const output = buffer(doc);
  // PDFKit reuses a single embedded image for repeated references to a data URL.
  const schoolLogo = logo?.length ? "data:image/png;base64," + logo.toString("base64") : null;
  const font = (size: number, strong = false) => doc.font(strong ? bold : regular).fontSize(size);
  const line = (x: number, y: number, end: number, bottom = y) =>
    doc.moveTo(x, y).lineTo(end, bottom).stroke();
  function text(value: string, x: number, y: number, w: number, align: Align = "left", maxHeight = 80) {
    doc.text(value, x, y, { width: w, align, height: maxHeight, ellipsis: true });
  }

  function startPage(course: ReportSubject) {
    doc.addPage();
    doc.lineWidth(0.5);
    let y = margin;
    if (schoolLogo) {
      doc.save();
      try {
        doc.image(schoolLogo, margin, y, { fit: [55, 55], align: "center", valign: "center" });
        doc.opacity(0.1).image(schoolLogo,
          (doc.page.width - watermarkSize) / 2, (doc.page.height - watermarkSize) / 2,
          { fit: [watermarkSize, watermarkSize], align: "center", valign: "center" },
        );
      } catch {
        // Keep the report available if the school's image is malformed.
      } finally {
        doc.restore();
      }
    }
    function heading(value: string, size: number, strong: boolean, inset = 60) {
      const w = width - inset * 2;
      font(size, strong);
      text(value, margin + inset, y, w, "center", 52);
      y += Math.min(52, doc.heightOfString(value, { width: w })) + 1;
    }
    heading(clean(school).toUpperCase(), 16, true);
    heading(course.branch.toUpperCase(), 11, true);
    if (course.address) heading(clean(course.address), 9, false);
    if (course.phone) heading("Contact No. " + clean(course.phone), 9, false);
    y = Math.max(y, margin + 55) + 7;
    heading(clean(course.program).toUpperCase(), 12, true, 0);
    y += 11;

    function field(label: string, value: string | null, x: number, fieldWidth: number) {
      font(9, true);
      text(label, x, y, 78);
      font(10);
      const h = Math.min(48, doc.heightOfString(clean(value), { width: fieldWidth - 82 }));
      text(clean(value), x + 80, y - 1, fieldWidth - 82, "left", 48);
      line(x + 78, y + h, x + fieldWidth);
      return h;
    }
    function pair(left: string, first: string | null, right: string, second: string | null) {
      y += Math.max(field(left, first, margin, 302), field(right, second, margin + 319, 221)) + 5;
    }
    pair("STUDENT’S NAME", student.name, "STUDENT NUMBER", student.number);
    pair("GENDER", student.gender, "CONTACT NO.", student.phone);
    pair("ADDRESS", student.address, "EMAIL ADDRESS", student.email);
    return y + field("BIRTHDATE", student.birthDate, margin, 302) + 5;
  }

  function drawRow(values: string[], y: number, height: number, header = false) {
    if (header) doc.rect(margin, y, width, height).fill("#dedede").fillColor("black");
    let x = margin;
    values.forEach((value, i) => {
      const w = columns[i] - 8;
      font(header ? 9 : rowSize, header || i === 4);
      const h = Math.min(height - 3, doc.heightOfString(value, { width: w }));
      text(value, x + 4, y + (height - h) / 2, w, !header && (i === 1 || i === 3) ? "left" : "center", height - 2);
      line(x, y, x, y + height);
      x += columns[i];
    });
    line(x, y, x, y + height);
    if (header) line(margin, y, x);
    line(margin, y + height, x);
  }

  function evaluation(tableEnd: number) {
    const rangeX = margin + 38;
    const descriptionX = rangeX + 62;
    const right = descriptionX + 68;
    const y = tableEnd + legendGap + legendHeadingHeight;
    font(9, true);
    text("Grading System", margin, tableEnd + legendGap, right - margin);
    doc.save().lineWidth(0.4);
    doc.rect(margin, y, right - margin, legendHeight).stroke();
    for (const x of [rangeX, descriptionX]) line(x, y, x, y + legendHeight);
    GRADE_SCALE.forEach(({ equivalent, range, description }, i) => {
      const top = y + i * legendRowHeight;
      if (i) line(margin, top, description || equivalent === "INC" ? right : descriptionX);
      font(8);
      const baseline = top + (legendRowHeight - doc.currentLineHeight()) / 2;
      text(equivalent, margin, baseline, rangeX - margin, "center");
      text(range, rangeX, baseline, descriptionX - rangeX, "center");
      if (description) {
        let span = 1;
        while (GRADE_SCALE[i + span]?.description === null && GRADE_SCALE[i + span].equivalent !== "INC") span++;
        font(8, true);
        text(description, descriptionX, baseline + (span - 1) * legendRowHeight / 2, right - descriptionX, "center");
      }
    });
    doc.restore();
    font(10, true);
    for (const [i, label] of ["EVALUATED BY", "DATE"].entries()) {
      const top = y + 25 + i * 32;
      text(label, margin + 263, top, 78);
      line(margin + 340, top + 11, margin + width);
    }
    font(9);
    const note = "Note: This document contains a preliminary evaluation and is intended for reference purposes only.\n" +
      "It is not an official record and may be subject to revisions or approval by the authorized academic office.";
    text(note, margin, y + legendHeight + noteGap, width);
  }

  const sorted = [...subjects].sort((a, b) =>
    a.schoolYear.localeCompare(b.schoolYear) || a.position - b.position || a.title.localeCompare(b.title));
  for (const course of Map.groupBy(sorted, row => row.campusKey).values()) {
    let y = startPage(course[0]);
    const terms = Map.groupBy(course, row => JSON.stringify([row.schoolYear, row.yearLevel, row.termId]));
    for (const group of terms.values()) {
      const { yearLevel, term, schoolYear } = group[0];
      const heading = clean(yearLevel + " — " + term).toUpperCase();
      const headingHeight = Math.min(50, font(11, true).heightOfString(heading, { width: width - 104 }));
      const headerHeight = termSpacing + headingHeight + columnHeaderHeight;
      for (const [index, row] of group.entries()) {
        const values = [row.code, row.title, row.units, row.instructor, row.equivalent].map(clean);
        const height = 3 + Math.min(80, Math.max(...values.map((value, i) =>
          font(rowSize, i === 4).heightOfString(value, { width: columns[i] - 8 }))));
        // Keep the term heading, column labels and first subject together on every page.
        const overflow = y + (index === 0 ? headerHeight : 0) + height > tableBottom;
        if (overflow) {
          evaluation(y);
          y = startPage(row);
        }
        if (index === 0 || overflow) {
          y += termSpacing;
          font(11, true);
          text(heading, margin, y, width - 104, "left", 50);
          font(10);
          text("S.Y. " + schoolYear, margin + width - 102, y, 102, "right");
          y += headingHeight;
          drawRow(["SUBJECT CODE", "SUBJECT TITLE", "UNIT", "INSTRUCTOR", "GRADE"], y, columnHeaderHeight, true);
          y += columnHeaderHeight;
        }
        drawRow(values, y, height);
        y += height;
      }
    }
    evaluation(y);
  }
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    font(8);
    text(`Page ${i + 1} of ${count}`, margin, 909, width, "right");
  }
  doc.end();
  return output;
}
