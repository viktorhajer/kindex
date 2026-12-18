const months: Record<string, number> = {
  január: 1,
  február: 2,
  március: 3,
  április: 4,
  május: 5,
  június: 6,
  július: 7,
  augusztus: 8,
  szeptember: 9,
  október: 10,
  november: 11,
  december: 12,
};

export function formatFullDate(value: string): string {
  const numeric = /^\s*(\d{4})\s*([.\/-])\s*(\d{1,2})\s*\2\s*(\d{1,2})\.?\s*$/.exec(value);
  const named = /^\s*(\d{4})\.\s+([a-záéíóöőúüű]+)\s+(\d{1,2})\.?\s*$/i.exec(value);
  const match = numeric ?? named;
  if (!match) return value;

  const year = Number(match[1]);
  const month = numeric ? Number(match[3]) : months[match[2].toLocaleLowerCase('hu')];
  const day = Number(numeric ? match[4] : match[3]);
  if (!year || !month || month > 12 || !day) return value;

  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > daysInMonth[month - 1]) return value;

  return `${String(year).padStart(4, '0')}.${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}.`;
}

export function dateSortKey(value: string | undefined): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const formatted = formatFullDate(value);
  const full = /^(\d{4})\.(\d{2})\.(\d{2})\.$/.exec(formatted);
  if (full) return Number(full[1]) * 10000 + Number(full[2]) * 100 + Number(full[3]);

  const partial = /^\s*(\d{4})(?:\.\s*(\d{1,2}|[a-záéíóöőúüű]+)\.?)?\s*$/i.exec(value);
  if (partial) {
    const month = partial[2] ? (Number(partial[2]) || months[partial[2].toLocaleLowerCase('hu')]) : 0;
    if (month >= 0 && month <= 12) return Number(partial[1]) * 10000 + month * 100;
  }
  const year = /^\s*(\d{4})/.exec(value);
  return year ? Number(year[1]) * 10000 : Number.POSITIVE_INFINITY;
}
