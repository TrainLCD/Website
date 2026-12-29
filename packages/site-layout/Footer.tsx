import { techBlog } from '@repo/site-navigation';
import styles from './Footer.module.css';
import AppLogo from './AppLogo';
import DiscordLogo from './DiscordLogo';
import TinyKittenProduct from './TinyKittenProduct';
import TwitterLogo from './TwitterLogo';

type Locale = 'ja' | 'en';

type FooterLink = {
  href: string;
  label: string;
  external?: boolean;
};

type FooterColumn = {
  heading: string;
  links: FooterLink[];
};

const COLUMNS: Record<Locale, FooterColumn[]> = {
  ja: [
    {
      heading: 'プロダクト',
      links: [
        { href: '/#features', label: 'できること' },
        { href: '/#portrait', label: 'ポートレートモード' },
        { href: '/#tablet', label: 'iPad' },
        { href: '/#wearable', label: 'スマートウォッチ' },
        { href: '/faq', label: 'よくある質問' },
      ],
    },
    {
      heading: 'コミュニティ',
      links: [
        {
          href: 'https://github.com/TrainLCD/MobileApp',
          label: 'GitHub',
          external: true,
        },
        {
          href: 'https://discord.gg/tsemdME9Nz',
          label: 'Discord',
          external: true,
        },
        {
          href: 'https://x.com/trainlcd',
          label: 'X (旧Twitter)',
          external: true,
        },
        { ...techBlog, label: techBlog.label.ja },
        { href: 'https://status.trainlcd.app', external: true, label: '障害情報' },
      ],
    },
    {
      heading: 'ポリシー',
      links: [
        { href: '/privacy-policy', label: 'プライバシーポリシー' },
        {
          href: '/privacy-policy-en',
          label: 'Privacy Policy (English)',
        },
        {
          href: 'https://tinykitten.me',
          label: '開発者のポートフォリオ',
          external: true,
        },
      ],
    },
  ],
  en: [
    {
      heading: 'Product',
      links: [
        { href: '/#features', label: 'Features' },
        { href: '/#portrait', label: 'Portrait mode' },
        { href: '/#tablet', label: 'iPad' },
        { href: '/#wearable', label: 'Smartwatch' },
        { href: '/faq', label: 'FAQ' },
      ],
    },
    {
      heading: 'Community',
      links: [
        {
          href: 'https://github.com/TrainLCD/MobileApp',
          label: 'GitHub',
          external: true,
        },
        {
          href: 'https://discord.gg/tsemdME9Nz',
          label: 'Discord',
          external: true,
        },
        {
          href: 'https://x.com/trainlcd',
          label: 'X (formerly Twitter)',
          external: true,
        },
        { ...techBlog, label: techBlog.label.en },
        { href: 'https://status.trainlcd.app', external: true, label: 'Service status' },
      ],
    },
    {
      heading: 'Policies',
      links: [
        { href: '/privacy-policy-en', label: 'Privacy Policy' },
        {
          href: '/privacy-policy',
          label: 'プライバシーポリシー (日本語)',
        },
        {
          href: 'https://tinykitten.me',
          label: "Developer's portfolio",
          external: true,
        },
      ],
    },
  ],
};

const TEXT: Record<
  Locale,
  { tagline: string; followX: string; joinDiscord: string; portfolio: string }
> = {
  ja: {
    tagline: '電車のあの画面、持ち歩けます。',
    followX: 'X(旧Twitter)で@trainlcdをフォロー',
    joinDiscord: 'Discordサーバーへ参加',
    portfolio: '開発者のポートフォリオ',
  },
  en: {
    tagline: 'A new kind of navigation app.',
    followX: 'Follow @trainlcd on X (formerly Twitter)',
    joinDiscord: 'Join our Discord server',
    portfolio: "Developer's portfolio",
  },
};

type FooterProps = {
  locale?: Locale;
  site?: 'lp' | 'status';
};

const Footer = ({ locale = 'ja', site = 'lp' }: FooterProps) => {
  const text = TEXT[locale];
  const currentYear = new Date().getFullYear();

  return (
    <footer className={styles.container}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.brand}>
            <div className={styles.appInfo}>
              <AppLogo className={styles.appLogo} />
              <p className={styles.appName}>TrainLCD</p>
            </div>
            <p className={styles.description}>
              {text.tagline}
            </p>
            <div className={styles.socialList}>
              <a
                href="https://x.com/trainlcd"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={text.followX}
                className={styles.socialLink}
              >
                <TwitterLogo className={styles.twitterIcon} />
              </a>
              <a
                href="https://discord.gg/tsemdME9Nz"
                target="_blank"
                rel="noopener noreferrer"
                aria-label={text.joinDiscord}
                className={styles.socialLink}
              >
                <DiscordLogo className={styles.discordIcon} />
              </a>
            </div>
          </div>
          <div className={styles.columns}>
            {COLUMNS[locale].map((column) => (
              <div key={column.heading} className={styles.column}>
                <p className={styles.columnHeading}>{column.heading}</p>
                {column.links.map((link) => {
                  const localStatus = site === 'status' && link.href === 'https://status.trainlcd.app';
                  const href = site === 'status' && link.href.startsWith('/')
                    ? `https://trainlcd.app${link.href}`
                    : link.href;
                  return (
                    <a
                      key={link.href}
                      href={localStatus ? '/' : href}
                      className={styles.link}
                      {...(link.external && !localStatus
                        ? { target: '_blank', rel: 'noopener noreferrer' }
                        : {})}
                    >
                      {link.label}
                    </a>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.divider} />
        <div className={styles.bottom}>
          <p className={styles.copyright}>
            © 2019-{currentYear} TinyKitten(Tsubasa SEKIGUCHI)
            <br />
            and the Volunteer TrainLCD development team.
          </p>
          <a
            href="https://tinykitten.me"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={text.portfolio}
            className={styles.productLink}
          >
            <TinyKittenProduct />
          </a>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
