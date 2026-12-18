import { notFound } from "next/navigation";
import { AwarenessArticleView } from "@/components/AwarenessArticleView";
import { AWARENESS_ARTICLES, getArticleBySlug } from "@/data/fixtures";

export function generateStaticParams() {
  return AWARENESS_ARTICLES.map((article) => ({
    slug: article.slug,
  }));
}

export default async function AwarenessArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  return <AwarenessArticleView article={article} />;
}
