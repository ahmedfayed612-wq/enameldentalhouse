// Client-side Google reviews loader (static-host friendly).
//
// The site is a pure static build, so there is no server to hold a secret. We
// call the Google Places API (New) directly from the browser using a public
// browser key. That key must have:
//   • Places API (New) enabled on its Google Cloud project
//   • an HTTP referrer restriction that allows the deployed origin
//     (e.g. https://enameldentalhouse.com/*)
//
// Set VITE_GOOGLE_PLACES_API_KEY to supply a dedicated key. Otherwise the
// Lovable connector's Maps browser key is used.

const PLACE_ID = "ChIJoTgIQEAbWBQR_1Vma-gl1kA";

const BROWSER_KEY = (import.meta.env.VITE_GOOGLE_PLACES_API_KEY ??
  import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY) as string | undefined;

export type GoogleReview = {
  author: string;
  authorPhoto: string | null;
  rating: number;
  text: string;
  relativeTime: string;
  publishTime: string;
};

export type GoogleReviewsPayload = {
  rating: number | null;
  total: number | null;
  reviews: GoogleReview[];
  url: string | null;
  error?: string;
};

const cache = new Map<string, { at: number; data: GoogleReviewsPayload }>();
const TTL_MS = 60 * 60 * 1000; // 1 hour

export async function getGoogleReviews(lang: "ar" | "en" = "ar"): Promise<GoogleReviewsPayload> {
  const cached = cache.get(lang);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.data;

  if (!BROWSER_KEY) {
    return { rating: null, total: null, reviews: [], url: null, error: "missing_credentials" };
  }

  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${PLACE_ID}?languageCode=${lang}`,
      {
        headers: {
          "X-Goog-Api-Key": BROWSER_KEY,
          "X-Goog-FieldMask":
            "id,displayName,rating,userRatingCount,googleMapsUri,reviews",
        },
      },
    );

    if (!res.ok) {
      const body = await res.text();
      console.error("Places API error", res.status, body);
      return { rating: null, total: null, reviews: [], url: null, error: `http_${res.status}` };
    }

    const data = (await res.json()) as {
      rating?: number;
      userRatingCount?: number;
      googleMapsUri?: string;
      reviews?: Array<{
        rating?: number;
        text?: { text?: string };
        originalText?: { text?: string };
        relativePublishTimeDescription?: string;
        publishTime?: string;
        authorAttribution?: { displayName?: string; photoUri?: string };
      }>;
    };

    const reviews: GoogleReview[] = (data.reviews ?? []).map((r) => ({
      author: r.authorAttribution?.displayName ?? "Google User",
      authorPhoto: r.authorAttribution?.photoUri ?? null,
      rating: r.rating ?? 0,
      text: r.text?.text ?? r.originalText?.text ?? "",
      relativeTime: r.relativePublishTimeDescription ?? "",
      publishTime: r.publishTime ?? "",
    }));

    const payload: GoogleReviewsPayload = {
      rating: data.rating ?? null,
      total: data.userRatingCount ?? null,
      reviews,
      url:
        data.googleMapsUri ??
        `https://www.google.com/maps/place/?q=place_id:${PLACE_ID}`,
    };
    cache.set(lang, { at: Date.now(), data: payload });
    return payload;
  } catch (e) {
    console.error("getGoogleReviews failed", e);
    return { rating: null, total: null, reviews: [], url: null, error: "fetch_failed" };
  }
}
