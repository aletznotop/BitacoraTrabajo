import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { EntryCategory, TaskPriority, TaskStatus } from "./types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending: {
    label: "Pendiente",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
    dotClass: "bg-amber-500",
  },
  in_progress: {
    label: "En progreso",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
    dotClass: "bg-sky-500",
  },
  completed: {
    label: "Completada",
    badgeClass:
      "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
    dotClass: "bg-emerald-500",
  },
};

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: "Alta",
    badgeClass:
      "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
  medium: {
    label: "Media",
    badgeClass:
      "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
  },
  low: {
    label: "Baja",
    badgeClass:
      "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300 border-zinc-500/25",
  },
};

export const ENTRY_CATEGORY_META: Record<
  EntryCategory,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    accentBorder: string;
    placeholder: string;
  }
> = {
  daily: {
    label: "Día a día",
    shortLabel: "Diario",
    badgeClass:
      "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
    accentBorder: "border-l-indigo-500",
    placeholder:
      "¿En qué trabajaste hoy? Avances, aprendizajes, entregas o notas rápidas...",
  },
  meeting: {
    label: "Reunión",
    shortLabel: "Reunión",
    badgeClass:
      "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
    accentBorder: "border-l-violet-500",
    placeholder:
      "Resumen de la reunión, temas clave tratados, decisiones tomadas...",
  },
  express_call: {
    label: "Llamada express",
    shortLabel: "Llamada",
    badgeClass:
      "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25",
    accentBorder: "border-l-teal-500",
    placeholder:
      "Puntos rápidos conversados en la llamada, solicitudes o seguimientos...",
  },
  idea: {
    label: "Idea / Bloqueo",
    shortLabel: "Idea",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
    accentBorder: "border-l-amber-500",
    placeholder:
      "Describe la idea de mejora, riesgo detectado o bloqueo técnico...",
  },
};

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.round(mb)} MB`;
}

export function formatDurationMs(ms: number): string {
  if (!ms || ms < 1000) return `${ms} ms`;
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${(ms / 1000).toFixed(1)} s`;
  const min = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  return `${min}m ${rem}s`;
}

export function stripTrailingSlashes(value: string): string {
  const trimmed = value.trim();
  let end = trimmed.length;
  while (end > 0 && trimmed.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return trimmed.slice(0, end);
}

/**
 * Normalizes LLM Markdown responses (e.g. DeepSeek-R1) that emit <think> blocks
 * or mistakenly wrap the whole report inside ```markdown ... ``` fences or 4-space indentation.
 */
export function cleanMarkdownReport(raw: string): string {
  // Linear-time removal of <think>...</think> blocks without backtracking regexes
  let text = raw;
  const lower = () => text.toLowerCase();
  while (true) {
    const startIdx = lower().indexOf("<think>");
    if (startIdx === -1) break;
    const endIdx = lower().indexOf("</think>", startIdx + 7);
    if (endIdx === -1) {
      text = text.slice(0, startIdx);
      break;
    }
    text = text.slice(0, startIdx) + text.slice(endIdx + 8);
  }
  const strayClose = text.toLowerCase().indexOf("</think>");
  if (strayClose !== -1 && text.slice(0, strayClose).trim().length === 0) {
    text = text.slice(strayClose + 8);
  }

  // Drop leading blank lines while preserving indentation on first content line
  const rawLines = text.split(/\r?\n/);
  while (rawLines.length > 0 && rawLines[0].trim().length === 0) {
    rawLines.shift();
  }
  while (
    rawLines.length > 0 &&
    rawLines[rawLines.length - 1].trim().length === 0
  ) {
    rawLines.pop();
  }

  // Unwrap outer fenced code block if the entire output was wrapped in ```markdown ... ```
  if (rawLines.length >= 2) {
    const first = rawLines[0].trim();
    const last = rawLines[rawLines.length - 1].trim();
    const validHeader =
      first === "```" ||
      first.toLowerCase() === "```markdown" ||
      first.toLowerCase() === "```md" ||
      first.toLowerCase() === "```text";
    if (validHeader && last === "```") {
      rawLines.shift();
      rawLines.pop();
      while (rawLines.length > 0 && rawLines[0].trim().length === 0) {
        rawLines.shift();
      }
      while (
        rawLines.length > 0 &&
        rawLines[rawLines.length - 1].trim().length === 0
      ) {
        rawLines.pop();
      }
    }
  }

  // Dedent uniform 4+ space indentation cleanly
  const countLeadingSpaces = (line: string): number => {
    let n = 0;
    while (n < line.length && (line[n] === " " || line[n] === "\t")) {
      n += 1;
    }
    return n;
  };

  const nonEmpty = rawLines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length > 0) {
    const indents = nonEmpty.map(countLeadingSpaces);
    const minIndent = Math.min(...indents);
    if (minIndent >= 4) {
      return rawLines
        .map((l) => (l.length >= minIndent ? l.slice(minIndent) : l.trimStart()))
        .join("\n")
        .trim();
    }
    if (indents.length > 1) {
      const restMin = Math.min(...indents.slice(1));
      if (indents[0] === 0 && restMin >= 4) {
        return [
          rawLines[0],
          ...rawLines
            .slice(1)
            .map((l) => (l.length >= restMin ? l.slice(restMin) : l.trimStart())),
        ]
          .join("\n")
          .trim();
      }
    }
  }

  return rawLines.join("\n").trim();
}
