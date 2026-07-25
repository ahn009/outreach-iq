import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  description:
    "Research prospects, generate evidence-grounded outreach, and manage delivery from one workspace.",
  title: {
    default: "Outreach IQ",
    template: "%s | Outreach IQ",
  },
};

interface RootLayoutProperties {
  readonly children: React.ReactNode;
}

const RootLayout = ({ children }: RootLayoutProperties): React.JSX.Element => (
  <html lang="en">
    <body className="min-h-screen antialiased">{children}</body>
  </html>
);

export default RootLayout;
