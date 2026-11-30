import { markSpans } from "@/utils/curiusMark";

export default function MarkedText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const spans = markSpans(text, query);
  return (
    <>
      {spans.map((span, index) =>
        span.match ? <mark key={index}>{span.text}</mark> : span.text
      )}
    </>
  );
}
