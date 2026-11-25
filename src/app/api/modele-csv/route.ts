import { CSV_TEMPLATE } from "@/lib/domain/csv";

export async function GET() {
  return new Response(CSV_TEMPLATE, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modele-eleves.csv"',
    },
  });
}
