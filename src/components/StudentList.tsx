"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatXof, statusClass } from "@/lib/ui";
import type { StudentRow } from "@/lib/domain/report";

export function StudentList({ rows }: { rows: StudentRow[] }) {
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const classes = useMemo(() => [...new Set(rows.map((row) => row.className))].sort(), [rows]);
  const statuses = ["Soldé", "À jour", "Partiel", "En retard"];

  const filtered = rows.filter((row) => {
    const matchesQuery = `${row.studentName} ${row.guardianName}`.toLowerCase().includes(query.toLowerCase());
    return (
      matchesQuery &&
      (!classFilter || row.className === classFilter) &&
      (!statusFilter || row.balance.status === statusFilter)
    );
  });

  return (
    <>
      <div className="card space-y-2">
        <input
          className="input"
          type="search"
          placeholder="Rechercher un élève ou un parent…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Rechercher un élève"
        />
        <div className="grid grid-cols-2 gap-2">
          <select className="input" value={classFilter} onChange={(event) => setClassFilter(event.target.value)} aria-label="Filtrer par classe">
            <option value="">Toutes les classes</option>
            {classes.map((className) => <option key={className} value={className}>{className}</option>)}
          </select>
          <select className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrer par statut">
            <option value="">Tous les statuts</option>
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-500">{filtered.length} élève{filtered.length > 1 ? "s" : ""}</p>

      <ul className="mt-2 space-y-2">
        {filtered.map((row) => (
          <li key={row.student.id}>
            <Link href={`/eleves/${row.student.id}`} className="card block hover:border-brand-500">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{row.studentName}</p>
                  <p className="text-xs text-slate-500">{row.className} · {row.guardianName}</p>
                </div>
                <span className={`badge ${statusClass(row.balance.status)}`}>{row.balance.status}</span>
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-slate-600">Solde</span>
                <strong>{formatXof(row.balance.balanceXof)}</strong>
              </div>
              {row.balance.overdueXof > 0 ? (
                <div className="flex justify-between text-sm text-red-700">
                  <span>En retard</span>
                  <strong>{formatXof(row.balance.overdueXof)}</strong>
                </div>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
