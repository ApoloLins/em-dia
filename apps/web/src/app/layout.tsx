import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-inter' });

export const metadata: Metadata = {
  title: { default: 'Em Dia', template: 'Em Dia · %s' },
  description: 'Cobrança condominial organizada, do vencimento à quitação',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#6B6054' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
