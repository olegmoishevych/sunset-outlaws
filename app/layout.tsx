import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Дуэль на закате',
  description: 'Перестрелка на Диком Западе в реальном времени. Бегай между укрытиями и вызывай друга на дуэль по ссылке.',
  icons: { icon: '/favicon.svg' }
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
