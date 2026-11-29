import type { Metadata } from 'next';
import '../src/index.css';

export const metadata: Metadata = {
  title: 'Ave Maria University — Tuition Portal',
  description: 'Tuition payments and receipts for Ave Maria University.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Playfair+Display:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-canvas text-ink antialiased selection:bg-gold-400 selection:text-navy-950">
        {children}
      </body>
    </html>
  );
}
