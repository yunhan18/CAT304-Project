// Quotes a cell for CSV output and neutralises spreadsheet formulas (CSV injection).
function csvCell(value) {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r\n]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
}

// Downloads `rows` (array of arrays) as a UTF-8 CSV file; the BOM keeps Excel happy.
export function downloadCSV(filename, rows) {
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));

    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Splits one CSV line into trimmed cells, honouring "quoted, values" and "" escapes.
function parseCSVLine(line) {
    const cells = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === "," && !inQuotes) {
            cells.push(current.trim());
            current = "";
        } else {
            current += char;
        }
    }

    cells.push(current.trim());
    return cells;
}

// Normalised first-cell values that identify a header row.
const HEADER_MATRIC_LABELS = new Set([
    "matric",
    "matricno",
    "matricnumber",
    "studentid",
    "studentmatric",
    "id",
    "idnumber",
]);

// Parses "matric, course1, course2..." rows into [{ matric, courses }], merging duplicate
// matric numbers. `skippedRows` lists 1-based file line numbers missing a matric or course.
export function parseEnrollmentCSV(text) {
    const rawLines = String(text ?? "")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/);

    const byMatric = new Map();
    const skippedRows = [];
    let firstContentRow = true;

    rawLines.forEach((rawLine, index) => {
        const line = rawLine.trim();
        if (!line) return;

        const isFirst = firstContentRow;
        firstContentRow = false;

        const cells = parseCSVLine(line);
        if (!cells.length) return;

        // Skip an optional header row.
        const firstCell = cells[0].toLowerCase().replace(/[\s_-]/g, "");
        if (isFirst && HEADER_MATRIC_LABELS.has(firstCell)) return;

        const matric = cells[0].trim().toUpperCase();
        // Course codes may be in separate cells or separated by "," / ";" inside one cell.
        const courses = cells
            .slice(1)
            .flatMap((cell) => cell.split(/[,;]/))
            .map((code) => code.trim().toUpperCase())
            .filter(Boolean);

        if (!matric || !courses.length) {
            skippedRows.push(index + 1);
            return;
        }

        byMatric.set(matric, [...new Set([...(byMatric.get(matric) ?? []), ...courses])]);
    });

    const records = [...byMatric].map(([matric, courses]) => ({ matric, courses }));
    const courseCodes = [...new Set(records.flatMap((record) => record.courses))];
    return { records, courseCodes, skippedRows };
}
