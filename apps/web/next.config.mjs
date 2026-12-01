/**
 * Proxy web → API: o navegador fala sempre com o domínio do web (/api/*), então o
 * cookie de sessão httpOnly é de primeira parte e não há CORS no navegador.
 * API_INTERNAL_URL (rede privada do Render, só em planos pagos) tem prioridade sobre API_URL.
 */
function normalizar(url) {
  const u = url.trim().replace(/\/$/, '');
  // No Render, fromService (property: host) entrega só o nome do host, sem protocolo.
  return /^https?:\/\//.test(u) ? u : `https://${u}`;
}
const destinoApi = normalizar(process.env.API_INTERNAL_URL || process.env.API_URL || 'http://localhost:4000');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@emdia/shared'],
  eslint: { ignoreDuringBuilds: true }, // o lint roda no CI (pnpm lint)
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${destinoApi}/api/:path*` },
      { source: '/health-api', destination: `${destinoApi}/health` },
    ];
  },
};

export default nextConfig;
