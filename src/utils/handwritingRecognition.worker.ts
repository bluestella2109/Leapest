import { recognizeHandwriting } from './handwritingRecognition';
import type { HandwritingStroke } from './handwritingStorage';

self.onmessage = (event: MessageEvent<{
  strokes: HandwritingStroke[]; rowHeight: number; dictionary: string[];
}>) => {
  try {
    const { strokes, rowHeight, dictionary } = event.data;
    self.postMessage({ result: recognizeHandwriting(strokes, rowHeight, dictionary) });
  } catch {
    self.postMessage({ error: true });
  }
};
