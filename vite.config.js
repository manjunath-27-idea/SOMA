import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    base: env.VITE_BASE || (mode === 'production' ? '/SOMA/' : '/'),
  plugins: [react()],
  server: {
    port: 5173,
    host: true
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('three') || id.includes('@react-three')) return 'three-vendor';
            return 'vendor';
          }
          // Split anatomical datasets per system: better caching, parallel
          // download, and no single 2 MB chunk. (Order matters: the more
          // specific names must win before the generic fallback.)
          if (id.includes('SkeletonAnatomyData')) return 'anatomy-skeleton';
          if (id.includes('CardioAnatomyData')) return 'anatomy-cardio';
          if (id.includes('HeartAnatomyData')) return 'anatomy-heart';
          if (id.includes('NervousAnatomyData')) return 'anatomy-nervous';
          if (id.includes('VisceralAnatomyData')) return 'anatomy-visceral';
          if (id.includes('MuscularInsertionsData')) return 'anatomy-muscular-insertions';
          if (id.includes('MuscularAnatomyData')) return 'anatomy-muscular';
          if (id.includes('AnatomyData') || id.includes('_metadata.json')) return 'anatomy-body';
        }
      }
    }
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      'lucide-react'
    ]
  }
  };
});
