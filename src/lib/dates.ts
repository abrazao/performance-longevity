/** Data ISO de N dias atrás (função fora do componente, para manter a renderização pura). */
export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString();
}
