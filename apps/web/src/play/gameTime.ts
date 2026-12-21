// Only the foreground game uses this clock. Session deadlines stay on wall time.
import { stopSounds } from '../sfx';

let pausedAt: number | null = null;
let offset = 0;
let seq = 0;
type Task = {
  run: () => void;
  at: number;
  repeat?: number;
  handle?: ReturnType<typeof setTimeout>;
};
const tasks = new Map<number, Task>();
export const paused = () => pausedAt !== null;
export const gameNow = () => (pausedAt ?? Date.now()) - offset;
function arm(id: number, task: Task) {
  if (paused()) return;
  task.handle = setTimeout(
    () => {
      if (task.repeat) {
        task.at = gameNow() + task.repeat;
        arm(id, task);
      } else tasks.delete(id);
      task.run();
    },
    Math.max(0, task.at - gameNow()),
  );
}
export function later(run: () => void, ms: number, repeat?: number) {
  const task = { run, at: gameNow() + ms, repeat };
  const id = ++seq;
  tasks.set(id, task);
  arm(id, task);
  return id;
}
export const every = (run: () => void, ms: number) => later(run, ms, ms);
export function cancel(id: number | undefined) {
  if (id === undefined) return;
  clearTimeout(tasks.get(id)?.handle);
  tasks.delete(id);
}
export function pauseGame() {
  if (paused()) return;
  pausedAt = Date.now();
  for (const task of tasks.values()) clearTimeout(task.handle);
  stopSounds();
}
export function resumeGame() {
  if (pausedAt === null) return;
  offset += Date.now() - pausedAt;
  pausedAt = null;
  tasks.forEach((task, id) => arm(id, task));
}
export function disposeGame() {
  tasks.forEach((_, id) => cancel(id));
  pausedAt = null;
  offset = 0;
  stopSounds();
}
