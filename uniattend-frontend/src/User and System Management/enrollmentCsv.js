export function downloadCSV(filename, rows) {
    const csv = rows.map(row =>
        row.map(value => {
            let text = String(value ?? "");

            // Prevent spreadsheet formula injection.
            if (/^[=+\-@\t\r\n]/.test(text)) {
                text = "'" + text;
            }

            return `"${text.replace(/"/g, '""')}"`;
        }).join(",")
    ).join("\r\n");

    const blob = new Blob(
        ["\uFEFF", csv],
        {
            type: "text/csv;charset=utf-8;"
        }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(
        () => URL.revokeObjectURL(url),
        1000
    );
}


// ========================================
// ENROLLMENT CSV PARSER
// ========================================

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

const HEADER_MATRIC_LABELS = new Set([
    "matric",
    "matricno",
    "matricnumber",
    "studentid",
    "studentmatric",
    "id",
    "idnumber"
]);

export function parseEnrollmentCSV(text) {
    const cleaned = String(text ?? "").replace(/^\uFEFF/, "");
    const lines = cleaned
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    const byMatric = new Map();
    const skippedRows = [];

    lines.forEach((line, index) => {
        const cells = parseCSVLine(line);
        if (!cells.length) return;

        const firstNormalized = cells[0]
            .toLowerCase()
            .replace(/[\s_-]/g, "");

        if (index === 0 && HEADER_MATRIC_LABELS.has(firstNormalized)) {
            return;
        }

        const matric = cells[0].trim().toUpperCase();
        const courses = cells
            .slice(1)
            .flatMap(cell => cell.split(/[,;]/))
            .map(code => code.trim().toUpperCase())
            .filter(Boolean);

        if (!matric || !courses.length) {
            skippedRows.push(index + 1);
            return;
        }

        const existing = byMatric.get(matric) ?? [];
        const merged = [...new Set([...existing, ...courses])];
        byMatric.set(matric, merged);
    });

    const records = [...byMatric.entries()].map(([matric, courses]) => ({
        matric,
        courses
    }));

    return {
        records,
        skippedRows
    };
}
