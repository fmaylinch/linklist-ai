import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

const linkIcon = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#c4b5fd" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 0 10h-2"/><line x1="8" x2="16" y1="12" y2="12"/></svg>`,
)}`;

export function ogCard(title: string, subtitle: string) {
  const titleSize = title.length > 28 ? 56 : 84;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#0d0d12",
        backgroundImage:
          "radial-gradient(circle at 50% 38%, rgba(99, 54, 237, 0.38), rgba(13, 13, 18, 0) 58%)",
        padding: "0 72px",
      }}
    >
      <img
        src={linkIcon}
        width={128}
        height={128}
        alt=""
        style={{ transform: "rotate(-45deg)" }}
      />
      <div
        style={{
          marginTop: 28,
          color: "#ffffff",
          fontSize: titleSize,
          fontWeight: 800,
          letterSpacing: -3,
          textAlign: "center",
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop: 18,
          color: "#b3b0c6",
          fontSize: 30,
          fontWeight: 500,
          textAlign: "center",
        }}
      >
        {subtitle}
      </div>
    </div>,
    ogSize,
  );
}
