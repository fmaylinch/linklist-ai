import { ImageResponse } from "next/og";

export const alt = "MayLinks";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const iconSize = 272;
const linkIcon = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${iconSize}" height="${iconSize}" viewBox="0 0 24 24" fill="none" stroke="#c4b5fd" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/></svg>`,
)}`;

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0d0d12",
        backgroundImage:
          "radial-gradient(circle at 50% 46%, rgba(99, 54, 237, 0.38), rgba(13, 13, 18, 0) 52%)",
      }}
    >
      <div
        style={{
          width: 630,
          height: 630,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          transform: "translateY(-14px)",
        }}
      >
        <img
          src={linkIcon}
          width={iconSize}
          height={iconSize}
          alt=""
          style={{ transform: "rotate(-45deg)" }}
        />
        <div
          style={{
            marginTop: -10,
            color: "#ECE8FF",
            fontSize: 84,
            fontWeight: 600,
            letterSpacing: -2,
            lineHeight: 1,
          }}
        >
          MayLinks
        </div>
      </div>
    </div>,
    size,
  );
}
