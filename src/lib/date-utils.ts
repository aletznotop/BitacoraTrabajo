export const DAYS_OF_WEEK_ES = [
  { value: 0, label: "Domingo", short: "Dom" },
  { value: 1, label: "Lunes", short: "Lun" },
  { value: 2, label: "Martes", short: "Mar" },
  { value: 3, label: "Miércoles", short: "Mié" },
  { value: 4, label: "Jueves", short: "Jue" },
  { value: 5, label: "Viernes", short: "Vie" },
  { value: 6, label: "Sábado", short: "Sáb" },
] as const;

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLocalTime(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

/**
 * Returns the Monday–Sunday date range containing `reference`.
 */
export function getWeekRange(reference: Date = new Date()): {
  weekStart: string;
  weekEnd: string;
} {
  const date = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate(),
    12,
    0,
    0
  );
  const day = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(date.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    weekStart: formatLocalDate(monday),
    weekEnd: formatLocalDate(sunday),
  };
}

export function getPreviousWeekRange(reference: Date = new Date()): {
  weekStart: string;
  weekEnd: string;
} {
  const prev = new Date(reference);
  prev.setDate(prev.getDate() - 7);
  return getWeekRange(prev);
}

export function getLastNDaysRange(
  days: number,
  reference: Date = new Date()
): { weekStart: string; weekEnd: string } {
  const end = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate(),
    12,
    0,
    0
  );
  const start = new Date(end);
  start.setDate(end.getDate() - Math.max(1, days - 1));
  return {
    weekStart: formatLocalDate(start),
    weekEnd: formatLocalDate(end),
  };
}

export function formatHumanDateEs(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatShortDateEs(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
  }).format(date);
}

export function formatRelativeDueLabel(
  dueDate: string,
  today: string = formatLocalDate()
): { label: string; isOverdue: boolean; isToday: boolean } {
  if (dueDate === today) {
    return { label: "Hoy", isOverdue: false, isToday: true };
  }
  const due = parseLocalDate(dueDate);
  const now = parseLocalDate(today);
  const diffDays = Math.round(
    (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 1) {
    return { label: "Mañana", isOverdue: false, isToday: false };
  }
  if (diffDays === -1) {
    return { label: "Ayer (vencida)", isOverdue: true, isToday: false };
  }
  if (diffDays < 0) {
    return {
      label: `Hace ${Math.abs(diffDays)} días`,
      isOverdue: true,
      isToday: false,
    };
  }
  if (diffDays <= 7) {
    return { label: `En ${diffDays} días`, isOverdue: false, isToday: false };
  }
  return {
    label: formatShortDateEs(dueDate),
    isOverdue: false,
    isToday: false,
  };
}

export function buildCronExpression(
  dayOfWeek: number,
  hour: number,
  minute: number
): string {
  return `${minute} ${hour} * * ${dayOfWeek}`;
}

export function formatCronScheduleEs(
  dayOfWeek: number,
  hour: number,
  minute: number
): string {
  const day =
    DAYS_OF_WEEK_ES.find((d) => d.value === dayOfWeek)?.label ?? "Viernes";
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return `Todos los ${day} a las ${hh}:${mm}`;
}

/**
 * Computes the next occurrence of a weekly schedule (local time).
 */
export function computeNextWeeklyRun(
  dayOfWeek: number,
  hour: number,
  minute: number,
  from: Date = new Date()
): Date {
  const candidate = new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate(),
    hour,
    minute,
    0,
    0
  );
  const currentDay = candidate.getDay();
  let daysAhead = (dayOfWeek - currentDay + 7) % 7;
  if (daysAhead === 0 && candidate.getTime() <= from.getTime()) {
    daysAhead = 7;
  }
  candidate.setDate(candidate.getDate() + daysAhead);
  return candidate;
}
