// Asset registry for the before/after carousel and testimonial videos.
//
// Everything here is discovered from src/assets at build time and emitted as a
// hashed file in dist/client/assets — so it works on any static host
// (Hostinger, Vercel, Netlify…). Never reference the Lovable preview path
// (`/__l5e/...`) from code: those URLs only exist inside the Lovable sandbox.
//
// To add content:
//   • Before/after carousel — drop `carousel6.jpg` (any of jpg/jpeg/png/webp)
//     into src/assets. Each image is one finished before/after composition
//     (before on top, after below), and they are shown in numeric order.
//   • Video testimonial — drop `testimonial2.mp4` (+ optional
//     `testimonial2-poster.jpg`) into src/assets.

const CAROUSEL_FILES = import.meta.glob<string>(
  "../assets/carousel*.{jpg,jpeg,png,webp}",
  { eager: true, query: "?url", import: "default" },
);

const VIDEO_FILES = import.meta.glob<string>("../assets/testimonial*.mp4", {
  eager: true,
  query: "?url",
  import: "default",
});

const VIDEO_POSTERS = import.meta.glob<string>(
  "../assets/testimonial*-poster.{jpg,jpeg,png,webp}",
  { eager: true, query: "?url", import: "default" },
);

export type VideoStory = {
  id: number;
  src: string;
  poster?: string;
};

function numericId(path: string, prefix: string): number | null {
  // ../assets/carousel3.jpg -> 3   ·   ../assets/testimonial2-poster.jpg -> 2
  const match = path.match(new RegExp(`${prefix}(\\d+)(?:-poster)?\\.`));
  return match ? Number(match[1]) : null;
}

/** Finished before/after images, sorted as carousel1, carousel2, … */
export const carouselImages: string[] = Object.entries(CAROUSEL_FILES)
  .flatMap(([path, url]) => {
    const id = numericId(path, "carousel");
    return id == null ? [] : [{ id, url }];
  })
  .sort((a, b) => a.id - b.id)
  .map((entry) => entry.url);

function collectVideos(): VideoStory[] {
  const posters = new Map<number, string>();

  for (const [path, url] of Object.entries(VIDEO_POSTERS)) {
    const id = numericId(path, "testimonial");
    if (id != null) posters.set(id, url);
  }

  const stories: VideoStory[] = [];

  for (const [path, url] of Object.entries(VIDEO_FILES)) {
    const id = numericId(path, "testimonial");
    if (id == null) continue;
    stories.push({ id, src: url, poster: posters.get(id) });
  }

  return stories.sort((a, b) => a.id - b.id);
}

export const videoStories: VideoStory[] = collectVideos();
