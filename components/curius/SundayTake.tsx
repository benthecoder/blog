import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ThoughtLink } from "@/components/thoughts/ThoughtBody";
import { notesWithoutFeaturedLink } from "@/utils/thoughtMarkdown";

export default function SundayTake({
  content,
  url,
  title,
}: {
  content: string;
  url: string;
  title: string;
}) {
  const body = notesWithoutFeaturedLink(content, url);
  if (!body) return null;
  return (
    <div className="thought-md curius-sunday-take">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={defaultUrlTransform}
        components={{
          a({ href, children }) {
            if (!href || href.startsWith("#")) {
              return <a href={href}>{children}</a>;
            }
            return (
              <ThoughtLink href={href} titles={{ [url]: title }}>
                {children}
              </ThoughtLink>
            );
          },
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
