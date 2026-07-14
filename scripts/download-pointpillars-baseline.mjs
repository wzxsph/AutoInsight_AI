import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const sourceUrl = "https://www.nuscenes.org/data/detection-pointpillars.zip";
const expectedArchiveBytes = 763_421_514;
const expectedArchiveSha256 = "c2357c341ffde7386898f1fa4d6e7a5fa104cfdb1cb0ad891a6789bf1947b9a5";
const member = "pointpillars-val.json";
const expectedMemberBytes = 895_962_772;
const expectedMemberSha256 = "6ab3a283f06ae165e4ba894d85d2bcb0e89ae12b1c7716d8570e07559fc14588";
const archiveDirectory = fileURLToPath(new URL("../data/external/nuscenes/archive/", import.meta.url));
const predictionDirectory = fileURLToPath(new URL("../data/external/nuscenes/predictions/", import.meta.url));
const archivePath = `${archiveDirectory}detection-pointpillars.zip`;
const memberPath = `${predictionDirectory}${member}`;

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with ${code}`));
    });
  });
}

function sha256File(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const input = createReadStream(path);
    input.on("error", reject);
    input.on("data", (chunk) => hash.update(chunk));
    input.on("end", () => resolve(hash.digest("hex")));
  });
}

await mkdir(archiveDirectory, { recursive: true });
await mkdir(predictionDirectory, { recursive: true });

const existingArchiveBytes = await stat(archivePath).then((value) => value.size).catch(() => 0);
if (existingArchiveBytes > expectedArchiveBytes) {
  throw new Error(`Archive is larger than the pinned official artifact (${existingArchiveBytes} > ${expectedArchiveBytes}); remove it manually before retrying.`);
}
if (existingArchiveBytes !== expectedArchiveBytes) {
  console.log(`Downloading official nuScenes PointPillars baseline (${expectedArchiveBytes} bytes, resume enabled)...`);
  await run("curl", [
    "--http1.1",
    "-L",
    "--fail",
    "--retry", "12",
    "--retry-delay", "2",
    "--retry-all-errors",
    "--continue-at", "-",
    "--progress-bar",
    sourceUrl,
    "-o", archivePath
  ]);
}

const archiveBytes = (await stat(archivePath)).size;
if (archiveBytes !== expectedArchiveBytes) {
  throw new Error(`Archive size mismatch: expected ${expectedArchiveBytes}, received ${archiveBytes}.`);
}
const archiveSha256 = await sha256File(archivePath);
if (archiveSha256 !== expectedArchiveSha256) {
  throw new Error(`Archive SHA-256 mismatch: expected ${expectedArchiveSha256}, received ${archiveSha256}.`);
}

const existingMemberBytes = await stat(memberPath).then((value) => value.size).catch(() => 0);
let memberSha256 = existingMemberBytes === expectedMemberBytes ? await sha256File(memberPath) : null;
if (memberSha256 !== expectedMemberSha256) {
  console.log(`Extracting and verifying ${member}...`);
  await run("unzip", ["-jo", archivePath, member, "-d", predictionDirectory]);
  const memberBytes = (await stat(memberPath)).size;
  if (memberBytes !== expectedMemberBytes) {
    throw new Error(`Prediction member size mismatch: expected ${expectedMemberBytes}, received ${memberBytes}.`);
  }
  memberSha256 = await sha256File(memberPath);
}
if (memberSha256 !== expectedMemberSha256) {
  throw new Error(`Prediction member SHA-256 mismatch: expected ${expectedMemberSha256}, received ${memberSha256}.`);
}

console.log("nuScenes PointPillars baseline: READY");
console.log(`Archive: ${archiveBytes} bytes / SHA-256 ${archiveSha256}`);
console.log(`${member}: ${expectedMemberBytes} bytes / CRC32 c571cda2 / SHA-256 ${memberSha256}`);
console.log("Scope: official prediction artifact; exact checkpoint/config are not published in the artifact.");
