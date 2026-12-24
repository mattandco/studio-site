import { Golos_Text } from "next/font/google";
import localFont from "next/font/local";

export const golos = Golos_Text({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-golos",
  display: "swap",
});

// The Arabic pages: Alexandria (SIL Open Font License), cut down to the letters of the
// Arabic language and to weights 400 to 500. The range leaves Latin letters and figures
// to Golos Text, so names and numbers look the same in every language.
export const alexandriaArabic = localFont({
  src: "../app/fonts/alexandria-arabic.woff2",
  weight: "400 500",
  variable: "--font-arabic",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF" }],
});

// On the other pages Arabic appears only in the hero's moving display and the language
// button, so this is the same typeface cut down to just those letters (4 KB).
export const alexandriaSubset = localFont({
  src: "../app/fonts/alexandria-subset.woff2",
  weight: "400",
  variable: "--font-alexandria",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF" }],
});

export const fontClasses = [golos, alexandriaArabic, alexandriaSubset]
  .map((font) => font.variable)
  .join(" ");
