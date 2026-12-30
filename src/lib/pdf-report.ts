import {
  degrees,
  PDFDocument,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { formatShortDateEs } from "./date-utils";
import { getPeriodDataset, listSummaries } from "./repositories";
import type { EntryCategory, Task, WeeklySummary } from "./types";
import { cleanMarkdownReport } from "./utils";

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89; // A4 pt
const MARGIN_X = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const BOTTOM_LIMIT = 56;

const CATEGORY_LABEL: Record<EntryCategory, string> = {
  daily: "Día a día",
  meeting: "Reunión",
  express_call: "Llamada express",
  idea: "Idea / Bloqueo",
};

const PRIORITY_LABEL = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
} as const;

const STATUS_LABEL = {
  pending: "Pendiente",
  in_progress: "En progreso",
  completed: "Completada",
} as const;

/**
 * Keeps full Spanish WinAnsi characters (áéíóúñÑ¿¡ü–—•€) while safely
 * stripping unsupported Unicode symbols (like emojis) so pdf-lib never throws.
 */
export function sanitizePdfText(input: string): string {
  const replaced = input
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, "  ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/→/g, "->")
    .replace(/–|—/g, "-")
    .replace(/•/g, "*");

  let out = "";
  for (const ch of replaced) {
    const code = ch.charCodeAt(0);
    if (
      ch === "\n" ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff)
    ) {
      out += ch;
    }
  }
  return out;
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = sanitizePdfText(text);
  const paragraphs = clean.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle single very long words gracefully
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth) {
              if (chunk) lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

export async function generateWeeklyBitacoraPdf(params: {
  weekStart: string;
  weekEnd: string;
  summary?: WeeklySummary | null;
  author?: string;
}): Promise<Uint8Array> {
  const { weekStart, weekEnd } = params;
  const dataset = getPeriodDataset(weekStart, weekEnd);

  // If no explicit summary was passed, automatically include the latest matching successful summary
  const summary =
    params.summary !== undefined
      ? params.summary
      : (listSummaries(30).find(
          (s) =>
            s.status === "success" &&
            s.weekStart === weekStart &&
            s.weekEnd === weekEnd
        ) ?? null);

  const author = params.author ?? "Bitácora Laboral";
  const periodLabel = `${formatShortDateEs(weekStart)} - ${formatShortDateEs(weekEnd)} (${weekStart} al ${weekEnd})`;
  const generatedLabel = new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizePdfText(`Bitácora Semanal (${weekStart} a ${weekEnd})`));
  pdfDoc.setAuthor(sanitizePdfText(author));
  pdfDoc.setCreator("Bitácora Laboral — Exportador PDF");
  pdfDoc.setSubject(
    sanitizePdfText(`Reporte semanal de tareas, anotaciones y resumen IA (${periodLabel})`)
  );

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const colors = {
    navy: rgb(0.09, 0.11, 0.24),
    indigo: rgb(0.31, 0.27, 0.9),
    indigoLight: rgb(0.93, 0.94, 0.99),
    textDark: rgb(0.11, 0.11, 0.14),
    textMuted: rgb(0.4, 0.42, 0.48),
    border: rgb(0.86, 0.87, 0.91),
    bgSubtle: rgb(0.97, 0.97, 0.98),
    emerald: rgb(0.06, 0.56, 0.38),
    amber: rgb(0.75, 0.45, 0.05),
    rose: rgb(0.78, 0.18, 0.24),
    sky: rgb(0.08, 0.45, 0.72),
    white: rgb(1, 1, 1),
  };

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - 40;

  const drawWatermark = (targetPage: PDFPage) => {
    targetPage.drawText("BITACORA LABORAL  *  REPORTE SEMANAL", {
      x: 105,
      y: 340,
      size: 24,
      font: fontBold,
      color: rgb(0.55, 0.57, 0.72),
      opacity: 0.09,
      rotate: degrees(32),
    });
  };

  const newPage = () => {
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawWatermark(page);
    y = PAGE_HEIGHT - 50;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < BOTTOM_LIMIT) {
      newPage();
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(44);
    y -= 8;
    page.drawRectangle({
      x: MARGIN_X,
      y: y - 4,
      width: 4,
      height: 16,
      color: colors.indigo,
    });
    page.drawText(sanitizePdfText(title), {
      x: MARGIN_X + 12,
      y,
      size: 13.5,
      font: fontBold,
      color: colors.navy,
    });
    y -= 14;
    if (subtitle) {
      page.drawText(sanitizePdfText(subtitle), {
        x: MARGIN_X + 12,
        y,
        size: 8.8,
        font: fontRegular,
        color: colors.textMuted,
      });
      y -= 10;
    }
    page.drawLine({
      start: { x: MARGIN_X, y },
      end: { x: PAGE_WIDTH - MARGIN_X, y },
      thickness: 0.7,
      color: colors.border,
    });
    y -= 14;
  };

  const drawParagraph = (
    text: string,
    opts?: {
      font?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      indent?: number;
      lineHeight?: number;
      spaceAfter?: number;
    }
  ) => {
    const font = opts?.font ?? fontRegular;
    const size = opts?.size ?? 9.5;
    const color = opts?.color ?? colors.textDark;
    const indent = opts?.indent ?? 0;
    const lineHeight = opts?.lineHeight ?? size * 1.42;
    const lines = wrapText(text, font, size, CONTENT_WIDTH - indent);

    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      if (line) {
        page.drawText(line, {
          x: MARGIN_X + indent,
          y,
          size,
          font,
          color,
        });
      }
      y -= lineHeight;
    }
    y -= opts?.spaceAfter ?? 4;
  };

  // --- COVER / HEADER BANNER ON PAGE 1 ---
  drawWatermark(page);

  const bannerHeight = 86;
  page.drawRectangle({
    x: MARGIN_X,
    y: PAGE_HEIGHT - 36 - bannerHeight,
    width: CONTENT_WIDTH,
    height: bannerHeight,
    color: colors.navy,
  });

  page.drawText("BITACORA LABORAL  |  REPORTE SEMANAL", {
    x: MARGIN_X + 18,
    y: PAGE_HEIGHT - 56,
    size: 8.5,
    font: fontBold,
    color: rgb(0.66, 0.72, 0.98),
  });

  page.drawText(sanitizePdfText("Bitácora Semanal de Trabajo"), {
    x: MARGIN_X + 18,
    y: PAGE_HEIGHT - 80,
    size: 20,
    font: fontBold,
    color: colors.white,
  });

  page.drawText(
    sanitizePdfText(`Periodo: ${periodLabel}   |   Generado: ${generatedLabel}`),
    {
      x: MARGIN_X + 18,
      y: PAGE_HEIGHT - 103,
      size: 9.2,
      font: fontRegular,
      color: rgb(0.82, 0.85, 0.92),
    }
  );

  y = PAGE_HEIGHT - 36 - bannerHeight - 18;

  // --- KPI SUMMARY CARDS ---
  const kpis = [
    {
      label: "Completadas",
      value: String(dataset.stats.tasksCompleted),
      color: colors.emerald,
    },
    {
      label: "En progreso",
      value: String(dataset.stats.tasksInProgress),
      color: colors.sky,
    },
    {
      label: "Pendientes",
      value: String(dataset.stats.tasksPending),
      color: colors.amber,
    },
    {
      label: "Vencidas",
      value: String(dataset.stats.tasksOverdue),
      color: colors.rose,
    },
    {
      label: "Anotaciones",
      value: String(dataset.stats.entriesTotal),
      color: colors.indigo,
    },
  ];

  const gap = 8;
  const cardW = (CONTENT_WIDTH - gap * (kpis.length - 1)) / kpis.length;
  const cardH = 48;

  kpis.forEach((kpi, idx) => {
    const cx = MARGIN_X + idx * (cardW + gap);
    page.drawRectangle({
      x: cx,
      y: y - cardH,
      width: cardW,
      height: cardH,
      color: colors.bgSubtle,
      borderColor: colors.border,
      borderWidth: 0.8,
    });
    page.drawText(sanitizePdfText(kpi.label), {
      x: cx + 9,
      y: y - 16,
      size: 8,
      font: fontBold,
      color: colors.textMuted,
    });
    page.drawText(kpi.value, {
      x: cx + 9,
      y: y - 38,
      size: 17,
      font: fontBold,
      color: kpi.color,
    });
  });

  y -= cardH + 14;

  // Sub-metrics line for journal categories
  page.drawText(
    sanitizePdfText(
      `Desglose bitácora: ${dataset.stats.dailyNotes} día a día  |  ${dataset.stats.meetings} reuniones  |  ${dataset.stats.expressCalls} llamadas express  |  ${dataset.stats.ideas} ideas/bloqueos`
    ),
    {
      x: MARGIN_X,
      y,
      size: 8.8,
      font: fontRegular,
      color: colors.textMuted,
    }
  );
  y -= 18;

  // --- SECTION 1: AI WEEKLY SUMMARY (IF AVAILABLE) ---
  if (summary && summary.status === "success") {
    drawSectionHeading(
      "1. Resumen Ejecutivo con IA (Ollama)",
      `Modelo: ${summary.model}  |  Origen: ${summary.triggerSource === "cron" ? "Cron Semanal" : "Manual"}`
    );

    const mdLines = sanitizePdfText(
      cleanMarkdownReport(summary.summaryMarkdown)
    ).split("\n");
    for (const rawLine of mdLines) {
      const line = rawLine.trim();
      if (!line) {
        y -= 4;
        continue;
      }
      if (/^#{1,3}\s+/.test(line)) {
        const headingText = line.replace(/^#{1,3}\s+/, "").replace(/\*\*/g, "");
        ensureSpace(22);
        y -= 3;
        drawParagraph(headingText, {
          font: fontBold,
          size: 10.5,
          color: colors.indigo,
          spaceAfter: 3,
        });
      } else if (/^[-*]\s+/.test(line)) {
        const bullet = line.replace(/^[-*]\s+/, "").replace(/\*\*/g, "");
        drawParagraph(`* ${bullet}`, {
          font: fontRegular,
          size: 9.3,
          color: colors.textDark,
          indent: 10,
          spaceAfter: 2.5,
        });
      } else {
        drawParagraph(line.replace(/\*\*/g, ""), {
          font: fontRegular,
          size: 9.4,
          color: colors.textDark,
          spaceAfter: 4,
        });
      }
    }
    y -= 6;
  }

  // --- SECTION 2: TASKS ---
  const renderTaskGroup = (groupTitle: string, list: Task[], accent: ReturnType<typeof rgb>) => {
    if (list.length === 0) return;
    ensureSpace(32);
    page.drawText(sanitizePdfText(`${groupTitle} (${list.length})`), {
      x: MARGIN_X,
      y,
      size: 10.2,
      font: fontBold,
      color: accent,
    });
    y -= 14;

    for (const t of list) {
      const meta = `Fecha: ${t.dueDate}  |  Prioridad: ${PRIORITY_LABEL[t.priority]}  |  Estado: ${STATUS_LABEL[t.status]}${t.tags.length > 0 ? `  |  #${t.tags.join(" #")}` : ""}`;
      ensureSpace(34);
      drawParagraph(`* ${t.title}`, {
        font: fontBold,
        size: 9.6,
        color: colors.textDark,
        indent: 6,
        spaceAfter: 1.5,
      });
      drawParagraph(meta, {
        font: fontRegular,
        size: 8.3,
        color: colors.textMuted,
        indent: 14,
        spaceAfter: t.description ? 2 : 5,
      });
      if (t.description) {
        drawParagraph(t.description, {
          font: fontRegular,
          size: 8.9,
          color: colors.textDark,
          indent: 14,
          spaceAfter: 6,
        });
      }
    }
    y -= 4;
  };

  drawSectionHeading(
    summary?.status === "success"
      ? "2. Seguimiento de Tareas del Periodo"
      : "1. Seguimiento de Tareas del Periodo",
    "Avances completados en la semana y pendientes actuales"
  );

  if (
    dataset.completedInPeriod.length === 0 &&
    dataset.inProgressTasks.length === 0 &&
    dataset.pendingTasks.length === 0
  ) {
    drawParagraph("No se registraron tareas en este periodo.", {
      color: colors.textMuted,
    });
  } else {
    renderTaskGroup("Completadas en el periodo", dataset.completedInPeriod, colors.emerald);
    renderTaskGroup("En progreso", dataset.inProgressTasks, colors.sky);
    renderTaskGroup("Pendientes", dataset.pendingTasks, colors.amber);
  }

  // --- SECTION 3: DAILY JOURNAL ENTRIES ---
  drawSectionHeading(
    summary?.status === "success"
      ? "3. Bitácora Diaria, Reuniones y Llamadas Express"
      : "2. Bitácora Diaria, Reuniones y Llamadas Express",
    `${dataset.entriesInPeriod.length} registro(s) documentados entre ${weekStart} y ${weekEnd}`
  );

  if (dataset.entriesInPeriod.length === 0) {
    drawParagraph("No hay anotaciones registradas durante este periodo.", {
      color: colors.textMuted,
    });
  } else {
    for (const entry of dataset.entriesInPeriod) {
      ensureSpace(52);
      const headerMeta = [
        `${entry.entryDate} ${entry.entryTime}`,
        CATEGORY_LABEL[entry.category],
        entry.durationMinutes ? `${entry.durationMinutes} min` : "",
        entry.participants ? `Participantes: ${entry.participants}` : "",
      ]
        .filter(Boolean)
        .join("  |  ");

      // Subtle card header strip
      page.drawRectangle({
        x: MARGIN_X,
        y: y - 4,
        width: CONTENT_WIDTH,
        height: 15,
        color: colors.indigoLight,
      });
      page.drawText(sanitizePdfText(headerMeta), {
        x: MARGIN_X + 6,
        y,
        size: 8.2,
        font: fontBold,
        color: colors.indigo,
      });
      y -= 17;

      drawParagraph(entry.title, {
        font: fontBold,
        size: 10,
        color: colors.textDark,
        indent: 4,
        spaceAfter: 2,
      });

      drawParagraph(entry.content, {
        font: fontRegular,
        size: 9.2,
        color: colors.textDark,
        indent: 4,
        spaceAfter: entry.actionItems ? 3 : 8,
      });

      if (entry.actionItems) {
        drawParagraph(`Acuerdos / Siguientes pasos: ${entry.actionItems}`, {
          font: fontBold,
          size: 8.6,
          color: colors.textMuted,
          indent: 8,
          spaceAfter: entry.aiStatus === "done" && entry.aiSummary ? 3 : 9,
        });
      }

      if (entry.aiStatus === "done" && entry.aiSummary) {
        const cleanAi = cleanMarkdownReport(entry.aiSummary)
          .replace(/^#{1,3}\s+/gm, "")
          .replace(/\*\*/g, "");
        drawParagraph(`Resumen IA (${entry.aiModel || "Ollama"}):\n${cleanAi}`, {
          font: fontRegular,
          size: 8.6,
          color: colors.indigo,
          indent: 8,
          spaceAfter: 9,
        });
      }
    }
  }

  // --- PAGE FOOTERS WITH PAGE NUMBERS ---
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 38 },
      end: { x: PAGE_WIDTH - MARGIN_X, y: 38 },
      thickness: 0.6,
      color: colors.border,
    });
    p.drawText(
      sanitizePdfText(`Bitácora Laboral  |  ${periodLabel}`),
      {
        x: MARGIN_X,
        y: 25,
        size: 8,
        font: fontRegular,
        color: colors.textMuted,
      }
    );
    const pageLabel = `Pagina ${idx + 1} de ${totalPages}`;
    const labelW = fontRegular.widthOfTextAtSize(pageLabel, 8);
    p.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN_X - labelW,
      y: 25,
      size: 8,
      font: fontBold,
      color: colors.textMuted,
    });
  });

  return pdfDoc.save();
}
