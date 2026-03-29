import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BatSolar - Batsoft Uzay Havası Erken Uyarı Ağı',
  description: 'Batsoft Takımı Uzay Havası Fırtına Takip Sistemi (BatSolar)',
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
