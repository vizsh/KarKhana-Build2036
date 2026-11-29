"use client";

import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

/** KaTeX formula. Rendered to a string once per formula; never throws on a typo. */
export function Tex({ tex, block = false, className = "" }: { tex: string; block?: boolean; className?: string }) {
  const html = useMemo(() => katex.renderToString(tex, { displayMode: block, throwOnError: false, strict: false }), [tex, block]);
  return <span className={`${block ? "block overflow-x-auto py-1" : ""} ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
