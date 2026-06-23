import React from "react";
import { Button, message } from "antd";
import { FileExcelOutlined } from "@ant-design/icons";
import * as XLSX from "xlsx-js-style";

const cleanNumber = (value) => {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n) < 0.000001 ? 0 : n;
};

const formatMoneyValue = (value) => cleanNumber(value);

const safeText = (value) => {
  if (value === null || value === undefined) return "";
  return String(value);
};

const getDisplayOrgText = (value) => {
  const text = safeText(value).trim();
  if (!text) return " - ";
  if (text === " - ") return text;
  return text.replace(/^\s*\d+\s*[-:]?\s*/, "").trim() || text;
};

const getDisplayMonthText = (value) => {
  const text = safeText(value).trim();
  if (!text) return " - ";
  if (text === " - ") return text;
  return text.replace(/^\s*\d{1,2}\s*[-:]?\s*/, "").trim() || text;
};

const getPaymentAmount = (row) => {
  return cleanNumber(row.pay) + cleanNumber(row.trans_in) - cleanNumber(row.trans_out);
};

const getReservedPayAmount = (row) => {
  if (row.reserved_pay !== undefined) return cleanNumber(row.reserved_pay);
  return cleanNumber(row.request) + cleanNumber(row.ch);
};

const getCellValueByColumn = (row, key) => {
  if (key === "payment" || key === "pay_calc") return getPaymentAmount(row);
  if (key === "reserved_pay") return getReservedPayAmount(row);
  return cleanNumber(row[key]);
};

const getMoney = (row, key) => {
  return formatMoneyValue(getCellValueByColumn(row, key));
};

const borderThin = {
  top: { style: "thin", color: { rgb: "000000" } },
  bottom: { style: "thin", color: { rgb: "000000" } },
  left: { style: "thin", color: { rgb: "000000" } },
  right: { style: "thin", color: { rgb: "000000" } },
};

const baseFont = {
  name: "TH Sarabun New",
  sz: 14,
};

const styles = {
  title: {
    font: { ...baseFont, bold: true, sz: 14 },
    alignment: { horizontal: "center", vertical: "center" },
  },
  subtitle: {
    font: { ...baseFont, bold: true, sz: 14 },
    alignment: { horizontal: "center", vertical: "center" },
  },
  rightNote: {
    font: { ...baseFont, sz: 14 },
    alignment: { horizontal: "right", vertical: "center" },
  },
  header: {
    font: { ...baseFont, bold: true, sz: 14 },
    alignment: {
      horizontal: "center",
      vertical: "center",
      wrapText: true,
    },
    fill: { fgColor: { rgb: "FFFFFF" } },
    border: borderThin,
  },
  text: {
    font: baseFont,
    alignment: {
      horizontal: "left",
      vertical: "top",
      wrapText: true,
    },
    border: borderThin,
  },
  textCenter: {
    font: baseFont,
    alignment: {
      horizontal: "center",
      vertical: "center",
      wrapText: true,
    },
    border: borderThin,
  },
  money: {
    font: baseFont,
    alignment: {
      horizontal: "right",
      vertical: "center",
    },
    border: borderThin,
    numFmt: "#,##0.00",
  },
  groupPlan: {
    font: { ...baseFont, bold: true },
    alignment: { horizontal: "left", vertical: "top", wrapText: true },
    fill: { fgColor: { rgb: "FFFFFF" } },
    border: borderThin,
  },
  groupProduct: {
    font: { ...baseFont, bold: true },
    alignment: { horizontal: "left", vertical: "top", wrapText: true },
    fill: { fgColor: { rgb: "FFFFFF" } },
    border: borderThin,
  },
  groupMain: {
    font: { ...baseFont, bold: true },
    alignment: { horizontal: "left", vertical: "top", wrapText: true },
    fill: { fgColor: { rgb: "FFFFFF" } },
    border: borderThin,
  },
  groupSub: {
    font: { ...baseFont, bold: true },
    alignment: { horizontal: "left", vertical: "top", wrapText: true },
    fill: { fgColor: { rgb: "FFFFFF" } },
    border: borderThin,
  },
  groupBudget: {
    font: { ...baseFont, bold: true },
    alignment: { horizontal: "left", vertical: "top", wrapText: true },
    fill: { fgColor: { rgb: "FFFFFF" } },
    border: borderThin,
  },
  total: {
    font: { ...baseFont, bold: true },
    alignment: {
      horizontal: "center",
      vertical: "center",
      wrapText: true,
    },
    fill: { fgColor: { rgb: "F3F4F6" } },
    border: borderThin,
  },
};

const getGroupStyle = (level) => {
  if (level === "plan") return styles.groupPlan;
  if (level === "product") return styles.groupProduct;
  if (level === "main_activity") return styles.groupMain;
  if (level === "sub_activity") return styles.groupSub;
  if (level === "budget") return styles.groupBudget;
  return styles.text;
};

const getIndentText = (level) => {
  if (level === "plan") return "";
  if (level === "product") return " ";
  if (level === "main_activity") return "  ";
  if (level === "sub_activity") return "    ";
  if (level === "budget") return "     ";
  if (level === "item") return "       ";
  return "";
};

const buildCodeNameText = (row, fallbackLabel = "") => {
  const indent = getIndentText(row.level);
  const label = safeText(row.label || fallbackLabel);
  const codeDisplay = safeText(row.codeDisplay);
  //const rawCode = safeText(row.codeDisplay);
  //const codeDisplay = rawCode && rawCode !== '-' ? `รหัสงบประมาณ บก.ทท. ${rawCode}` : '-';
  const name = safeText(row.name);
  const prefixText = [label, codeDisplay].filter(Boolean).join(" ");

  if (row.level === "item") {
    const firstLine = prefixText ? `${indent} รหัสงบประมาณ บก.ทท. ${prefixText.replace('-', '')}`.trimEnd() : "";
    const secondLine = name ? `${indent}${name}`.trimEnd() : "";
    return [firstLine, secondLine].filter(Boolean).join("\n");
  }

  const fullText = [prefixText, name].filter(Boolean).join(" ");
  return `${indent}${fullText}`.trimEnd();
};

const getReportConfig = (reportTitle) => {
  const title = safeText(reportTitle || "งป.06");
  const isReserved = title.includes("07");

  if (isReserved) {
    return {
      code: "07",
      sheetName: "งป.07",
      rightNote: "งป.07(สปช.32-00-0)",
      filePrefix: "budget-ctrl-07",
      titleText: "รายงานข้อมูลเงินกันไว้จ่ายงบประมาณรายจ่ายประจำปีงบประมาณ พ.ศ.",
      nameHeader: "รายการ",
    };
  }

  return {
    code: "06",
    sheetName: "งป.06",
    rightNote: "งป.06(สปช.31-00-0)",
    filePrefix: "budget-ctrl-06",
    titleText: "รายงานสถานภาพการใช้จ่ายงบประมาณรายจ่ายประจำปีงบประมาณ พ.ศ.",
    nameHeader: "แผนงาน/ผลผลิต/กิจกรรมหลัก/กิจกรรมรอง/รายการ",
  };
};

const buildReportRows = ({
  rows,
  moneyColumns,
  showGroupMoney,
  showTotalRow,
  totalMoney,
  hideSequencedRows,
}) => {
  const aoa = [];
  const meta = [];

  rows.forEach((row) => {
    const isItem = row.level === "item";
    const shouldShowMoney = isItem || showGroupMoney;
    const line = [];

    if (!hideSequencedRows) {
      line.push(isItem ? row.itemSeq || "" : "");
    }

    line.push(buildCodeNameText(row, "รายการ"));

    moneyColumns.forEach((col) => {
      line.push(shouldShowMoney ? getMoney(row, col.key) : "");
    });

    aoa.push(line);
    meta.push({ type: "row", level: row.level, row });
  });

  if (showTotalRow) {
    const line = [];

    if (!hideSequencedRows) line.push("");
    line.push("รวม");

    moneyColumns.forEach((col) => {
      line.push(cleanNumber(totalMoney[col.key]));
    });

    aoa.push(line);
    meta.push({ type: "total" });
  }

  return { aoa, meta };
};

const buildHeaderRows = ({
  year,
  displayYear,
  org,
  month,
  moneyColumns,
  hideSequencedRows,
  reportConfig,
  colCount,
}) => {
  const blank = Array.from({ length: colCount }, () => "");
  const titleRow = Array.from({ length: colCount }, () => "");
  titleRow[0] = `${reportConfig.titleText} ${year}`;

  const orgRow = Array.from({ length: colCount }, () => "");
  orgRow[0] = `ของ ${getDisplayOrgText(org)}`;
  orgRow[colCount - 1] = reportConfig.rightNote;

  const dateRow = Array.from({ length: colCount }, () => "");
  dateRow[0] = `ณ วันที่      เดือน ${getDisplayMonthText(month)} พ.ศ. ${displayYear}`;

  const columnHeader = [];
  if (!hideSequencedRows) columnHeader.push("ลำดับ");
  columnHeader.push(reportConfig.nameHeader);
  moneyColumns.forEach((col) => {
    columnHeader.push(col.subTitle ? `${col.title}\n${col.subTitle}` : col.title);
  });

  return [blank, titleRow, orgRow, dateRow, columnHeader];
};




export default function BudgetCtrlExportExcel({
  rows = [],
  moneyColumns = [],
  totalMoney = {},
  showTotalRow = true,
  showGroupMoney = false,
  rawData = null,
  budgetYear = "2569",
  orgId = "",
  toMonth = "",
  displayOrgName = "",
  displayMonthName = "",
  hideSequencedRows = false,
  reportTitle = "งป.06",
  disabled = false,
}) {
  const handleExport = () => {
    const reportConfig = getReportConfig(reportTitle);
    const year = safeText(rawData?.budget_year || budgetYear || "2569");
    const org = safeText(displayOrgName || rawData?.org_id || orgId || "");
    const month = safeText(displayMonthName || rawData?.to_month || toMonth || "");
    const selectedMonth = safeText(toMonth || rawData?.to_month).trim();

     /* if (!selectedMonth) {
        message.warning("กรุณาเลือกเดือนก่อน Export Excel");
        return;
      }*/
    const isFiscalNextYear =
      month.includes("10") ||
      month.includes("11") ||
      month.includes("12") ||
      month.includes("ตุลาคม") ||
      month.includes("พฤศจิกายน") ||
      month.includes("ธันวาคม");

    const numericYear = Number(year);
    const displayYear = isFiscalNextYear && Number.isFinite(numericYear) ? numericYear - 1 : year;

    const colCount = (hideSequencedRows ? 1 : 2) + moneyColumns.length;

    const headerRows = buildHeaderRows({
      year,
      displayYear,
      org,
      month,
      moneyColumns,
      hideSequencedRows,
      reportConfig,
      colCount,
    });

    const { aoa: bodyRows, meta: bodyMeta } = buildReportRows({
      rows,
      moneyColumns,
      showGroupMoney,
      showTotalRow,
      totalMoney,
      hideSequencedRows,
    });

    const aoa = [...headerRows, ...bodyRows];
    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    const lastCol = colCount - 1;
    const rightNoteCol = lastCol;

    worksheet["!merges"] = [
      { s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: Math.max(0, lastCol - 1) } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: Math.max(0, lastCol - 1) } },
    ];

    const cols = [];
    if (!hideSequencedRows) cols.push({ wch: 6 });
    cols.push({ wch: reportConfig.code === "07" ? 70 : 55 });
    moneyColumns.forEach((col) => {
      if (col.key === "net" || col.key === "total_net") cols.push({ wch: 18 });
      else if (col.key === "reserved_pay" || col.key === "pay_calc") cols.push({ wch: 18 });
      else cols.push({ wch: 14 });
    });
    worksheet["!cols"] = cols;

    const nameColumnIndex = hideSequencedRows ? 0 : 1;
    worksheet["!rows"] = aoa.map((row, index) => {
      if (index === 0) return { hpt: 8 };
      if (index >= 1 && index <= 3) return { hpt: 24 };
      if (index === 4) return { hpt: 34 };

      const detailText = safeText(row?.[nameColumnIndex]);
      return detailText.includes("\n") ? { hpt: 60 } : { hpt: 24 };
    });

    const range = XLSX.utils.decode_range(worksheet["!ref"]);

    for (let r = range.s.r; r <= range.e.r; r += 1) {
      for (let c = range.s.c; c <= range.e.c; c += 1) {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        if (!worksheet[cellRef]) {
          worksheet[cellRef] = { t: "s", v: "" };
        }

        if (r === 1) {
          worksheet[cellRef].s = styles.title;
        } else if (r === 2 || r === 3) {
          worksheet[cellRef].s = c === rightNoteCol ? styles.rightNote : styles.subtitle;
        } else if (r === 4) {
          worksheet[cellRef].s = styles.header;
        } else if (r >= 5) {
          const meta = bodyMeta[r - 5];
          const moneyStartCol = hideSequencedRows ? 1 : 2;

          if (meta?.type === "total") {
            worksheet[cellRef].s = c >= moneyStartCol ? styles.money : styles.total;
          } else if (!hideSequencedRows && c === 0) {
            worksheet[cellRef].s = styles.textCenter;
          } else if (c === nameColumnIndex) {
            worksheet[cellRef].s = meta?.row ? getGroupStyle(meta.row.level) : styles.text;
          } else {
            worksheet[cellRef].s = c >= moneyStartCol ? styles.money : styles.text;
          }
        }
      }
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, reportConfig.sheetName);

    const fileOrg = safeText(rawData?.org_id || orgId || "ALL") || "ALL";
    const fileMonth = safeText(rawData?.to_month || toMonth || "ALL") || "ALL";

    XLSX.writeFile(workbook, `${reportConfig.filePrefix}-${year}-${fileOrg}-${fileMonth}.xlsx`);
  };

  return (
    <Button
      icon={<FileExcelOutlined />}
      onClick={handleExport}
      disabled={disabled || rows.length === 0}
    >
      Export Excel
    </Button>
  );
}
