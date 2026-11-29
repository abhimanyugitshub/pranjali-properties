import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  images: { qualities: [75, 85], localPatterns: [{ pathname: '/images/**', search: '' }] },
};

export default nextConfig;
