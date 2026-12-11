import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';

function omitQuery(event) {
  const url = new URL(event.url, window.location.origin);
  url.search = '';
  url.hash = '';
  return { ...event, url: url.href };
}

inject({ mode: 'production', beforeSend: omitQuery });
injectSpeedInsights({ beforeSend: omitQuery });
