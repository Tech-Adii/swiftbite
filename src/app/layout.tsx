import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { CartDrawer } from "@/components/customer/CartDrawer";
import { AuthModal } from "@/components/layout/AuthModal";
import { CommandSearchModal } from "@/components/layout/CommandSearchModal";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { AppProvider } from "@/components/providers/AppProvider";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SwiftBite — Order Food Online from Top Kitchens",
  description:
    "Order freshly prepared meals across Bengaluru with live kitchen tracking, group carts, curated deals, and instant UPI/card checkout.",
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('swiftbite_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#F8FAFC] text-[#111827] selection:bg-[#FF5A36]/15 selection:text-[#FF5A36] dark:bg-[#0B0F17] dark:text-slate-100">
        <AppProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
          <CartDrawer />
          <AuthModal />
          <CommandSearchModal />
        </AppProvider>
      </body>
    </html>
  );
}
