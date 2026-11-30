// src/components/landing/GoogleMapEmbed.tsx
import React from "react";

interface Props {
  /** Google Maps embed URL (the src you get from the share "Embed a map" dialog). */
  src: string;
  /** Optional title for accessibility. */
  title?: string;
}

/** Simple responsive iframe Google Maps embed. */
export default function GoogleMapEmbed({ src, title = "Location map" }: Props) {
  return (
    <div className="relative w-full overflow-hidden" style={{ paddingBottom: "56.25%" }}>
      <iframe
        title={title}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="absolute inset-0 h-full w-full border-0"
      />
    </div>
  );
}
