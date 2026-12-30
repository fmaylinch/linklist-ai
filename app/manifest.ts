export default function manifest() {
  return {
    name: "Linklist",
    short_name: "Linklist",
    display: "standalone",
    start_url: "/",
    share_target: {
      action: "/",
      method: "GET",
      params: { url: "url", text: "text" },
    },
    theme_color: "#613cee",
    background_color: "#101016",
    icons: [192, 512].map((size) => ({
      src: "/icon-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
