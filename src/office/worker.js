/* ================================================================
   OFFICE · worker v1.0 — 2026-12-23 (the security review): where a file
   kept in Knowledge is read, apart from the server. It gets one file and one
   job, answers once, and is thrown away; knowledge/look.js holds the clock
   (20 seconds) and the memory limit. It has no database, no keys (its
   environment is empty) and nothing to reach but the path it's given.
================================================================ */
import { parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { officeText } from "./read.js";
import { oldOfficeText, openDocText, rtfText } from "./old.js";
/* The words among the bytes, for a file nobody has a reader for. */
function strings(buf) {
  const out = []; let size = 0;
  for (const m of buf.subarray(0, 12 * 1024 * 1024).toString("latin1").matchAll(/[\x20-\x7e]{6,400}|(?:[\x20-\x7e]\x00){6,400}/g)) { const s = m[0].replace(/\x00/g, "").trim(); if (!/[A-Za-z]{3}/.test(s)) continue; out.push(s); size += s.length; if (size > 100000) break; }
  return { text: out.join("\n") };
}
let answer = null;
try {
  const { job, path } = workerData, buf = readFileSync(path);
  answer = job === "old" ? oldOfficeText(buf) : job === "open" ? openDocText(buf) : job === "rtf" ? { text: rtfText(buf.toString("latin1")) } : job === "strings" ? strings(buf) : officeText(job, buf);
} catch (e) { answer = null; }
parentPort.postMessage(answer);
