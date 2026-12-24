import { getContent } from "@/content/i18n";
import { LANGUAGES, localePath, type Lang } from "@/lib/languages";

/** The canonical address of a page and its address in every language. */
export function alternates(lang: Lang, path: string) {
  const languages: Record<string, string> = { "x-default": path };
  for (const { code, htmlLang } of LANGUAGES) languages[htmlLang] = localePath(code, path);
  return { canonical: localePath(lang, path), languages };
}

/**
 * The picture shown when a link to the site is shared. A page that sets its own openGraph
 * replaces the layout's, so it has to name the picture too. Without one, sites that show
 * previews pick a picture off the page, which can be a client's work that has not launched.
 * The files are drawn by brand/src/share-images.py.
 */
export function shareImages(lang: Lang) {
  return [
    {
      url: `/share/nestvested-share-${lang}-v1.png`,
      width: 1200,
      height: 630,
      type: "image/png",
      alt: `Nestvested: ${getContent(lang).hero.title}`,
    },
  ];
}
