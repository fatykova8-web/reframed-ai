import type { Metadata } from 'next';
import './globals.css';

const title = 'Reframed';
const description = 'Style the pieces you love but never reach for.';

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
