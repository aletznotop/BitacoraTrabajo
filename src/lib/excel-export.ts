import ExcelJS from "exceljs";
import type {
  ActivityAction,
  ActivityActor,
  ActivityEntityType,
  ActivityLog,
} from "./types";

const ACTOR_LABELS: Record<ActivityActor, string> = {
  web: "Web",
  cron: "Cron Automático",
  telegram: "Telegram",
  system: "Sistema",
};

const ENTITY_LABELS: Record<ActivityEntityType, string> = {
  task: "Tareas",
  entry: "Bitácora Diaria",
  summary: "Resúmenes IA",
  settings: "Ajustes",
  telegram: "Telegram",
  report: "Reportes / Exportaciones",
  system: "Sistema",
};

const ACTION_LABELS: Record<ActivityAction, string> = {
  create: "Creación",
  update: "Actualización",
  delete: "Eliminación",
  complete: "Completada",
  reopen: "Reabierta",
  generate: "Generación IA",
  notify: "Notificación",
  export: "Exportación",
  seed: "Carga Demo",
  error: "Error",
};

export async function buildActivityLogsExcel(
  logs: ActivityLog[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bitácora Laboral";
  workbook.created = new Date();
  workbook.modified = new Date();

  // --- SHEET 1: MOVIMIENTOS ---
  const sheet = workbook.addWorksheet("Movimientos", {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  // Title banner rows
  sheet.mergeCells("A1:G1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = "BITÁCORA LABORAL — REGISTRO DE ACTIVIDAD Y MOVIMIENTOS";
  titleCell.font = {
    name: "Segoe UI",
    size: 13,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E1B4B" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 28;

  sheet.mergeCells("A2:G2");
  const subCell = sheet.getCell("A2");
  subCell.value = `Exportado el ${new Date().toLocaleString("es-MX")}  |  Total de movimientos: ${logs.length}`;
  subCell.font = {
    name: "Segoe UI",
    size: 9.5,
    italic: true,
    color: { argb: "FF475569" },
  };
  subCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
  };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(2).height = 20;

  sheet.getRow(3).height = 8;

  // Table Headers (Row 4)
  const headers = [
    { header: "Fecha y Hora", key: "createdAt", width: 22 },
    { header: "Origen", key: "actor", width: 17 },
    { header: "Módulo", key: "entityType", width: 22 },
    { header: "Acción", key: "action", width: 16 },
    { header: "Movimiento", key: "title", width: 42 },
    { header: "Detalles", key: "details", width: 48 },
    { header: "ID Registro", key: "entityId", width: 38 },
  ];

  sheet.columns = headers.map((h) => ({ key: h.key, width: h.width }));

  const headerRow = sheet.getRow(4);
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h.header;
    cell.font = {
      name: "Segoe UI",
      size: 10,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4F46E5" },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
  headerRow.height = 24;

  // Data rows
  logs.forEach((log, index) => {
    const row = sheet.addRow({
      createdAt: new Date(log.createdAt).toLocaleString("es-MX"),
      actor: ACTOR_LABELS[log.actor] ?? log.actor,
      entityType: ENTITY_LABELS[log.entityType] ?? log.entityType,
      action: ACTION_LABELS[log.action] ?? log.action,
      title: log.title,
      details: log.details || "-",
      entityId: log.entityId || "-",
    });

    const isEven = index % 2 === 1;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Segoe UI", size: 9.5, color: { argb: "FF18181B" } };
      cell.alignment = { vertical: "top", wrapText: colNumber === 5 || colNumber === 6 };
      if (isEven) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });

    // Subtle color tint on Action cell (col 4)
    const actionCell = row.getCell(4);
    if (log.action === "error" || log.action === "delete") {
      actionCell.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: true,
        color: { argb: "FFBE123C" },
      };
    } else if (log.action === "complete" || log.action === "create") {
      actionCell.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: true,
        color: { argb: "FF047857" },
      };
    } else if (log.action === "export" || log.action === "notify" || log.action === "generate") {
      actionCell.font = {
        name: "Segoe UI",
        size: 9.5,
        bold: true,
        color: { argb: "FF4338CA" },
      };
    }
  });

  sheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, 4 + logs.length), column: 7 },
  };

  // --- SHEET 2: RESUMEN ---
  const summarySheet = workbook.addWorksheet("Resumen");
  summarySheet.columns = [
    { key: "metric", width: 28 },
    { key: "count", width: 16 },
  ];

  const sTitle = summarySheet.getCell("A1");
  sTitle.value = "Resumen de Actividad por Módulo y Origen";
  sTitle.font = { name: "Segoe UI", size: 12, bold: true, color: { argb: "FF1E1B4B" } };
  summarySheet.mergeCells("A1:B1");

  const byEntity = new Map<string, number>();
  const byActor = new Map<string, number>();
  for (const log of logs) {
    const eLabel = ENTITY_LABELS[log.entityType] ?? log.entityType;
    const aLabel = ACTOR_LABELS[log.actor] ?? log.actor;
    byEntity.set(eLabel, (byEntity.get(eLabel) ?? 0) + 1);
    byActor.set(aLabel, (byActor.get(aLabel) ?? 0) + 1);
  }

  let r = 3;
  summarySheet.getCell(`A${r}`).value = "Módulo";
  summarySheet.getCell(`B${r}`).value = "Movimientos";
  summarySheet.getRow(r).font = { bold: true };
  r++;
  for (const [label, count] of byEntity.entries()) {
    summarySheet.getCell(`A${r}`).value = label;
    summarySheet.getCell(`B${r}`).value = count;
    r++;
  }

  r += 2;
  summarySheet.getCell(`A${r}`).value = "Origen";
  summarySheet.getCell(`B${r}`).value = "Movimientos";
  summarySheet.getRow(r).font = { bold: true };
  r++;
  for (const [label, count] of byActor.entries()) {
    summarySheet.getCell(`A${r}`).value = label;
    summarySheet.getCell(`B${r}`).value = count;
    r++;
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
