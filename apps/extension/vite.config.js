import { defineConfig } from 'vite'
import { join, resolve } from 'path'
import { viteStaticCopy } from 'vite-plugin-static-copy'

export default defineConfig({
  root: '.', // 项目根目录
  resolve: {
    alias: {
      '@cose/core': resolve(__dirname, '../../packages/core'),
      '@cose/detection': resolve(__dirname, '../../packages/detection'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    minify: false, // 方便调试，发布时可开启
    modulePreload: false,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background.js'),
        content: resolve(__dirname, 'src/content.js'),
        inject: resolve(__dirname, 'src/inject.js'),
        offscreen: resolve(__dirname, 'src/offscreen.js'),
        'sspai-logout-frame': resolve(__dirname, 'src/sspai-logout-frame.js'),
        popup: resolve(__dirname, 'src/popup.js'),
        'devto-connect': resolve(__dirname, 'src/devto-connect.js'),
        'substack-connect': resolve(__dirname, 'src/substack-connect.js'),
        'halo-connect': resolve(__dirname, 'src/halo-connect.js'),
        'wordpress-connect': resolve(__dirname, 'src/wordpress-connect.js'),
      },
      output: {
        // Keep the sanitizer identifiable when reviewers inspect DOM writes.
        codeSplitting: {
          groups: [{ name: 'dompurify', test: /[\\/]node_modules[\\/]dompurify[\\/]/ }],
        },
        entryFileNames: 'bundles/[name].js',
        chunkFileNames: 'bundles/chunks/[name].js',
        assetFileNames: 'assets/[name].[ext]',
        format: 'es', // ES Modules，适配 Manifest V3
      },
    },
  },
  plugins: [
    viteStaticCopy({
      targets: [
        // manifest.json 由 scripts/cli.ts 生成
        {
          src: 'icons',
          dest: '.',
        },
      ],
    }),
  ],
})
