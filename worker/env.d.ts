import type { Metrics } from './index';

declare global {
  interface Env {
    /** The password for /metrics. A secret, set in the Cloudflare dashboard. */
    METRICS_KEY?: string;
  }
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: { Metrics: typeof Metrics };
      durableNamespaces: 'Metrics';
    }
  }
}
