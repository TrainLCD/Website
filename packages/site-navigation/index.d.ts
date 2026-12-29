type NavigationLink = {
  href: string;
  label: { ja: string; en: string };
  external?: boolean;
};

export const techBlog: NavigationLink;
export const headerNavigation: ReadonlyArray<NavigationLink>;
