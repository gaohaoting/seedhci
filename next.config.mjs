// Builds plain files into out/, so the site can be hosted anywhere, such as GitHub Pages.
// BASE_PATH is the sub-folder it is served from, e.g. /seeds (set by scripts/publish.sh).
const basePath = process.env.BASE_PATH || ""

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  images: { unoptimized: true },
}

export default nextConfig
