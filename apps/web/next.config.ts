import type { NextConfig } from 'next';

const allowedDevOrigins = [
  '*.agent.cvm.dev',
  '*.cvm.dev',
  ...(process.env.ALLOWED_DEV_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean) ?? []),
];

const nextConfig: NextConfig = {
  transpilePackages: ['@notonlyhere/ui', '@notonlyhere/contracts'],
  outputFileTracingRoot: require('path').join(__dirname, '../..'),
  allowedDevOrigins,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
