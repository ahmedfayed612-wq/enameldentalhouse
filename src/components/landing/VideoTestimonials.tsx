import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { videoStories } from "@/lib/media";

/**
 * Captions per testimonial number (testimonial1.mp4, testimonial2.mp4, …).
 * Add a video + poster to src/assets and give it a caption here.
 */
const CAPTIONS: Record<number, { ar: string; en: string }> = {
  1: { ar: "تجربتي مع تبييض الأسنان", en: "My teeth whitening experience" },
  2: { ar: "زراعة بدون ألم", en: "Painless dental implants" },
  3: { ar: "تقويم شفاف في ٨ شهور", en: "Clear aligners in 8 months" },
  4: { ar: "أول كشف بعد سنين", en: "A first checkup after years" },
  5: { ar: "ابتسامة جديدة في أسبوعين", en: "A new smile in two weeks" },
};

function VideoCard({
  caption,
  src,
  poster,
}: {
  caption: string;
  src: string;
  poster?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const play = () => {
    const video = ref.current;
    if (!video) return;
    void video.play();
    setPlaying(true);
  };

  return (
    <article className="w-[260px] shrink-0 snap-start sm:w-[280px]">
      <div className="card-soft relative aspect-[9/16] overflow-hidden p-0">
        <video
          ref={ref}
          src={src}
          poster={poster}
          playsInline
          controls={playing}
          preload="metadata"
          className="absolute inset-0 h-full w-full bg-deep object-cover"
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        {!playing && (
          <button
            type="button"
            aria-label={caption}
            onClick={play}
            className="absolute inset-0 grid place-items-center bg-black/10 text-deep-foreground"
          >
            <span className="grid h-14 w-14 place-items-center rounded-full bg-card/95 text-deep shadow-[var(--shadow-elevated)]">
              <Play className="h-6 w-6 fill-current" />
            </span>
          </button>
        )}
        {!playing && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-3 text-deep-foreground">
            <p className="text-xs opacity-90">{caption}</p>
          </div>
        )}
      </div>
    </article>
  );
}

export function VideoTestimonials() {
  const { t, lang } = useI18n();

  // Only testimonials that actually have a video file are rendered.
  if (videoStories.length === 0) return null;

  const centered = videoStories.length <= 3;

  return (
    <section id="video-testimonials" className="section-pad">
      <div className="container-page">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {t("navReviews")}
          </p>
          <h2 className="mt-3 text-3xl tracking-tight text-foreground md:text-4xl">
            {t("videoTitle")}
          </h2>
          <p className="mt-3 text-base text-muted-foreground">{t("videoSubtitle")}</p>
        </div>

        <div className="mt-8 -mx-5 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <div
            className={`flex snap-x snap-mandatory gap-4 ${
              centered ? "justify-center" : ""
            }`}
          >
            {videoStories.map((story) => (
              <VideoCard
                key={story.id}
                caption={(CAPTIONS[story.id] ?? {
                  ar: "تجربة مريض",
                  en: "Patient story",
                })[lang]}
                src={story.src}
                poster={story.poster}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
