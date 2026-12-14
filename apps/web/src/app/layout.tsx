import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "ShopGenius AI | Commerce Intelligence",
  description: "AI-powered e-commerce intelligence for modern stores.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
