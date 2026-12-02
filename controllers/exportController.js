const ExcelJS = require("exceljs");
const db = require("../db");

function makeSheetName(name, loadId, usedNames) {
  const cleanedName = String(name || `Lampu ${loadId}`)
    .replace(/[\\/*?:[\]]/g, "")
    .replace(/^'+|'+$/g, "")
    .trim()
    .slice(0, 31) || `Lampu ${loadId}`;

  let sheetName = cleanedName;
  let suffixNumber = 2;
  while (usedNames.has(sheetName.toLowerCase())) {
    const suffix = ` (${suffixNumber})`;
    sheetName = `${cleanedName.slice(0, 31 - suffix.length)}${suffix}`;
    suffixNumber += 1;
  }
  usedNames.add(sheetName.toLowerCase());
  return sheetName;
}

exports.exportMonthlyExcel = async (req, res) => {
  const month = req.query.month;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || "")) {
    return res.status(400).json({ message: "Parameter month wajib berformat YYYY-MM" });
  }

  try {
    const [rows] = await db.query(
      `
        SELECT
          pr.load_id,
          l.name AS load_name,
          DATE_FORMAT(pr.created_at, '%Y-%m-%d') AS reading_date,
          pr.voltage,
          pr.current,
          pr.power,
          pr.energy,
          pr.total_energy,
          (
            SELECT p0.energy
            FROM power_readings p0
            WHERE p0.load_id = pr.load_id
              AND p0.created_at < ?
              AND p0.energy IS NOT NULL
            ORDER BY p0.created_at DESC, p0.id DESC
            LIMIT 1
          ) AS prior_energy,
          pr.frequency,
          pr.power_factor,
          TIME_FORMAT(pr.created_at, '%H:%i:%s') AS reading_time
        FROM power_readings pr
        INNER JOIN loads l ON l.id = pr.load_id
        WHERE pr.created_at >= ?
          AND pr.created_at < DATE_ADD(?, INTERVAL 1 MONTH)
        ORDER BY pr.load_id ASC, pr.created_at ASC, pr.id ASC
      `,
      [`${month}-01`, `${month}-01`, `${month}-01`],
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: `Tidak ada data konsumsi untuk bulan ${month}` });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SEMS";
    workbook.subject = `Laporan konsumsi listrik ${month}`;
    workbook.created = new Date();

    const usedSheetNames = new Set();
    let currentLoadId = null;
    let worksheet = null;
    let totalEnergy = 0;
    let powerTotal = 0;
    let powerCount = 0;
    let previousEnergy = null;
    let previousEnergyDate = null;
    let previousEnergyMode = null;
    let legacyEnergyToday = 0;

    const finishWorksheet = () => {
      if (!worksheet) return;
      const averagePower = powerCount ? powerTotal / powerCount : 0;
      const summaryRow = worksheet.addRow([
        null,
        "Total energi (kWh) / rata-rata daya (W)",
        null,
        null,
        averagePower,
        totalEnergy,
      ]);
      summaryRow.font = { bold: true };
      summaryRow.getCell(5).numFmt = "0.00";
      summaryRow.getCell(6).numFmt = "0.0000";
    };

    for (const row of rows) {
      if (row.load_id !== currentLoadId) {
        finishWorksheet();
        currentLoadId = row.load_id;
        worksheet = workbook.addWorksheet(makeSheetName(row.load_name, row.load_id, usedSheetNames));
        worksheet.columns = [
          { header: "Tanggal", key: "date", width: 14 },
          { header: "Nama Lampu", key: "name", width: 24 },
          { header: "Tegangan (V)", key: "voltage", width: 16 },
          { header: "Arus (A)", key: "current", width: 14 },
          { header: "Daya (W)", key: "power", width: 14 },
          { header: "Energi (kWh)", key: "energy", width: 16 },
          { header: "Frekuensi (Hz)", key: "frequency", width: 18 },
          { header: "Power Factor", key: "powerFactor", width: 16 },
          { header: "Waktu", key: "time", width: 14 },
        ];
        worksheet.getRow(1).font = { bold: true };
        totalEnergy = 0;
        powerTotal = 0;
        powerCount = 0;
        previousEnergy = null;
        previousEnergyDate = null;
        previousEnergyMode = null;
        legacyEnergyToday = 0;
      }

      worksheet.addRow([
        row.reading_date,
        row.load_name,
        row.voltage,
        row.current,
        row.power,
        row.energy,
        row.frequency,
        row.power_factor,
        row.reading_time,
      ]);
      if (row.energy !== null && row.energy !== undefined && Number.isFinite(Number(row.energy))) {
        const readingDate = row.reading_date;
        const currentEnergy = Number(row.energy);
        const normalized = row.total_energy !== null && row.total_energy !== undefined;
        let energyDelta = 0;

        if (normalized) {
          if (previousEnergyMode === "normalized" && previousEnergyDate === readingDate) {
            energyDelta = Math.max(0, currentEnergy - previousEnergy);
          } else if (previousEnergyMode === "legacy" && previousEnergyDate === readingDate) {
            energyDelta = Math.max(0, currentEnergy - legacyEnergyToday);
          } else {
            energyDelta = currentEnergy;
          }
        } else if (previousEnergyMode === "legacy" && previousEnergy !== null) {
          energyDelta = currentEnergy >= previousEnergy
            ? currentEnergy - previousEnergy
            : currentEnergy;
        } else if (previousEnergyMode !== "normalized") {
          const baseline = Number(row.prior_energy) || 0;
          energyDelta = currentEnergy >= baseline
            ? currentEnergy - baseline
            : currentEnergy;
        }

        totalEnergy += energyDelta;
        if (!normalized) {
          legacyEnergyToday = previousEnergyDate === readingDate
            ? legacyEnergyToday + energyDelta
            : energyDelta;
        }
        previousEnergy = currentEnergy;
        previousEnergyDate = readingDate;
        previousEnergyMode = normalized ? "normalized" : "legacy";
      }
      if (row.power !== null && row.power !== undefined && Number.isFinite(Number(row.power))) {
        powerTotal += Number(row.power);
        powerCount += 1;
      }
    }
    finishWorksheet();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="laporan-konsumsi-${month}.xlsx"`,
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error("Gagal mengekspor laporan Excel:", error);
    if (res.headersSent) return res.destroy(error);
    return res.status(500).json({ message: "Gagal mengekspor laporan Excel" });
  }
};
