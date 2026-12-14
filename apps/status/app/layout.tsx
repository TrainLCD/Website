import type { Metadata } from 'next';
import './styles/global.css';
import { detectLocale } from './server/lib/locale';
import Header from '@repo/site-layout/Header';
import { ServiceStatus } from '@repo/site-layout/ServiceStatus';
import Footer from '@repo/site-layout/Footer';
import LanguageSwitcher from './components/client/LanguageSwitcher';
import GoogleAnalytics from './components/GoogleAnalytics';

export const metadata: Metadata = {
  title: 'TrainLCD System Status',
  description: 'TrainLCDサービスの障害情報をお知らせします。',
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-icon.png',
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: 'TrainLCD System Status',
    description: 'TrainLCDサービスの障害情報をお知らせします。',
    type: 'website',
    url: 'https://status.trainlcd.app',
    images: '/opengraph-image.20260527.png',
  },
  twitter: {
    card: 'summary',
    title: 'TrainLCD System Status',
    description: 'TrainLCDサービスの障害情報をお知らせします。',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await detectLocale();
  
  return (
    <html lang={locale}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-white min-h-screen flex flex-col items-center pt-16 text-neutral-800">
        <GoogleAnalytics />
        <Header locale={locale} lpOrigin="https://trainlcd.app">
          <ServiceStatus locale={locale} local endpoint={`/api/status/snapshot?locale=${locale}`} />
        </Header>
        <div className="mt-4 flex w-full max-w-[1328px] justify-end px-3 md:px-16">
          <LanguageSwitcher currentLocale={locale} />
        </div>
        {children}
        <Footer site="status" locale={locale} />
      </body>
    </html>
  );
}
