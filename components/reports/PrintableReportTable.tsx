import type { ReportColumn, ReportRow } from "@/lib/reports/types";

const PRINT_COLUMN_WEIGHTS: Record<string, number> = {
	training_date: 10,
	meeting_date: 10,
	member_name: 11,
	training_name: 19,
	meeting_name: 19,
	category_name: 14,
	hours: 6,
	duration_hours: 8,
	instructor_name: 13,
	training_type: 18,
	source_type: 9,
};

function getColumnWeight(column: ReportColumn) {
	const key = column.key.toLowerCase();
	if (PRINT_COLUMN_WEIGHTS[key]) return PRINT_COLUMN_WEIGHTS[key];
	if (/date|due|expiration/.test(key)) return 10;
	if (/hour|count|quantity|total|number/.test(key)) return 7;
	if (/description|notes|type|detail|attendees/.test(key)) return 18;
	if (/name|member|instructor|location|apparatus/.test(key)) return 13;
	return 11;
}

export function PrintableReportTable({ columns, rows }: { columns: ReportColumn[]; rows: ReportRow[] }) {
	const totalWeight = columns.reduce((total, column) => total + getColumnWeight(column), 0);

	return (
		<table className="report-print-table mt-5 w-full border-collapse text-left text-[9pt] text-black">
			<colgroup>
				{columns.map((column) => (
					<col key={column.key} style={{ width: `${(getColumnWeight(column) / totalWeight) * 100}%` }} />
				))}
			</colgroup>
			<thead>
				<tr>
					{columns.map((column) => (
						<th key={column.key} scope="col">{column.label}</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((row, index) => (
					<tr key={`${index}-${row.id ?? "-"}`}>
						{columns.map((column) => (
							<td key={column.key}>
								{row[column.key] == null || row[column.key] === "" ? "—" : String(row[column.key])}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}
