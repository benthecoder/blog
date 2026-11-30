import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/utils/pageMetadata";

// Title lives here so the search-params page can stay uncached-friendly.
export const metadata: Metadata = pageMetadata({
  title: "curius",
  path: "/curius",
});

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
