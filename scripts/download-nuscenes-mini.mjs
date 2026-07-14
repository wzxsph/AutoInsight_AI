import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const sourceUrl = "https://www.nuscenes.org/data/v1.0-mini.tgz";
const expectedArchiveBytes = 4_167_696_325;
// Recorded by this project from the pinned official HTTPS download for deterministic rebuilds;
// this is an integrity reference, not a publisher-provided signature.
const expectedArchiveSha256 = "943037abbb3b26b3070dc76504a43eb440503b00baf9ac2f1538d9c03fc9298f";
const archivePath = fileURLToPath(new URL("../data/external/nuscenes/archive/v1.0-mini.tgz", import.meta.url));
const datasetDirectory = fileURLToPath(new URL("../data/external/nuscenes/dataset/", import.meta.url));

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

async function readTable(name) {
  return JSON.parse(await readFile(`${datasetDirectory}v1.0-mini/${name}.json`, "utf8"));
}

await mkdir(fileURLToPath(new URL("../data/external/nuscenes/archive/", import.meta.url)), { recursive: true });
await mkdir(datasetDirectory, { recursive: true });

const existingBytes = await stat(archivePath).then((value) => value.size).catch(() => 0);
if (existingBytes !== expectedArchiveBytes) {
  console.log(`Downloading official nuScenes v1.0-mini (${expectedArchiveBytes} bytes, resume enabled)...`);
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

console.log("Extracting v1.0-mini...");
await run("tar", ["-xzf", archivePath, "-C", datasetDirectory]);

const [scenes, samples, sensors, annotations, sampleData] = await Promise.all([
  readTable("scene"),
  readTable("sample"),
  readTable("sensor"),
  readTable("sample_annotation"),
  readTable("sample_data")
]);

if (scenes.length !== 10 || samples.length !== 404 || sensors.length !== 12 || annotations.length !== 18_538 || sampleData.length !== 31_206) {
  throw new Error("Extracted nuScenes mini table counts do not match the official release.");
}

console.log("nuScenes v1.0-mini: READY");
console.log(`Archive: ${archiveBytes} bytes / SHA-256 ${archiveSha256}`);
console.log(`Tables: ${scenes.length} scenes / ${samples.length} samples / ${sensors.length} sensors / ${annotations.length} annotations / ${sampleData.length} sample_data`);
