/** @type {import('next').NextConfig} */
const config = {
  output: "export",
  trailingSlash: true,
  turbopack: { root: process.cwd() },
};
export default config;
