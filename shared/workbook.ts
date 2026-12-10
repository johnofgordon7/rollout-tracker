// Reads an .xlsx with SheetJS (cellDates on) into the plain row arrays the sync port expects.
import * as XLSX from "xlsx";
import type { Workbook, Cell } from "./sync";

export function readWorkbook(buf: ArrayBuffer | Uint8Array): Workbook {
  const wb = XLSX.read(buf instanceof Uint8Array ? buf : new Uint8Array(buf), { type: "array", cellDates: true, dense: false });
  return {
    sheetNames: wb.SheetNames,
    rows: (name: string) => {
      const ws = wb.Sheets[name];
      if (!ws || !ws["!ref"]) return [];
      const r = XLSX.utils.decode_range(ws["!ref"]);
      // Always start at A1 so column positions match openpyxl's (header row is row 1, column A is index 0).
      return XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: true, range: { s: { r: 0, c: 0 }, e: r.e } });
    },
  };
}
