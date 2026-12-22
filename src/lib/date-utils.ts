/**
 * Форматирует дату в YYYY-MM-DD по локальной временной зоне.
 * toISOString() даёт UTC и в часовых поясах UTC+ может дать предыдущий день.
 */
export function formatDateLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Первое число текущего месяца в локальной зоне */
export function getFirstOfMonth(): string {
  const d = new Date();
  d.setDate(1);
  return formatDateLocal(d);
}

/** Сегодняшняя дата в локальной зоне */
export function getTodayLocal(): string {
  return formatDateLocal(new Date());
}
