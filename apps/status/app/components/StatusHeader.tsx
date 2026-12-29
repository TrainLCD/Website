import Header from '@repo/site-layout/Header';
import type { Locale } from '../server/lib/locale';
import LanguageSwitcher from './client/LanguageSwitcher';

export default function StatusHeader({ locale }: { locale: Locale }) {
  return (
    <Header locale={locale} lpOrigin="https://trainlcd.app">
      <LanguageSwitcher currentLocale={locale} />
    </Header>
  );
}
