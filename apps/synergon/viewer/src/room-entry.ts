// The page at / with ?scene= opens the editor (scene-address.ts), /components/ the component page, and / alone the homepage.
const scene = location.pathname === "/" && new URLSearchParams(location.search).has("scene"), components = /^\/components\/?$/.test(location.pathname);
if (scene || components) {
  for (const path of ["/room.css", components ? "/component.css" : "/room-view.css"]) {
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = path; document.head.append(link);
  }
  if (components) {
    await (await import("./component-app.ts")).startComponentApp();
  } else {
    const { startRoomApp } = await import("./room-app.ts");
    await startRoomApp();
  }
} else if (location.pathname === "/") await import("./home.ts");
export {};
