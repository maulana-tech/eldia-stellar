import { ALL_PAGES, groupOf, hrefOf } from "../../lib/catalog";
import { renderPage } from "../../lib/load";

/** The search index, built once with the site and served as a static file. */
export const dynamic = "force-static";

export async function GET() {
  const entries = [];
  for (const page of ALL_PAGES) {
    const group = groupOf(page)?.title ?? "";
    const { chunks } = await renderPage(page);
    entries.push({
      href: hrefOf(page.slug),
      page: page.title,
      group,
      heading: page.title,
      text: page.summary,
    });
    for (const c of chunks)
      entries.push({
        href: c.id ? `${hrefOf(page.slug)}#${c.id}` : hrefOf(page.slug),
        page: page.title,
        group,
        heading: c.heading,
        text: c.text.slice(0, 600),
      });
  }
  return Response.json(entries);
}
