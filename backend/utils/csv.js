"use strict";

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel cells starting with =, +, -, @, tab, CR).
 */
const sanitizeSpreadsheetCell = (val) => {
  if (val === null || val === undefined) return "";
  const str = typeof val === "object" ? JSON.stringify(val) : String(val);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
};

const escapeCsv = (val) => {
  const safe = sanitizeSpreadsheetCell(val);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

module.exports = { sanitizeSpreadsheetCell, escapeCsv };
