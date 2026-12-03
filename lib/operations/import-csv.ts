import { maxImportRows } from "./collectr";
export function normalize(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}
// RFC 4180 quoting, including escaped quotes and multiline cells; TSV paste uses the same parser.
export function parseDelimited(text: string): string[][] {
  const delimiter = text.split(/\r?\n/, 1)[0].includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("Hay una celda con comillas sin cerrar");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function requireCollectrColumns(headers: string[]) {
  const normalized = headers.map(normalize);
  const missing = [
    "Portfolio Name",
    "Category",
    "Product Name",
    "Variance",
  ].filter((column) => !normalized.includes(normalize(column)));
  if (missing.length)
    throw new Error(
      `Faltan columnas de Collectr: ${missing.join(", ")}. Usa la plantilla o el CSV exportado.`,
    );
}
export function previewCollectrUpload(text: string) {
  const [headers, ...rows] = parseDelimited(text);
  if (!headers || !rows.length)
    throw new Error("Incluye encabezados y al menos una carta.");
  requireCollectrColumns(headers);
  if (new Set(headers.map(normalize)).size !== headers.length)
    throw new Error("Los encabezados deben ser únicos.");
  if (rows.length > maxImportRows)
    throw new Error(`Importa un máximo de ${maxImportRows} filas por lote.`);
  return rows.length;
}
