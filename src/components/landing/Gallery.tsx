import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { caseLooks } from "@/lib/media";

type Case = { before: string; after: string };

const SWIPE_THRESHOLD = 48;

export function Gallery() {
  const { t, dir } = useI18n();
  const rtl = dir === "rtl";
  const [index, setIndex] = useState(0);
  const dragStart = useRef<number | null>(null);

  const cases: Case[] = caseLooks;
  const total = cases.length;

  if (total === 0) return null;

  const clamped = Math.min(index, total - 1);

  // step(+1) always moves to the next case, whatever the writing direction.
  const step = (delta: number) => {
    setIndex((current) => Math.min(Math.max(current + delta, 0), total - 1));
  };

  const onPointerDown = (event: React.PointerEvent) => {
    dragStart.current = event.clientX;
  };

  const onPointerUp = (event: React.PointerEvent) => {
    if (dragStart.current == null) return;
    const delta = event.clientX - dragStart.current;
    dragStart.current = null;
    if (Math.abs(delta) < SWIPE_THRESHOLD) return;
    // Dragging left reveals the next case in LTR, and the previous one in RTL.
    const forward = rtl ? delta > 0 : delta < 0;
    step(forward ? 1 : -1);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const physical = event.key === "ArrowLeft" ? -1 : 1;
    step(rtl ? -physical : physical);
  };

  return (
    <section id="results" className="section-pad">
      <div className="container-page">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {t("navResults")}
          </p>
          <h2 className="mt-3 text-3xl tracking-tight text-foreground md:text-4xl">
            {t("resultsTitle")}
          </h2>
          <p className="mt-3 text-base text-muted-foreground">{t("resultsSubtitle")}</p>
        </div>

        <div
          className="relative mt-10"
          role="region"
          aria-roledescription="carousel"
          aria-label={t("navResults")}
          tabIndex={0}
          onKeyDown={onKeyDown}
        >
          <div
            className="overflow-hidden rounded-[1.75rem]"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (dragStart.current = null)}
            style={{ touchAction: "pan-y" }}
          >
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{
                transform: `translateX(${(rtl ? 1 : -1) * clamped * 100}%)`,
              }}
            >
              {cases.map((item, i) => (
                <figure
                  key={i}
                  className="card-soft w-full min-w-full shrink-0 overflow-hidden p-0"
                  aria-hidden={i !== clamped}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2">
                    <div className="relative aspect-[4/3]">
                      <img
                        src={item.before}
                        alt={`${t("resultsBefore")} — ${t("resultsCase")} ${i + 1}`}
                        loading={i === 0 ? "eager" : "lazy"}
                        draggable={false}
                        className="absolute inset-0 h-full w-full select-none object-cover"
                      />
                      <span className="absolute top-2 left-2 rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-deep">
                        {t("resultsBefore")}
                      </span>
                    </div>
                    <div className="relative aspect-[4/3]">
                      <img
                        src={item.after}
                        alt={`${t("resultsAfter")} — ${t("resultsCase")} ${i + 1}`}
                        loading="lazy"
                        draggable={false}
                        className="absolute inset-0 h-full w-full select-none object-cover"
                      />
                      <span className="absolute top-2 right-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
                        {t("resultsAfter")}
                      </span>
                    </div>
                  </div>
                  <figcaption className="flex items-center justify-between p-3 text-xs text-deep/70">
                    <span>
                      {t("resultsCase")} #{i + 1}
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {i + 1} / {total}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>

          {total > 1 && (
            <>
              <button
                type="button"
                aria-label={t("carouselPrev")}
                onClick={() => step(rtl ? 1 : -1)}
                disabled={rtl ? clamped === total - 1 : clamped === 0}
                className="absolute top-1/2 left-2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-card/95 text-deep shadow-[var(--shadow-elevated)] transition hover:bg-card disabled:pointer-events-none disabled:opacity-0 md:-left-4"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label={t("carouselNext")}
                onClick={() => step(rtl ? -1 : 1)}
                disabled={rtl ? clamped === 0 : clamped === total - 1}
                className="absolute top-1/2 right-2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-card/95 text-deep shadow-[var(--shadow-elevated)] transition hover:bg-card disabled:pointer-events-none disabled:opacity-0 md:-right-4"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              <div className="mt-5 flex items-center justify-center gap-2">
                {cases.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`${t("resultsCase")} ${i + 1}`}
                    aria-current={i === clamped}
                    onClick={() => setIndex(i)}
                    className={`h-2 rounded-full transition-all ${
                      i === clamped ? "w-6 bg-primary" : "w-2 bg-deep/20 hover:bg-deep/40"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
