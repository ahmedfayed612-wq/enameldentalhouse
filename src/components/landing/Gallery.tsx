import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { carouselImages } from "@/lib/media";

const SWIPE_THRESHOLD = 48;

/**
 * Before/after carousel. Each image is a finished composition (before on top,
 * after below) provided by the clinic, so a slide shows one image as-is.
 */
export function Gallery() {
  const { t, dir } = useI18n();
  const rtl = dir === "rtl";
  const [index, setIndex] = useState(0);
  const dragStart = useRef<number | null>(null);

  const images = carouselImages;
  const total = images.length;

  if (total === 0) return null;

  const clamped = Math.min(index, total - 1);

  // step(+1) always moves to the next image, whatever the writing direction.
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
    // Dragging left reveals the next image in LTR, and the previous one in RTL.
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

        <div className="mx-auto mt-10 w-full max-w-[640px]">
          <div
            className="relative"
            role="region"
            aria-roledescription="carousel"
            aria-label={t("navResults")}
            tabIndex={0}
            onKeyDown={onKeyDown}
          >
            <div
              className="overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-[var(--shadow-soft)]"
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
                {images.map((src, i) => (
                  <figure
                    key={i}
                    className="w-full min-w-full shrink-0"
                    aria-hidden={i !== clamped}
                  >
                    <img
                      src={src}
                      alt={`${t("resultsTitle")} — ${t("resultsCase")} ${i + 1}`}
                      loading={i === 0 ? "eager" : "lazy"}
                      draggable={false}
                      className="block h-auto max-h-[72vh] w-full select-none bg-white object-contain"
                      style={{ cursor: total > 1 ? "grab" : undefined }}
                    />
                  </figure>
                ))}
              </div>
            </div>

            {total > 1 && (() => {
              // In RTL the "next" slide sits to the left, so the physical
              // arrow direction and the action are mirrored.
              const leftAction = rtl ? 1 : -1;
              const rightAction = -leftAction;
              const canGo = (delta: number) =>
                delta > 0 ? clamped < total - 1 : clamped > 0;

              return (
                <>
                  <button
                    type="button"
                    aria-label={leftAction > 0 ? t("carouselNext") : t("carouselPrev")}
                    onClick={() => step(leftAction)}
                    disabled={!canGo(leftAction)}
                    className="absolute top-1/2 left-3 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-card/95 text-deep shadow-[var(--shadow-elevated)] transition hover:bg-card disabled:pointer-events-none disabled:opacity-0"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={rightAction > 0 ? t("carouselNext") : t("carouselPrev")}
                    onClick={() => step(rightAction)}
                    disabled={!canGo(rightAction)}
                    className="absolute top-1/2 right-3 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-card/95 text-deep shadow-[var(--shadow-elevated)] transition hover:bg-card disabled:pointer-events-none disabled:opacity-0"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              );
            })()}
          </div>

          {total > 1 && (
            <div className="mt-4 flex items-center gap-4">
              <div className="flex flex-1 items-center justify-center gap-2.5 overflow-x-auto pb-1">
                {images.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`${t("resultsCase")} ${i + 1}`}
                    aria-current={i === clamped}
                    className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition sm:h-16 sm:w-16 ${
                      i === clamped
                        ? "border-primary opacity-100"
                        : "border-transparent opacity-55 hover:opacity-90"
                    }`}
                  >
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className="block h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
              <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
                {clamped + 1} / {total}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
