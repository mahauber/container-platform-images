import { execFile } from "node:child_process";

export type RunResult = { code: number; stdout: string; stderr: string };

export function run(cmd: string, args: string[], env: Record<string, string> = {}): Promise<RunResult> {
  return new Promise((done) => {
    execFile(cmd, args, { maxBuffer: 512 * 1024 * 1024, env: { ...process.env, ...env } }, (error, stdout, stderr) => {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === "ENOENT") return done({ code: 127, stdout: "", stderr: `${cmd}: not found on PATH` });
      done({ code: error ? (typeof code === "number" ? code : 1) : 0, stdout, stderr });
    });
  });
}

export async function inParallel<T, R>(items: Iterable<T>, work: (item: T) => Promise<R>, limit = 6): Promise<R[]> {
  const queue = [...items].entries();
  const results: R[] = [];
  const worker = async () => {
    for (const [index, item] of queue) results[index] = await work(item);
  };
  await Promise.all(Array.from({ length: limit }, worker));
  return results;
}

export async function must(cmd: string, args: string[], env: Record<string, string> = {}): Promise<string> {
  const result = await run(cmd, args, env);
  if (result.code !== 0) {
    const tail = `${result.stdout}\n${result.stderr}`.trim().split("\n").slice(-25).join("\n");
    throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} failed with ${result.code}:\n${tail}`);
  }
  return result.stdout;
}
