const TESSERACT_ROOT = '/tesseract';

export interface RecognizeOptions {
  signal?: AbortSignal;
}

function assetUrl(path: string): string {
  return new URL(path, window.location.origin).href;
}

export async function recognizePlayerListImage(image: Blob, options: RecognizeOptions = {}): Promise<string> {
  if (options.signal?.aborted) {
    throw new DOMException('OCR cancelled', 'AbortError');
  }
  const { createWorker } = await import('tesseract.js');
  if (options.signal?.aborted) {
    throw new DOMException('OCR cancelled', 'AbortError');
  }
  const worker = await createWorker(['por', 'deu'], 1, {
    workerPath: assetUrl(`${TESSERACT_ROOT}/worker.min.js`),
    corePath: assetUrl(`${TESSERACT_ROOT}/core`),
    langPath: assetUrl(`${TESSERACT_ROOT}/lang`),
    workerBlobURL: false,
    gzip: true,
    cacheMethod: 'write',
  });
  const abort = () => {
    void worker.terminate();
  };
  options.signal?.addEventListener('abort', abort, { once: true });
  try {
    if (options.signal?.aborted) {
      throw new DOMException('OCR cancelled', 'AbortError');
    }
    const result = await worker.recognize(image);
    return result.data.text ?? '';
  } finally {
    options.signal?.removeEventListener('abort', abort);
    await worker.terminate();
  }
}
