import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Poppins, Plus_Jakarta_Sans } from 'next/font/google';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-poppins',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  display: 'swap',
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: 'JageBabel Admin — DLH Provinsi Kepulauan Bangka Belitung',
  description: 'Panel kendali pelaporan dan informasi lingkungan Dinas Lingkungan Hidup Provinsi Kepulauan Bangka Belitung',
};

export const viewport: Viewport = {
  themeColor: '#0076F8',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={`${poppins.variable} ${jakarta.variable} ${poppins.className}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,400..600,0..1,0&display=block"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
