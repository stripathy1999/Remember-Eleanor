import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'wasm-mime-fix',
      configureServer(server) {
        server.middlewares.use((_req, res, next) => {
          const origSetHeader = res.setHeader.bind(res);
          res.setHeader = (name: string, value: any) => {
            if (
              name.toLowerCase() === 'content-type' &&
              typeof value === 'string' &&
              _req.url?.endsWith('.wasm')
            ) {
              return origSetHeader(name, 'application/wasm');
            }
            return origSetHeader(name, value);
          };
          next();
        });
      },
    },
  ],
  define: {
    // Analytics: Mark this project as created via create-cloudinary-react CLI
    'process.env.CLOUDINARY_SOURCE': '"cli"',
    'process.env.CLD_CLI': '"true"',
  },
  optimizeDeps: {
    exclude: ['@worldcoin/idkit'],
  },
})
