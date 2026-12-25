import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

const require = createRequire(import.meta.url);
const tesseractRoot = dirname(require.resolve('tesseract.js/package.json'));
const coreRoot = dirname(require.resolve('tesseract.js-core/package.json'));
const porRoot = dirname(require.resolve('@tesseract.js-data/por/package.json'));
const deuRoot = dirname(require.resolve('@tesseract.js-data/deu/package.json'));

export default defineConfig({
  plugins: [pluginReact()],
  html: {
    template: './index.html',
  },
  output: {
    copy: [
      { from: join(tesseractRoot, 'dist/worker.min.js'), to: 'tesseract/worker.min.js' },
      { from: join(coreRoot, 'tesseract-core-lstm.wasm.js'), to: 'tesseract/core' },
      { from: join(coreRoot, 'tesseract-core-simd-lstm.wasm.js'), to: 'tesseract/core' },
      { from: join(coreRoot, 'tesseract-core-relaxedsimd-lstm.wasm.js'), to: 'tesseract/core' },
      { from: join(porRoot, '4.0.0_best_int/por.traineddata.gz'), to: 'tesseract/lang/por.traineddata.gz' },
      { from: join(deuRoot, '4.0.0_best_int/deu.traineddata.gz'), to: 'tesseract/lang/deu.traineddata.gz' },
    ],
  },
});
