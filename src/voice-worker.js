// Runs the Kokoro voice in its own process. Its phonemizer installs global
// crash handlers, which must not reach the web server.
import { fileURLToPath } from 'node:url';
import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';

// Keep the downloaded model with the app's other local data.
env.cacheDir = fileURLToPath(new URL('../data/models', import.meta.url));

const model = KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
model.then(
  () => process.send({ ready: true }),
  (err) => {
    process.stderr.write(`Voice model failed to load: ${err.message}\n`);
    process.exit(1);
  },
);

let queue = Promise.resolve();
process.on('message', ({ id, text }) => {
  queue = queue.then(async () => {
    try {
      const audio = await (await model).generate(text, { voice: 'af_heart' });
      process.send({ id, wav: Buffer.from(audio.toWav()) });
    } catch (err) {
      process.send({ id, error: String(err.message).slice(0, 200) });
    }
  });
});
process.on('disconnect', () => process.exit(0));
