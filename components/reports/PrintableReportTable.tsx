import type { ReportColumn, ReportRow } from "@/lib/reports/types";

export function PrintableReportTable({ columns, rows }: { columns: ReportColumn[]; rows: ReportRow[] }) {
	return (
		<table className="report-print-table mt-5 w-full border-collapse text-left text-[9pt] text-black">
			<thead>
				<tr>
					{columns.map((column) => (
						<th key={column.key} scope="col">
							{column.label}
						</th>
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
