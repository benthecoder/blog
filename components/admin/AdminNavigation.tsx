import Link from "next/link";

export default function AdminNavigation({
  section,
}: {
  section: "posts" | "wiki" | "messages";
}) {
  return (
    <nav
      aria-label="Admin sections"
      className="mb-6 flex gap-6 border-b border-line pb-3 text-sm"
    >
      {(
        [
          ["posts", "/admin", "Posts"],
          ["wiki", "/admin/wiki", "Wiki"],
          ["messages", "/admin/messages", "Messages"],
        ] as const
      ).map(([id, href, label]) => (
        <Link
          key={id}
          href={href}
          aria-current={section === id ? "page" : undefined}
          className={
            section === id
              ? "font-medium text-primary"
              : "text-meta hover:text-primary"
          }
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
