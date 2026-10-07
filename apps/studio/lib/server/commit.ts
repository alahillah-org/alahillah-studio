// The commit a new site was copied at (plan §14.1 step 4: provenance). Null outside a git checkout.
import { execFile } from "node:child_process";

export function currentCommit(root: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["rev-parse", "--short=12", "HEAD"],
      { cwd: root, timeout: 5000 },
      (error, stdout) => {
        const sha = stdout.trim();
        resolve(error || !/^[0-9a-f]{7,40}$/.test(sha) ? null : sha);
      },
    );
  });
}
