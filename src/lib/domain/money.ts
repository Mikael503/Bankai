const XOF_FORMATTER = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 0,
});

/** Monteant entier affiché avec une espace simple, ex. « 10 000 FCFA ». */
export function formatXof(amount: number): string {
  const formatted = XOF_FORMATTER.format(Math.trunc(amount)).replace(/[\u00a0\u202f]/g, " ");
  return `${formatted} FCFA`;
}

export function sumXof(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Nombre entier avec espace comme séparateur de milliers, sans suffixe FCFA. */
export function formatAmountValue(amount: number): string {
  return XOF_FORMATTER.format(Math.trunc(amount)).replace(/[\u00a0\u202f]/g, " ");
}
