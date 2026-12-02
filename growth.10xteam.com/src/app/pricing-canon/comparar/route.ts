import { readFile } from "node:fs/promises";
import path from "node:path";
import { EARLY_ACCESS_STYLES, EARLY_ACCESS_MODAL } from "../../growth-site/early-access";

export async function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "es";
  const fileName = lang === "en" ? "propuesta-comparador-v11-en.html" : "propuesta-comparador-v11-es.html";
  const source = await readFile(path.join(process.cwd(), "public", fileName), "utf8");
  const html = source
    .replace("</head>", EARLY_ACCESS_STYLES + "\n</head>")
    .replace("</body>", EARLY_ACCESS_MODAL + "\n</body>");
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
