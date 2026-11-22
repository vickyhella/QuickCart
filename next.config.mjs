/** @type {import('next').NextConfig} */
import { withPayload } from '@payloadcms/next/withPayload';

const mediaImageBases = [...new Set([
    process.env.R2_PUBLIC_URL,
    process.env.R2_PUBLIC_URL_DEVELOPMENT,
    process.env.R2_PUBLIC_URL_PREVIEW,
].filter(Boolean))].map((value) => {
    const url = new URL(value);
    if (url.protocol !== 'https:') throw new Error('R2_PUBLIC_URL must use HTTPS');
    return url.origin + url.pathname.replace(/\/$/, '') + '/';
});

const nextConfig = {
    // 记录本次安全升级，避免 next 再次在构建时中断提示。
    experimental: { agentUpgrade: 'security' },
    // 目录页需要读取分页/筛选查询参数，无法静态化。
    // Next 会为动态路由强制写入 Cache-Control，普通同名字段会被覆盖；Netlify-CDN-Cache-Control
    // 只作用于 Netlify CDN，可让动态响应进入边缘缓存，爬虫重复抓取时不再调用函数。
    async headers() {
        return ['/all-products', '/all-products/', '/collections/:path*'].map((source) => ({
            source,
            headers: [
                { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400' },
                { key: 'Netlify-CDN-Cache-Control', value: 'public, s-maxage=300, stale-while-revalidate=86400' },
            ],
        }));
    },
    env: { NEXT_PUBLIC_MEDIA_IMAGE_BASES: JSON.stringify(mediaImageBases) },
    trailingSlash: true,
    outputFileTracingIncludes: { '/*': ['./content/pages/*.md'] },
    // heic-convert loads its WASM bundle with a runtime require that webpack cannot statically analyze.
    // Keep this Node-only image decoder external to the Next.js server bundle.
    serverExternalPackages: ['heic-convert', 'heic-decode', 'libheif-js'],
    images: {
        // 源图已是 WebP，跳过 AVIF 编码可显著降低图片函数的 CPU 时间。
        formats: ['image/webp'],
        // 默认 60 秒会让爬虫反复触发图片优化函数；延长到 7 天。
        minimumCacheTTL: 604800,
        // 收紧可选宽度，减少同一张图需要生成的变体数量。
        deviceSizes: [640, 828, 1080, 1200, 1920],
        imageSizes: [64, 96, 128, 256, 384],
        remotePatterns: [
            ...mediaImageBases.map((base) => {
                const url = new URL(base);
                return { protocol: 'https', hostname: url.hostname, port: url.port, pathname: url.pathname + '**' };
            }),
            {
                protocol: 'https',
                hostname: 'res.cloudinary.com',
                pathname: '**',
            },
            {
                protocol: 'https',
                hostname: 'raw.githubusercontent.com',
                pathname: '**',
            },
        ],
    },
};

export default withPayload(nextConfig);
