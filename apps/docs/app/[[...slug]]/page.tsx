import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Article } from "../../components/Article";
import { ALL_PAGES, pageFor } from "../../lib/catalog";
import { renderPage } from "../../lib/load";

/** Every page is built ahead of time from the catalog; anything else is a 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_PAGES.map((p) => ({ slug: p.slug === "" ? [] : [p.slug] }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const page = pageFor((await params).slug?.[0] ?? "");
  return page
    ? { title: page.slug ? page.title : { absolute: "Eldia docs" }, description: page.summary }
    : {};
}

export default async function DocPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const parts = (await params).slug ?? [];
  const page = parts.length <= 1 ? pageFor(parts[0] ?? "") : undefined;
  if (!page) notFound();
  return <Article rendered={await renderPage(page)} />;
}
