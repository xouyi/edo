import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  modules: ['@xouyi/elfui/nuxt', '@nuxtjs/supabase'],
  css: ['~/assets/css/main.css', '~/assets/css/landing.css'],

  elfui: {
    theme: 'darkelf',
    themes: ['woodelf', 'moonelf', 'seaelf', 'nova'],
    persist: 'cookie',
    locale: 'en',
  },

  supabase: {
    // Server code reads the service-role key from the process environment at runtime
    // (see server/utils/supabase.ts); keep it out of the build output.
    serviceKey: '',
    secretKey: '',
    types: false,
    // Browser and SSR clients query the dedicated `edo` schema (server routes pick it in server/utils/session.ts).
    clientOptions: { db: { schema: 'edo' } },
    redirect: false,
    cookieOptions: { maxAge: 60 * 60 * 24 * 30, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' },
  },

  // Source-only package from the monorepo.
  build: { transpile: ['@edo/format'] },

  vite: { plugins: [tailwindcss()] },

  runtimeConfig: {
    // Private (server only). Never add secrets to `public`.
    edoAllowedEmails: '',
    edoSignup: '',
    edoTurnstileSiteKey: '',
    edoOperatorName: '',
    edoContactEmail: '',
    anthropicApiKey: '',
    edoClaudeModel: '',
    edoSecret: '',
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'edo',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#000000', media: '(prefers-color-scheme: dark)' },
        { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'edo' },
        { name: 'robots', content: 'noindex, nofollow' },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', type: 'image/svg+xml', href: '/icons/icon.svg' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/icons/favicon-32.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' },
      ],
    },
  },

  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
        'X-Frame-Options': 'SAMEORIGIN',
        'Content-Security-Policy':
          "object-src 'none'; base-uri 'self'; frame-ancestors 'self'; frame-src 'self' https://www.youtube-nocookie.com https://challenges.cloudflare.com; form-action 'self'",
      },
    },
  },

  // @edo/format ships TypeScript. Where the install copies it into node_modules (Vercel) instead of linking it,
  // Nitro would skip it, so it is taken out of the "do not compile node_modules" rule.
  nitro: { experimental: { openAPI: false }, esbuild: { options: { exclude: /[\\/]node_modules[\\/](?!@edo[\\/]format[\\/])/ } } },
})
