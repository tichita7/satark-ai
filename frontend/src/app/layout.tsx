import type { Metadata } from "next";
import {
  Inter,
  Noto_Sans_Devanagari,
  Plus_Jakarta_Sans,
  Spline_Sans_Mono,
} from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { AuthProvider } from "@/components/AuthProvider";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-devanagari",
  display: "swap",
});

const splineMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-spline-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Satark AI — Think before you trust",
  description:
    "India-first, multilingual, evidence-backed digital scam analysis and fraud awareness platform.",
};

const initScript = `
(function() {
  try {
    var savedTheme = localStorage.getItem('satark-theme');
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    var savedPrefs = localStorage.getItem('satark-preferences-v1:guest');
    if (savedPrefs) {
      var parsed = JSON.parse(savedPrefs);
      if (parsed && parsed.largerText) {
        document.documentElement.classList.add('reading-large');
      }
      if (parsed && parsed.language === 'hi') {
        document.documentElement.lang = 'hi';
      }
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${inter.variable} ${notoDevanagari.variable} ${splineMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body className="bg-surface text-on-surface font-body antialiased">
        <ThemeProvider>
          <AuthProvider>
            <PreferencesProvider>
              <AppShell>{children}</AppShell>
            </PreferencesProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
