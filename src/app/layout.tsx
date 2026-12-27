import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Country Bazaar Online Store",
  description:
    "Fresh groceries, everyday market essentials, and quick order PDF slips in Rand (R) from Country Bazaar Midrand.",
  icons: {
    icon: [
      {
        url: "/images/logo-header.png",
        type: "image/png",
      },
    ],
    shortcut: "/images/logo-header.png",
    apple: "/images/logo-header.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="font-sans antialiased bg-stone-50 text-stone-900 selection:bg-amber-300 selection:text-stone-950">
        {children}
      </body>
    </html>
  );
}
