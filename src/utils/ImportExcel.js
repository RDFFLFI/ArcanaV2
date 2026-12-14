import ExcelJS from "exceljs";

export const BEGINNING_BALANCE_HEADERS = ["Customer Code", "Quantity"];

const normalizeHeader = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

const CUSTOMER_CODE_HEADERS = ["customercode", "code", "customerno", "customer"];
const QUANTITY_HEADERS = ["quantity", "qty"];

// Unwraps formula results, rich text and hyperlinks into a plain value.
const getCellValue = (cell) => {
  const value = cell?.value;

  if (value === null || value === undefined) return "";
  if (typeof value !== "object" || value instanceof Date) return value;
  if ("result" in value) return value.result ?? "";
  if (Array.isArray(value.richText)) {
    return value.richText.map((part) => part.text).join("");
  }
  if ("text" in value) return value.text;

  return "";
};

/**
 * Reads the first worksheet of an .xlsx file into beginning balance rows.
 * The header row must contain "Customer Code" and "Quantity" columns
 * (case/spacing insensitive). Falls back to columns A and B if not found.
 *
 * Returns { rows, errors } where rows are { rowNumber, customerCode, quantity }
 * and errors are { rowNumber, message }.
 */
export const parseBeginningBalanceExcel = async (file) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error("The uploaded file has no worksheets.");
  }

  let codeColumn = 1;
  let quantityColumn = 2;

  sheet.getRow(1).eachCell((cell, columnNumber) => {
    const header = normalizeHeader(getCellValue(cell));
    if (CUSTOMER_CODE_HEADERS.includes(header)) codeColumn = columnNumber;
    if (QUANTITY_HEADERS.includes(header)) quantityColumn = columnNumber;
  });

  const rows = [];
  const errors = [];
  const seenCodes = new Map();

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    const customerCode = String(getCellValue(row.getCell(codeColumn))).trim();
    const rawQuantity = getCellValue(row.getCell(quantityColumn));

    // Skip fully blank rows
    if (!customerCode && String(rawQuantity).trim() === "") return;

    const quantity = Number(String(rawQuantity).replace(/,/g, "").trim());

    if (!customerCode) {
      errors.push({ rowNumber, message: "Customer code is required." });
      return;
    }

    if (String(rawQuantity).trim() === "" || Number.isNaN(quantity)) {
      errors.push({
        rowNumber,
        message: `Quantity for customer ${customerCode} must be a number.`,
      });
      return;
    }

    if (quantity < 0) {
      errors.push({
        rowNumber,
        message: `Quantity for customer ${customerCode} cannot be negative.`,
      });
      return;
    }

    if (seenCodes.has(customerCode)) {
      errors.push({
        rowNumber,
        message: `Customer ${customerCode} is duplicated (also on row ${seenCodes.get(
          customerCode
        )}).`,
      });
      return;
    }

    seenCodes.set(customerCode, rowNumber);
    rows.push({ rowNumber, customerCode, quantity });
  });

  return { rows, errors };
};

export const downloadBeginningBalanceTemplate = async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Beginning Balance");

  sheet.columns = [
    { key: "customerCode", width: 20, style: { numFmt: "@" } },
    { key: "quantity", width: 15 },
  ];
  sheet.addRow(BEGINNING_BALANCE_HEADERS);

  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFD3D3D3" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "Beginning_Balance_Template.xlsx");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};
