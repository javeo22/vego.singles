"use client";
import { useEffect, useRef, useState } from "react";
import { languageLabel, variantLabel } from "@/lib/catalog";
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
    number: string | null;
    condition: string;
    language: string;
    treatment: string;
    outcome: "changed" | "applied" | "review";
    decision: "approved" | "rejected" | null;
    before: number;
    after: number | null;
    reason: string | null;
    source: string | null;
  }>;
};
export function DailyPrices({ canEdit }: { canEdit: boolean }) {
  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [page, setPage] = useState(0);
  const [loadingKey, setLoadingKey] = useState(0),
    [saving, setSaving] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const submitting = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending =
    report?.items.filter(
      (item) =>
        item.after !== null &&
        item.after !== item.before &&
        (item.outcome === "changed" || item.outcome === "review") &&
        !item.decision,
    ) ?? [];
  const card = pending[0];
  const decided = report?.items.filter((item) => item.decision).length ?? 0;
  async function decide(decision: "approved" | "rejected") {
    if (!canEdit || !report || !card || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/store-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dailyDecision",
          release: report.release,
          id: card.id,
          decision,
        }),
      });
      const data = await response.json();
      if (!response.ok || !["approved", "rejected"].includes(data.decision))
        throw new Error(data.error || "No se pudo guardar la decisión.");
      setReport((current) =>
        current?.release === report.release
          ? {
              ...current,
              items: current.items.map((i) =>
                i.id === card.id ? { ...i, decision: data.decision } : i,
              ),
            }
          : current,
      );
      setNotice(
        `${card.name} · ${data.decision === "approved" ? "Precio aprobado" : "Propuesta rechazada"}.`,
      );
      heading.current?.focus();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo guardar. Intenta de nuevo.",
      );
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }
  function reload() {
    setNotice("");
    setError("");
    setState("loading");
    setPage(0);
    setLoadingKey((k) => k + 1);
  }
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
  }, [loadingKey]);
  return (
    <section className="su-progress" aria-label="Precios diarios">
      <h3>
        {report?.automatic ? "Actualización diaria" : "Vista previa diaria"}
      </h3>
      {state === "loading" ? (
        <p role="status">Cargando precios diarios…</p>
      ) : state === "error" ? (
        <p role="alert">
          No se pudo cargar el informe diario.{" "}
          <button onClick={reload}>Reintentar</button>
        </p>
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
          {canEdit && (
            <section className="su-approval" aria-label="Aprobación de precios">
              <div className="su-progress-title">
                <h4 ref={heading} tabIndex={-1}>
                  Aprobar precios
                </h4>
                <span>{pending.length} pendientes</span>
              </div>
              {card ? (
                <>
                  <h4 className="su-card-name">{card.name}</h4>
                  <p>
                    {[
                      card.set,
                      card.number && `#${card.number}`,
                      languageLabel(card.language),
                      variantLabel(card.finish),
                      variantLabel(card.condition),
                      card.treatment !== "standard" && card.treatment,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="su-proposed">
                    Actual <strong>{money(card.before)}</strong> → Propuesto{" "}
                    <strong>{money(card.after!)}</strong>{" "}
                    {card.before > 0 && (
                      <span>
                        (
                        {new Intl.NumberFormat("es-CR", {
                          style: "percent",
                          signDisplay: "always",
                          maximumFractionDigits: 1,
                        }).format((card.after! - card.before) / card.before)}
                        )
                      </span>
                    )}
                  </p>
                  <p>
                    {card.reason}{" "}
                    {card.source && (
                      <a href={card.source} target="_blank" rel="noreferrer">
                        Ver referencia de TCGplayer
                      </a>
                    )}
                  </p>
                  <div className="su-decisions">
                    <button
                      className="button"
                      disabled={saving}
                      onClick={() => decide("approved")}
                    >
                      Aprobar precio
                    </button>
                    <button
                      className="button secondary"
                      disabled={saving}
                      onClick={() => decide("rejected")}
                    >
                      Rechazar propuesta
                    </button>
                  </div>
                  <p>
                    <small>
                      Rechazar conserva el precio actual para esta propuesta
                      diaria.
                    </small>
                  </p>
                </>
              ) : (
                <p>
                  {decided
                    ? "Terminaste las propuestas de este informe."
                    : "Este informe no tiene precios propuestos pendientes."}
                </p>
              )}
              <div role="status">{saving ? "Guardando decisión…" : notice}</div>
              {error && (
                <div role="alert">
                  {error}{" "}
                  <button className="button secondary" onClick={reload}>
                    Recargar cola
                  </button>{" "}
                  {card && (
                    <a href={`/admin/precios?listing=${card.id}`}>
                      Revisar ficha
                    </a>
                  )}
                </div>
              )}
            </section>
          )}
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
                    <p>
                      {item.decision === "approved"
                        ? "Aprobada"
                        : item.decision === "rejected"
                          ? "Rechazada"
                          : item.reason}
                    </p>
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
