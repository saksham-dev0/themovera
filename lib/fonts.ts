import { Poppins, Mulish } from "next/font/google";

/** Movera brand fonts (marketing site + customer-facing documents). */
export const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const mulish = Mulish({
  variable: "--font-mulish",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

export const brandFontVars = `${poppins.variable} ${mulish.variable}`;
