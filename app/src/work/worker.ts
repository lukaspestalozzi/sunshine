import decoderUrl from '@jsquash/webp/codec/dec/webp_dec.wasm?url';
import { limitMemory } from './decoder-memory';

/** A worker that reads elevation tiles (AD-8). When it fails, the next message starts it anew. */
export class TileWorker<Message, Answer> {
  private readonly create: () => Worker;
  private readonly onAnswer: (answer: Answer) => void;
  private readonly onFailure: () => void;
  private worker: Promise<Worker> | null = null;

  /** `onFailure`: no message that was sent before gets an answer any more. */
  constructor(create: () => Worker, onAnswer: (answer: Answer) => void, onFailure: () => void) {
    this.create = create;
    this.onAnswer = onAnswer;
    this.onFailure = onFailure;
    // Ahead of the first message.
    this.running();
  }

  async post(message: Message, transfer: Transferable[] = []): Promise<void> {
    const worker = await this.running();
    if (worker) worker.postMessage(message, transfer);
    else this.onFailure();
  }

  private async running(): Promise<Worker | null> {
    this.worker ??= this.start();
    try {
      return await this.worker;
    } catch (error) {
      console.error(error);
      this.worker = null;
      return null;
    }
  }

  private async start(): Promise<Worker> {
    // The page gets the decoder, because in Android's web view 124 a worker gets no files of the app.
    const answer = await fetch(decoderUrl);
    if (!answer.ok) throw new Error(`No decoder: ${answer.status}`);
    const decoder = await WebAssembly.compile(limitMemory(await answer.arrayBuffer()));
    const started = this.create();
    started.onmessage = ({ data }: MessageEvent<Answer>) => this.onAnswer(data);
    started.onerror = () => {
      started.terminate();
      this.worker = null;
      this.onFailure();
    };
    started.postMessage(decoder);
    return started;
  }
}
