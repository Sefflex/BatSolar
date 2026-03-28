import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BatTech Güneş Fırtınaları Erken Uyarı Ağı',
  description: 'NASA Space Apps seviyesi Güneş Fırtınası Takip Sistemi',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr">
      <body className="antialiased min-h-screen bg-[#050508] text-white">
        {children}
      </body>
    </html>
  );
}
