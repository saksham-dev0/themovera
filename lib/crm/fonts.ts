import { Geist, Hanken_Grotesk, Inter } from "next/font/google";

/** Panelo interface faces. Inter is the default; Geist is the alternative. */
export const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-crm-inter" });
export const geist = Geist({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-crm-geist" });

/** Orchid fonts: Hanken is offered as the "Hanken" font option. */
export const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
  preload: false,
  variable: "--font-ods-sans",
});

export const crmFontVars = `${inter.variable} ${geist.variable} ${hanken.variable}`;
