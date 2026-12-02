// import { defineConfig } from 'vite';
// import react from '@vitejs/plugin-react';

// export default defineConfig({
//   plugins: [react()],
//   build: {
//     lib: {
//       entry: 'src/main.tsx',
//       name: 'PricingWidget',
//       fileName: 'widget',
//     },
//     rollupOptions: {
//       output: {
//         globals: {
//           react: 'React',
//           'react-dom': 'ReactDOM',
//         },
//       },
//     },
//   },
// });



import { defineConfig, build as buildVite } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), {
    name: 'standalone-form-embed',
    apply: 'build',
    async closeBundle() {
      await buildVite({ configFile: false, plugins: [react()], define: { 'process.env.NODE_ENV': JSON.stringify('production') }, build: {
        outDir: 'dist', emptyOutDir: false,
        lib: { entry: 'src/form-embed.tsx', name: 'MyPowerlyForms', formats: ['iife'], fileName: () => 'form-widget.js' },
      } });
    },
  }],
  base: '/', // ← VERY IMPORTANT
  server: {
    port: 5174,
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: ['index.html', 'payment-status/index.html'],
    },
    
  },
});
