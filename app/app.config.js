// `GW_WEB=1` adds a browser preview served at /app by the landing page server.
// The Android build is unaffected.
module.exports = ({ config }) => {
  if (!process.env.GW_WEB) return config
  return {
    ...config,
    platforms: ['android', 'web'],
    web: { bundler: 'metro', output: 'single', favicon: './public/icon.png' },
    experiments: { ...config.experiments, baseUrl: '/app' },
    // The landing server forwards /api to the backend, so the browser needs no CORS.
    extra: { ...config.extra, backendUrl: '/api' },
  }
}
