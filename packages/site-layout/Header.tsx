import { headerNavigation } from '@repo/site-navigation';
import styles from './Header.module.css';
import AppLogo from './AppLogo';

type HeaderProps = {
  locale?: 'ja' | 'en';
  lpOrigin?: string;
  children: ReturnType<typeof AppLogo>;
};

const Header = ({ locale = 'ja', lpOrigin = '', children }: HeaderProps) => {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <a href={`${lpOrigin}/`} aria-label={locale === 'ja' ? 'TrainLCD トップ' : 'TrainLCD home'} className={styles.appLink}>
          <AppLogo width={25.26} height={32} />
          <span className={styles.title}>TrainLCD</span>
        </a>
        <nav className={styles.nav} aria-label={locale === 'ja' ? 'サイトナビゲーション' : 'Site navigation'}>
          {headerNavigation.map((item) => (
            <a
              key={item.href}
              href={item.external ? item.href : lpOrigin + item.href}
              className={styles.navLink}
              {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              {item.label[locale]}
            </a>
          ))}
        </nav>
        <div className={styles.right}>
          {children}
          <a href={`${lpOrigin}/#download`} className={styles.cta}>
            {locale === 'ja' ? '無料でダウンロード' : 'Download for free'}
          </a>
        </div>
      </div>
    </header>
  );
};

export default Header;
