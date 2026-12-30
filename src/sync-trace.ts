/**
 * The sync trace: a short log, kept on the Mac at ~/.hyo/sync.log, of every
 * time a Hyo view finds it has stopped hearing its conversation (and
 * subscribes again), and of every message the phone sends with how many
 * other views were listening. A message that didn't show on the Mac can be
 * traced from here, without the developer tools open. Desktop only; it
 * never records what was said.
 */

import { nodeFs, nodeOs, nodePath } from "./platform/node";

const MAX_BYTES = 256 * 1024;

export function syncLogPath(): string {
  return nodePath().join(nodeOs().homedir(), ".hyo", "sync.log");
}

export function writeSyncTrace(msg: string): void {
  try {
    const fs = nodeFs();
    const file = syncLogPath();
    fs.mkdirSync(nodePath().dirname(file), { recursive: true });
    try {
      if (fs.statSync(file).size > MAX_BYTES) fs.writeFileSync(file, "");
    } catch {
      /* no file yet */
    }
    fs.appendFileSync(file, `${new Date().toISOString()} ${msg}\n`);
  } catch {
    /* tracing must never break a conversation */
  }
}
