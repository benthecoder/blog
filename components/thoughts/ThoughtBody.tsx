import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ExternalLink } from "@/components/ui/ExternalLink";
import {
  featuredThoughtLink,
  notesWithoutFeaturedLink,
} from "@/utils/thoughtMarkdown";

export default function ThoughtBody({
  content,
  link,
  titles,
}: {
  content: string;
  link: string | null;
  titles: Record<string, string>;
}) {
  const featured = featuredThoughtLink(content, link);
  const notes = notesWithoutFeaturedLink(content, featured);

  return (
    <div className="thought-md text-sm text-accent leading-relaxed wrap-break-word flex-1">
      {featured ? (
        <p className={notes ? "mb-2" : undefined}>
          <ExternalLink href={featured} titles={titles} />
        </p>
      ) : null}
      {notes ? (
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={defaultUrlTransform}
          components={{
            a({ href, children }) {
              if (!href || href.startsWith("#")) {
                return <a href={href}>{children}</a>;
              }
              return (
                <ExternalLink href={href} titles={titles}>
                  {children}
                </ExternalLink>
              );
            },
          }}
        >
          {notes}
        </ReactMarkdown>
      ) : null}
    </div>
  );
}
