"use client";
import { useRef, useState } from "react";
import { previewCollectrUpload } from "@/lib/operations/import-csv";

export type UploadFile = { name: string; text: string; rows: number };
export function CollectrUpload({
  disabled,
  file,
  onFile,
}: {
  disabled: boolean;
  file: UploadFile | null;
  onFile: (value: UploadFile | null) => void;
}) {
  const version = useRef(0);
  const [error, setError] = useState(""),
    [reading, setReading] = useState(false),
    [dragging, setDragging] = useState(false);
  async function select(files: FileList | null) {
    if (disabled || !files?.length) return;
    const current = ++version.current;
    const selected = files[0];
    onFile(null);
    setError("");
    setReading(true);
    try {
      if (files.length !== 1)
        throw new Error("Selecciona un solo archivo CSV.");
      if (!/\.csv$/i.test(selected.name))
        throw new Error(
          "Selecciona un archivo .csv de Collectr o usa la plantilla.",
        );
      if (selected.size > 2_000_000) throw new Error("El archivo supera 2 MB.");
      const text = await selected.text();
      const rows = previewCollectrUpload(text);
      if (current === version.current)
        onFile({ name: selected.name, text, rows });
    } catch (e) {
      if (current === version.current)
        setError(
          e instanceof Error ? e.message : "No se pudo leer el archivo.",
        );
    } finally {
      if (current === version.current) setReading(false);
    }
  }
  return (
    <div>
      <p>
        Exporta tu inventario de Collectr en CSV o{" "}
        <a href="/plantilla-inventario.csv" download>
          descarga la plantilla CSV
        </a>{" "}
        y completa una fila por variante.
      </p>
      <details>
        <summary>Cómo llenar la plantilla</summary>
        <p>
          En <b>Portfolio Name</b>, escribe el nombre de tu inventario. Usa{" "}
          <b>Category</b> para el juego, <b>Set</b> para la colección y{" "}
          <b>Product Name</b> para el nombre completo de la variante.
        </p>
        <p>
          Conserva el número impreso en <b>Card Number</b>. Indica el acabado en{" "}
          <b>Variance</b> (por ejemplo, Foil), la condición en{" "}
          <b>Card Condition</b> y las copias en <b>Quantity</b>. Para cartas en
          stock, escribe <b>false</b> en <b>Watchlist</b>.
        </p>
      </details>
      <div
        className="su-upload su-drop"
        data-dragging={dragging}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void select(e.dataTransfer.files);
        }}
      >
        <label htmlFor="collectr-upload">
          Arrastra el CSV aquí o selecciona un archivo
        </label>
        <input
          id="collectr-upload"
          aria-label="CSV de Collectr"
          type="file"
          accept=".csv,text/csv"
          disabled={disabled}
          onChange={(e) => {
            void select(e.target.files);
            e.target.value = "";
          }}
        />
        <small>Hasta 2 MB y 5.000 filas.</small>
      </div>
      <p role="status">
        {reading
          ? "Leyendo archivo…"
          : file
            ? `${file.name} · ${file.rows} ${file.rows === 1 ? "fila lista" : "filas listas"} para importar.`
            : ""}
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
