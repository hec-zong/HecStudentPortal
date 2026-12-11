import { requiredEnv } from '@/lib/required-env';
/**
 * Application configuration.
 * Centralizes application-wide settings and constants.
 */
export const siteConfig = {
  name: 'Hec-e-Portal',
  description:
    'Enterprise Higher Education Commission Student & Administrative Portal',
  url: requiredEnv(process.env.NEXT_PUBLIC_APP_URL, 'NEXT_PUBLIC_APP_URL'),
  links: {
    github: 'https://github.com/example/hec-e-portal',
  },
} as const;

export type SiteConfig = typeof siteConfig;
