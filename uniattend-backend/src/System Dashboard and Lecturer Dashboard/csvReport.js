export function csvReport(sessions) {
  const rows = [
    ["Course", "Date", "Start", "Student ID", "Name", "Status", "Review note"],
  ];
  for (const s of sessions)
    for (const r of s.records)
      rows.push([
        s.course,
        s.date,
        s.start,
        r.matric || r.student,
        r.name,
        r.status,
        r.review_note,
      ]);
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            let v = String(value ?? "");
            if (/^[\s]*[=+\-@]/.test(v)) v = "'" + v;
            return '"' + v.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
