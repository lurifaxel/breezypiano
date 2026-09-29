import { randomInt } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import net from "node:net";
import { resolve } from "node:path";

const checkout = process.env.CODEX_WORKTREE_PATH ?? resolve(import.meta.dirname, "..");
const envPath = resolve(checkout, "web/.env");
const configPath = resolve(checkout, ".codex/config.toml");
await mkdir(resolve(checkout, ".codex"), { recursive: true });

const envContents = await readFile(envPath, "utf8").catch((error) => {
  if (error.code === "ENOENT") return "";
  throw error;
});
const previousPort = Number(envContents.match(/^STORYBOOK_PORT\s*=\s*(\d+)\s*$/m)?.[1]);

async function isPortAvailable(port) {
  const server = net.createServer();
  return new Promise((accept, reject) => {
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE" || error.code === "EACCES") return accept(false);
      reject(error);
    });
    server.listen({ host: "127.0.0.1", port, exclusive: true }, () => {
      server.close((error) => (error ? reject(error) : accept(true)));
    });
  });
}

async function choosePort() {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const port = randomInt(49152, 65536);
    if (port !== previousPort && (await isPortAvailable(port))) return port;
  }
  throw new Error("Could not find an available Storybook port after 200 attempts.");
}

const port = await choosePort();
const nextEnv = /^STORYBOOK_PORT\s*=.*$/m.test(envContents)
  ? envContents.replace(/^STORYBOOK_PORT\s*=.*$/m, `STORYBOOK_PORT=${port}`)
  : `${envContents}${envContents && !envContents.endsWith("\n") ? "\n" : ""}STORYBOOK_PORT=${port}\n`;
await writeFile(envPath, nextEnv);

const config = await readFile(configPath, "utf8").catch((error) => {
  if (error.code === "ENOENT") return "";
  throw error;
});
const url = `http://localhost:${port}/mcp`;
let nextConfig;
const lines = config.split(/(?<=\n)/);
const tableIndex = lines.findIndex((line) => line.trim() === "[mcp_servers.storybook]");
if (tableIndex >= 0) {
  let tableEnd = tableIndex + 1;
  while (tableEnd < lines.length && !/^\s*\[/.test(lines[tableEnd])) tableEnd += 1;
  const body = lines.slice(tableIndex + 1, tableEnd).join("");
  const nextBody = /^url\s*=.*$/m.test(body)
    ? body.replace(/^url\s*=.*$/m, `url = "${url}"`)
    : `${body.trimEnd()}\nurl = "${url}"\n`;
  lines.splice(tableIndex + 1, tableEnd - tableIndex - 1, nextBody);
  nextConfig = lines.join("");
} else {
  const separator = config ? (config.endsWith("\n") ? "\n" : "\n\n") : "";
  nextConfig = `${config}${separator}[mcp_servers.storybook]\nurl = "${url}"\n`;
}
await writeFile(configPath, nextConfig);
console.log(`Configured Storybook on port ${port} with MCP URL ${url}`);
