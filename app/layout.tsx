import type { Metadata } from "next";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import "@fontsource/fraunces/400-italic.css";
import "@fontsource/fraunces/500-italic.css";
import "@fontsource/sofia-sans-extra-condensed/900.css";
import "./globals.css";
import Providers from "./providers";

export const metadata: Metadata = {
  title: "ARQAU: employee financial well-being in Kazakhstan",
  description:
    "Know what you can spend, check a purchase before you buy it, and request wages you have already earned. The employer sets the limits, decides and pays. Early version with an open demo.",
  openGraph: {
    title: "ARQAU: employee financial well-being in Kazakhstan",
    description:
      "Employees see what is safe to spend and request wages they have already earned. Employers set the limits, approve and pay.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
