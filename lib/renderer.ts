// Main-thread client for the render worker. Create it in the browser only (for example in useEffect).
import type { RenderRequest, RenderResponse, RenderResult } from "./render-worker";

export type RenderJob = Omit<RenderRequest, "id">;

export interface Renderer {
  render(job: RenderJob): Promise<RenderResult>;
  terminate(): void;
}

export function createRenderer(): Renderer {
  const worker = new Worker(new URL("./render-worker.ts", import.meta.url), { type: "module" });
  const pending = new Map<number, { resolve: (r: RenderResult) => void; reject: (e: Error) => void }>();
  let nextId = 0;

  worker.onmessage = (event: MessageEvent<RenderResponse>) => {
    const res = event.data;
    const job = pending.get(res.id);
    pending.delete(res.id);
    if (!job) return;
    if ("blob" in res) job.resolve(res);
    else job.reject(new Error(res.error));
  };

  return {
    render(job) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ ...job, id } satisfies RenderRequest);
      });
    },
    terminate() {
      worker.terminate();
      for (const job of pending.values()) job.reject(new Error("Renderer stopped"));
      pending.clear();
    },
  };
}
