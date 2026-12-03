"use client";
import { useEffect, useState } from "react";
import { money } from "./shared";

type Report = {
  release: string;
  automatic: boolean;
  changed: number;
  unchanged: number;
  review: number;
  items: Array<{
    id: string;
    name: string;
    set: string;
    finish: string;
    before: number;
    after: number | null;
    reason: string | null;
    source: string | null;
  }>;
};
export function DailyPrices() {
  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/store-update?daily=1", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setReport(data);
          setState("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("error");
      });
    return () => controller.abort();
  }, []);
  return (
    <section className="su-progress" aria-label="Precios diarios">
      <h3>
        {report?.automatic ? "Actualización diaria" : "Vista previa diaria"}
      </h3>
      {state === "loading" ? (
        <p role="status">Cargando precios diarios…</p>
      ) : state === "error" ? (
        <p role="alert">No se pudo cargar el informe diario.</p>
      ) : !report ? (
        <p>Aún no hay una consulta diaria completada.</p>
      ) : (
        <>
          <p>
            Archivo de mercado del{" "}
            {new Date(report.release).toLocaleString("es-CR", {
              timeZone: "America/Costa_Rica",
            })}{" "}
            · Cartas publicadas con stock disponible.
          </p>
          <div className="su-stats">
            <div>
              <strong>{report.changed}</strong>
              <span>
                {report.automatic ? "Actualizadas" : "Cambiarían de precio"}
              </span>
            </div>
            <div>
              <strong>{report.unchanged}</strong>
              <span>Sin cambios</span>
            </div>
            <div>
              <strong>{report.review}</strong>
              <span>Para revisar</span>
            </div>
          </div>
          {report.items.length > 0 && (
            <details>
              <summary>Ver cartas y fuentes</summary>
              {report.items.slice(page * 10, page * 10 + 10).map((item) => (
                <article className="su-exception" key={item.id}>
                  <div>
                    <h4>{item.name}</h4>
                    <p>
                      {item.set} · {item.finish}
                    </p>
                    <p>{item.reason}</p>
                  </div>
                  <div className="su-price-change">
                    <span>{money(item.before)}</span>
                    <strong>
                      {item.after === null
                        ? "Sin propuesta"
                        : `→ ${money(item.after)}`}
                    </strong>
                  </div>
                  <div>
                    {item.source && (
                      <p>
                        <a href={item.source} target="_blank" rel="noreferrer">
                          TCGplayer
                        </a>
                      </p>
                    )}
                    <a href={`/admin/precios?listing=${item.id}`}>
                      Revisar carta
                    </a>
                  </div>
                </article>
              ))}
              {report.items.length > 10 && (
                <nav
                  className="su-pages"
                  aria-label="Páginas del informe diario"
                >
                  <button disabled={!page} onClick={() => setPage(page - 1)}>
                    Anterior
                  </button>
                  <span>
                    {page + 1} / {Math.ceil(report.items.length / 10)}
                  </span>
                  <button
                    disabled={(page + 1) * 10 >= report.items.length}
                    onClick={() => setPage(page + 1)}
                  >
                    Siguiente
                  </button>
                </nav>
              )}
            </details>
          )}
        </>
      )}
    </section>
  );
}
