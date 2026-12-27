
/**
 * STUDENT GRADES GOOGLE SHEETS API
 *
 * Supported actions:
 * 1. student (optional gradesOnly skips activity worksheets)
 * 2. all_students
 * 3. all_classworks
 * 4. class_roster (INPUT identities only; REPORT is not required)
 *
 * Required sheets:
 * INPUT, REPORT, plus the worksheet names sent in the database calendar.
 *
 * INPUT!G7 = View Records in Web Portal
 * INPUT!G8 = View Excluded Columns in Web Portal
 *
 * Activity names containing ` are excludable.
 */

const CONFIG = {
  input: {
    studentStartRow: 11,
    subjectCode: "C8",
    subjectTitle: "C3",
    instructorName: "C4",
    viewRecords: "G7",
    viewExcluded: "G8"
  },

  report: {
    startRow: 6
  }
};

// =====================================
// UTILITIES
// =====================================

function json(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function clean(value) {
  return String(value ?? "").trim();
}

function normalize(value) {
  return clean(value)
    .toUpperCase()
    .replace(/\s+/g, " ");
}

// Only errors created here can supply response codes. Native/provider error.code
// values and exception text are never trusted or returned to portal users.
const requestErrors = new WeakMap();
const responseErrorCodes = new Set([
  "SPREADSHEET_ACCESS_DENIED", "SPREADSHEET_OPEN_FAILED",
  "DUPLICATE_STUDENT_NUMBER_INPUT", "DUPLICATE_STUDENT_NAME_INPUT",
  "DUPLICATE_STUDENT_NAME_REPORT", "INCOMPLETE_STUDENT_INPUT", "STUDENT_MISSING_REPORT",
  "STUDENT_NUMBER_REQUIRED", "STUDENT_NUMBER_NOT_FOUND",
  "STUDENT_REPORT_NOT_FOUND", "STUDENT_RECORD_AMBIGUOUS"
]);

function requestError(code, studentCode = code) {
  const error = new Error("Spreadsheet request could not be completed");
  requestErrors.set(error, { code, studentCode });
  return error;
}

function studentRequestError(code) {
  return requestError(code);
}

function openSpreadsheet(spreadsheetId) {
  try {
    return SpreadsheetApp.openById(spreadsheetId);
  } catch (error) {
    const message = error && typeof error.message === "string" ? error.message.trim() : "";
    // Missing/deleted and service failures are ambiguous; only explicit document
    // permission denials should prompt changing spreadsheet sharing.
    const permissionDenied = message === "Wala kang pahintulot na i-access ang hiniling na dokumento." ||
      /^(?:Exception:\s*)?You do not have permission to access (?:the requested document|this document|this spreadsheet|the document)\.?$/i.test(message);
    throw requestError(permissionDenied ? "SPREADSHEET_ACCESS_DENIED" : "SPREADSHEET_OPEN_FAILED");
  }
}

function toValue(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "number") {
    return value;
  }

  const text = clean(value);
  if (!text) return null;

  const num = Number(text.replace(/,/g, ""));

  return Number.isFinite(num) ? num : text;
}

function toBoolean(value) {
  const text = clean(value).toLowerCase();

  return value === true ||
    text === "true" ||
    text === "1";
}

function readRows(sheet, row, col, height, width) {
  return sheet
    .getRange(row, col, height, width)
    .getDisplayValues();
}

// =====================================
// SPREADSHEET SETTINGS
// =====================================

// Execution-local only: no cross-request caching of grades or access settings.
const inputMetadata = new WeakMap();
function getInputMetadata(input) {
  if (!inputMetadata.has(input)) {
    const range = input.getRange(3, 3, 6, 5); // C3:G8
    inputMetadata.set(input, { values: range.getValues(), display: range.getDisplayValues() });
  }
  return inputMetadata.get(input);
}

function getSettings(input, rosterOnly = false) {
  // Roster comparisons need only access switches, never subject or grading metadata.
  if (rosterOnly) return {
    view_records_in_web_portal: toBoolean(input.getRange(CONFIG.input.viewRecords).getValue()),
    view_excluded_columns_in_web_portal: toBoolean(input.getRange(CONFIG.input.viewExcluded).getValue())
  };
  const { values } = getInputMetadata(input);
  return {
    view_records_in_web_portal: toBoolean(values[4][4]),
    view_excluded_columns_in_web_portal: toBoolean(values[5][4])
  };
}

function getSubject(input) {
  const { display } = getInputMetadata(input);
  return {
    subject_code: clean(display[5][0]),
    subject_title: clean(display[0][0]),
    instructor_name: clean(display[1][0])
  };
}

// =====================================
// STUDENT DIRECTORY
// INPUT:
// B = Student Name
// F = Student Number
// H = Note
// =====================================

function getStudents(input) {
  const start = CONFIG.input.studentStartRow;
  const lastRow = input.getLastRow();

  if (lastRow < start) return [];

  const rows = readRows(
    input,
    start,
    1,
    lastRow - start + 1,
    8
  );

  return rows
    .filter(row => clean(row[1]) || clean(row[5]))
    .map(row => ({
      student_num: clean(row[5]),
      student_name: clean(row[1]),
      note: clean(row[7]) || null
    }));
}

// Roster review must retain incomplete and duplicated identities so the portal
// can explain them. Read only student names (B) and numbers (F), never notes.
function getClassRoster(input) {
  const start = CONFIG.input.studentStartRow;
  const lastRow = input.getLastRow();
  if (lastRow < start) return { total_students: 0, students: [] };
  const height = lastRow - start + 1;
  const names = readRows(input, start, 2, height, 1);
  const numbers = readRows(input, start, 6, height, 1);
  const students = [];
  for (let index = 0; index < height; index++) {
    const studentName = clean(names[index][0]);
    const studentNumber = clean(numbers[index][0]);
    if (studentName || studentNumber) {
      students.push({
        row_number: start + index,
        student_num: studentNumber,
        student_name: studentName
      });
    }
  }
  return { total_students: students.length, students };
}

function buildStudentIndex(students) {
  const byName = new Map();
  const byNumber = new Map();

  students.forEach(student => {
    const nameKey = normalize(student.student_name);
    const numberKey = student.student_num;

    if (!nameKey || !numberKey) {
      throw requestError("INCOMPLETE_STUDENT_INPUT", "STUDENT_RECORD_AMBIGUOUS");
    }

    if (byName.has(nameKey)) {
      throw requestError("DUPLICATE_STUDENT_NAME_INPUT", "STUDENT_RECORD_AMBIGUOUS");
    }

    byName.set(nameKey, student);

    if (numberKey) {
      if (byNumber.has(numberKey)) {
        throw requestError("DUPLICATE_STUDENT_NUMBER_INPUT", "STUDENT_RECORD_AMBIGUOUS");
      }

      byNumber.set(numberKey, student);
    }
  });

  return { byName, byNumber };
}

// =====================================
// REPORT GRADES
//
// REPORT:
// B = Student Name
// Grade and summary columns come from the database calendar.
// =====================================

function formatGrades(row, note, calendar) {
  return [
    ...calendar.periods.map(period => ({ Label: period.key, Value: toValue(row[period.reportColumn - 2]) })),
    { Label: "Average", Value: toValue(row[calendar.averageColumn - 2]) },
    { Label: "Equivalent", Value: toValue(row[calendar.equivalentColumn - 2]) },
    { Label: "Note", Value: note || null }
  ];
}

function parseCalendar(raw) {
  if (!raw || !Array.isArray(raw.periods) || raw.periods.length < 1 || raw.periods.length > 8) throw new Error("Academic calendar required");
  const names = new Set(), keys = new Set(), sheets = new Set(), columns = new Set();
  const column = value => Number.isSafeInteger(value) && value >= 3 && value <= 702;
  const periods = raw.periods.map(period => {
    if (!period || !/^period_\d+$/.test(period.key) || !clean(period.name) || clean(period.name).length > 80 || !clean(period.sheet) || clean(period.sheet).length > 100 || !column(period.reportColumn)) throw new Error("Invalid academic calendar");
    const name = clean(period.name), sheet = clean(period.sheet);
    if (keys.has(period.key) || names.has(normalize(name)) || sheets.has(normalize(sheet)) || columns.has(period.reportColumn)) throw new Error("Duplicate academic calendar mapping");
    keys.add(period.key); names.add(normalize(name)); sheets.add(normalize(sheet)); columns.add(period.reportColumn);
    return { key: period.key, name, sheet, reportColumn: period.reportColumn };
  });
  if (!column(raw.averageColumn) || !column(raw.equivalentColumn) || raw.averageColumn === raw.equivalentColumn || columns.has(raw.averageColumn) || columns.has(raw.equivalentColumn)) throw new Error("Invalid summary columns");
  return { periods, averageColumn: raw.averageColumn, equivalentColumn: raw.equivalentColumn };
}

function getAllReportStudents(book, students, requireCompleteReport = false, calendar, index = buildStudentIndex(students)) {
  const report = book.getSheetByName("REPORT");

  if (!report) {
    throw new Error("REPORT sheet not found");
  }

  const start = CONFIG.report.startRow;
  const lastRow = report.getLastRow();

  if (lastRow < start) {
    if (requireCompleteReport && students.length) throw requestError("STUDENT_MISSING_REPORT", "STUDENT_REPORT_NOT_FOUND");
    return [];
  }

  const rows = readRows(
    report,
    start,
    2,
    lastRow - start + 1,
    Math.max(calendar.averageColumn, calendar.equivalentColumn, ...calendar.periods.map(period => period.reportColumn)) - 1
  );

  const results = [];
  const seen = new Set();

  rows.forEach(row => {
    const name = clean(row[0]);

    if (!name) return;

    const key = normalize(name);
    const student = index.byName.get(key);

    // Only actual students from INPUT.
    if (!student) return;

    if (seen.has(key)) {
      throw requestError("DUPLICATE_STUDENT_NAME_REPORT", "STUDENT_RECORD_AMBIGUOUS");
    }

    seen.add(key);

    results.push({
      student_num: student.student_num,
      student_name: student.student_name,
      grades: formatGrades(
        row,
        student.note,
        calendar
      )
    });
  });

  if (requireCompleteReport && results.length !== students.length) {
    throw requestError("STUDENT_MISSING_REPORT", "STUDENT_REPORT_NOT_FOUND");
  }

  return results;
}

// =====================================
// CATEGORY WEIGHTS
// =====================================

function getCategoryWeight(name, input) {
  const normalized = normalize(name);

  let cell = null;

  if (normalized.includes("WRITTEN")) {
    cell = "F4";
  } else if (normalized.includes("PERFORMANCE")) {
    cell = "F5";
  } else if (
    normalized.includes("QUARTERLY") ||
    normalized.includes("EXAM")
  ) {
    cell = "F6";
  }

  if (!cell) return null;

  const raw = getInputMetadata(input).values[Number(cell.slice(1)) - 3][3];
  const value = Number(raw);

  if (!Number.isFinite(value) || raw === "") {
    return null;
  }

  return value * 100;
}

// =====================================
// DYNAMIC ACTIVITY COLUMN DETECTION
// =====================================

function getActivityGroups(headers) {
  const categoryHeaders = headers[0];
  const groups = [];

  for (let col = 3; col < categoryHeaders.length; col++) {
    const title = clean(categoryHeaders[col]);

    if (!title) continue;

    const normalized = normalize(title);

    const isCategory =
      /^ADDITIONAL POINTS\b/.test(normalized.replace(/`/g, "")) ||
      normalized.includes("WRITTEN") ||
      normalized.includes("PERFORMANCE") ||
      normalized.includes("QUARTERLY");

    if (isCategory) {
      groups.push({
        start: col,
        title
      });
    }
  }

  return groups;
}

function parseActivity(
  group,
  col,
  headers,
  settings
) {
  const rawName = clean(headers[1][col]);
  const rawMax = clean(headers[2][col]);
  const additionalPoints = [rawName, clean(headers[0][col]), rawMax]
    .find(value => /^ADDITIONAL POINTS\b/.test(normalize(value.replace(/`/g, ""))));

  // Backtick anywhere in name = excludable.
  const isExcludable = rawName.includes("`") || (additionalPoints || "").includes("`");

  if (
    isExcludable &&
    !settings.view_excluded_columns_in_web_portal
  ) {
    return null;
  }

  // These are percentage-point additions, not an assessment with a maximum score.
  if (additionalPoints) {
    return {
      name: "Additional Points (Added to Performance Task %)",
      max_score: null,
      is_additional_points: true,
      is_excludable: isExcludable,
      column_index: col
    };
  }

  let name = rawName.replace(/`/g, "").trim();
  let maxScore = toValue(rawMax);

  const nameValue = toValue(name);

  // Exclude summary/calculated columns.
  if (
    /^(total|subtotal|average|ave|ps|percentage|initial grade|weighted score)$/i
      .test(name)
  ) {
    return null;
  }

  // Standard assessment: name in row 2,
  // maximum score in row 3.
  const isStandardActivity =
    name !== "" &&
    typeof nameValue !== "number" &&
    typeof maxScore === "number";

  // Special quarterly exam in your workbook:
  // numeric maximum score is in row 2.
  const isQuarterlyExam =
    normalize(group.title).includes("QUARTERLY") &&
    col === group.start &&
    typeof nameValue === "number";

  if (isQuarterlyExam) {
    name = "Quarterly Exam";
    maxScore = nameValue;
  } else if (!isStandardActivity) {
    return null;
  }

  if (maxScore <= 0) return null;

  return {
    name,
    max_score: maxScore,
    is_excludable: isExcludable,
    column_index: col
  };
}

// =====================================
// READ CLASSWORK CATALOG
// Optionally include a student's scores.
// =====================================

function readPeriod(
  book,
  period,
  input,
  settings,
  studentName = null
) {
  const sheet = book.getSheetByName(period.sheet);

  if (!sheet) {
    return {
      period: period.name,
      categories: []
    };
  }

  const lastCol = sheet.getLastColumn();
  const lastRow = sheet.getLastRow();

  if (lastRow < 3 || lastCol < 4) {
    return {
      period: period.name,
      categories: []
    };
  }

  const headers = readRows(
    sheet, 1, 1, 3, lastCol
  );

  let studentScores = null;

  if (studentName !== null) {
    const names = lastRow >= 4
      ? readRows(sheet, 4, 2, lastRow - 3, 1)
      : [];

    const matches = [];

    names.forEach((row, index) => {
      if (
        normalize(row[0]) ===
        normalize(studentName)
      ) {
        matches.push(index + 4);
      }
    });

    if (matches.length > 1) {
      throw studentRequestError("STUDENT_RECORD_AMBIGUOUS");
    }

    // A future period may have activities before its student rows are added.
    // Return its catalog with empty scores without reading anyone else's row.
    if (matches.length === 1) {
      studentScores = readRows(
        sheet,
        matches[0],
        1,
        1,
        lastCol
      )[0];
    }
  }

  const groups = getActivityGroups(headers);

  const categories = groups.map((group, index) => {
    let end = index + 1 < groups.length
      ? groups[index + 1].start
      : lastCol;

    // Stop before notes and other non-grade groups.
    for (let col = group.start + 1; col < end; col++) {
      const heading = normalize(headers[0][col]);

      if (
        heading === "NOTE" ||
        heading === "NOTES"
      ) {
        end = col;
        break;
      }
    }

    const activities = [];

    for (let col = group.start; col < end; col++) {
      const activity = parseActivity(
        group,
        col,
        headers,
        settings
      );

      if (!activity) continue;
      // Only a selected student's nonblank additional points belong in records.
      if (activity.is_additional_points && (studentScores === null || clean(studentScores[col]) === "")) continue;

      const output = {
        name: activity.name,
        max_score: activity.max_score,
        is_excludable: activity.is_excludable
      };
      if (activity.is_additional_points) output.is_additional_points = true;

      if (studentName !== null) {
        output.score = studentScores === null
          ? null
          : toValue(studentScores[activity.column_index]);
      }

      activities.push(output);
    }

    const categoryName = group.title
      .replace(/\s*\([^)]*\)/g, "")
      .replace(/`/g, "")
      .trim();

    return {
      name: categoryName,
      weight: getCategoryWeight(
        categoryName,
        input
      ),
      activities
    };
  });

  // Only return the selected student's note, never a catalog-wide note.
  const noteColumn = headers[0].findIndex((_, col) =>
    headers.some(row => /^(NOTE|NOTES)$/.test(normalize(row[col]))));
  return {
    period: period.name,
    categories,
    ...(studentName !== null ? {
      note: studentScores && noteColumn >= 0 ? clean(studentScores[noteColumn]) || null : null
    } : {})
  };
}

// =====================================
// ACTION 1: ALL CLASSWORKS
// =====================================

function readClassworkPeriods(book, input, settings, calendar, studentName = null) {
  return calendar.periods.map(period => readPeriod(book, period, input, settings, studentName));
}

function getAllClassworks(book, input, settings, calendar) {
  return {
    ...getSubject(input),
    periods: readClassworkPeriods(book, input, settings, calendar)
  };
}

// =====================================
// ACTION 2: ALL STUDENTS
// =====================================

function getClassReport(book, input, calendar) {
  const students = getStudents(input);

  const reportStudents = getAllReportStudents(
    book,
    students,
    true,
    calendar
  );

  return {
    ...getSubject(input),
    total_students: reportStudents.length,
    students: reportStudents
  };
}

// =====================================
// ACTION 3: INDIVIDUAL STUDENT
// =====================================

function getStudentRecord(
  book,
  input,
  settings,
  studentNum,
  calendar,
  gradesOnly = false
) {
  const students = getStudents(input);
  const index = buildStudentIndex(students);

  if (!studentNum) {
    throw studentRequestError("STUDENT_NUMBER_REQUIRED");
  }

  const student = index.byNumber.get(studentNum);

  if (!student) {
    throw studentRequestError("STUDENT_NUMBER_NOT_FOUND");
  }

  const reportStudents = getAllReportStudents(
    book,
    students,
    false,
    calendar,
    index
  );

  const reportRecord = reportStudents.find(
    row =>
      normalize(row.student_name) ===
      normalize(student.student_name)
  );

  if (!reportRecord) {
    throw studentRequestError("STUDENT_REPORT_NOT_FOUND");
  }

  const periods = gradesOnly ? [] : readClassworkPeriods(book, input, settings, calendar, student.student_name);

  return {
    student_num: student.student_num,
    student_name: student.student_name,
    ...getSubject(input),
    grades: reportRecord.grades,
    periods
  };
}

// =====================================
// MAIN API ENDPOINT
// =====================================

function doPost(e) {
  let studentRequest = false;
  try {
    if (!e || !e.postData) {
      throw new Error("POST body required");
    }

    const body = JSON.parse(
      e.postData.contents
    );

    // Validate shared API secret first.
    const secret = PropertiesService
      .getScriptProperties()
      .getProperty("API_SECRET");

    if (!secret || body.secret !== secret) {
      return json({
        success: false,
        error: "Unauthorized"
      });
    }

    const action = clean(
      body.action || "student"
    );
    studentRequest = action === "student";

    const spreadsheetId = clean(
      body.spreadsheetId
    );

    const supportedActions = [
      "student",
      "all_students",
      "all_classworks",
      "class_roster"
    ];

    if (!supportedActions.includes(action)) {
      return json({ success: false, error: "Unsupported action", code: "UNSUPPORTED_ACTION" });
    }

    if (
      !/^[a-zA-Z0-9_-]+$/.test(spreadsheetId)
    ) {
      throw new Error("Invalid spreadsheet ID");
    }

    const book = openSpreadsheet(spreadsheetId);

    const input = book.getSheetByName("INPUT");

    if (!input) {
      throw new Error("INPUT sheet not found");
    }

    const settings = getSettings(input, action === "class_roster");

    if (!settings.view_records_in_web_portal) {
      return json({ success: true, action, settings, data: {} });
    }

    const calendar = action === "class_roster" ? null : parseCalendar(body.calendar);
    let data;

    switch (action) {
      case "class_roster":
        data = getClassRoster(input);
        break;

      case "all_classworks":
        data = getAllClassworks(
          book,
          input,
          settings,
          calendar
        );
        break;

      case "all_students":
        data = getClassReport(
          book,
          input,
          calendar
        );
        break;

      case "student":
        data = getStudentRecord(
          book,
          input,
          settings,
          clean(body.studentNum),
          calendar,
          body.gradesOnly === true
        );
        break;
    }

    return json({
      success: true,
      action,
      ...(action === "class_roster" ? {} : { calendar_version: 2 }),
      settings,
      data
    });

  } catch (error) {
    console.error("Spreadsheet request could not be completed");

    const response = {
      success: false,
      error: "Request could not be completed"
    };
    // Only fixed codes leave the script; never expose exception text or IDs.
    const trustedError = error && typeof error === "object" ? requestErrors.get(error) : null;
    const code = trustedError && (studentRequest ? trustedError.studentCode : trustedError.code);
    if (responseErrorCodes.has(code)) {
      response.code = code;
    }
    return json(response);
  }
}
