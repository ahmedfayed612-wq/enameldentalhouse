// Asset registry for patient photos and testimonial videos.
//
// Everything here is discovered from src/assets at build time and emitted as a
// hashed file in dist/client/assets — so it works on any static host (Hostinger,
// Vercel, Netlify…). Never reference the Lovable preview path (`/__l5e/...`)
// from code: those URLs only exist inside the Lovable sandbox.
//
// To add content:
//   • Before/after carousel — drop `case3-before.jpeg` + `case3-after.jpeg`
//     (any of jpeg/jpg/png/webp, numbered 1..5) into src/assets.
//   • Video testimonial — drop `testimonial2.mp4` (+ optional
//     `testimonial2-poster.jpg`) into src/assets.

const CASE_FILES = import.meta.glob<string>(
  "../assets/case*-before.{jpeg,jpg,png,webp}",
  { eager: true, query: "?url", import: "default" },
);

const CASE_AFTER_FILES = import.meta.glob<string>(
  "../assets/case*-after.{jpeg,jpg,png,webp}",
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

export type CaseLook = {
  id: number;
  before: string;
  after: string;
};

export type VideoStory = {
  id: number;
  src: string;
  poster?: string;
};

function caseId(path: string): number | null {
  // ../assets/case3-before.jpeg -> 3
  const match = path.match(/case(\d+)-(?:before|after)\./);
  return match ? Number(match[1]) : null;
}

function testimonialId(path: string): number | null {
  // ../assets/testimonial2-poster.jpg -> 2
  const match = path.match(/testimonial(\d+)(?:-poster)?\./);
  return match ? Number(match[1]) : null;
}

function sortById<T extends { id: number }>(items: T[]): T[] {
  return items.sort((a, b) => a.id - b.id);
}

function collectPairs(): CaseLook[] {
  const pairs = new Map<number, { before?: string; after?: string }>();

  for (const [path, url] of Object.entries(CASE_FILES)) {
    const id = caseId(path);
    if (id == null) continue;
    pairs.set(id, { ...pairs.get(id), before: url });
  }

  for (const [path, url] of Object.entries(CASE_AFTER_FILES)) {
    const id = caseId(path);
    if (id == null) continue;
    pairs.set(id, { ...pairs.get(id), after: url });
  }

  // Only complete before/after pairs are shown.
  return sortById(
    [...pairs.entries()]
      .filter((entry): entry is [number, { before: string; after: string }] => {
        const value = entry[1];
        return Boolean(value.before && value.after);
      })
      .map(([id, value]) => ({ id, before: value.before, after: value.after })),
  );
}

function collectVideos(): VideoStory[] {
  const posters = new Map<number, string>();

  for (const [path, url] of Object.entries(VIDEO_POSTERS)) {
    const id = testimonialId(path);
    if (id != null) posters.set(id, url);
  }

  const stories: VideoStory[] = [];

  for (const [path, url] of Object.entries(VIDEO_FILES)) {
    const id = testimonialId(path);
    if (id == null) continue;
    stories.push({ id, src: url, poster: posters.get(id) });
  }

  return sortById(stories);
}

// Use uploaded carousel images as both before and after (no edits)
const CAROUSEL_FILES = import.meta.glob<string>(
  "../assets/carousel*.jpg",
  { eager: true, query: "?url", import: "default" },
);
export const caseLooks: CaseLook[] = Object.values(CAROUSEL_FILES).map((url, i) => ({
  id: i + 1,
  before: url,
  after: url,
}));

export const videoStories: VideoStory[] = collectVideos();
