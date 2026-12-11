// Prüfung der TLS-Grundlage (Issue #2, Kryptografie Ende 2026): node --test heyclima/rootfs/app/tls.test.mjs
// Zweck: Der Proxy spricht über Node/OpenSSL mit dem HeyClima-Server (und Home Assistant). Er soll den hybriden
// Schlüsselaustausch X25519MLKEM768 (post-quantum) anbieten können; das braucht OpenSSL >= 3.5.
// Diese Prüfung führt keine eigene Kryptografie ein, sie fragt nur, was die vorhandene Node-Laufzeit kann.
//
// Stufen:
//  1. Laufzeit (immer): OpenSSL-Version und ein echter Handshake, der NUR X25519MLKEM768 zulässt.
//  2. Basis-Image statisch (immer): Dockerfile und build.yaml (Node-Hauptversion, Digest-Pin, beide Architekturen gleich).
//  3. Basis-Image echt (nur mit HEYCLIMA_CHECK_IMAGE=1 und laufendem Docker): fragt OpenSSL im gepinnten Image ab.
import { test } from "node:test";
import assert from "node:assert/strict";
import tls from "node:tls";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, "../..");
const MIN_OPENSSL = [3, 5];
const MIN_NODE_MAJOR = 22;
const HYBRID = "X25519MLKEM768";

const ver = (s) => String(s).split(".").map((n) => parseInt(n, 10) || 0);
const atLeast = (have, min) => { const a = ver(have); for (let i = 0; i < min.length; i++) { if ((a[i] || 0) !== min[i]) return (a[i] || 0) > min[i]; } return true; };
const warn = (msg) => console.warn(`WARNUNG: ${msg}`);

// Liest die Basis-Image-Angaben aus Dockerfile und build.yaml (ohne YAML-Bibliothek, die Datei ist schlicht).
function baseImages() {
  const docker = fs.readFileSync(path.join(appDir, "Dockerfile"), "utf8");
  const build = fs.readFileSync(path.join(appDir, "build.yaml"), "utf8");
  const dflt = /^ARG BUILD_FROM=(\S+)/m.exec(docker)?.[1];
  const pinned = {};
  for (const m of build.matchAll(/^\s+(amd64|aarch64):\s*(\S+)\s*$/gm)) pinned[m[1]] = m[2];
  return { dflt, pinned };
}
const nodeMajor = (ref) => { const m = /(?:^|\/)node:(\d+)/.exec(ref || ""); return m ? parseInt(m[1], 10) : null; };

test("Laufzeit: OpenSSL ist mindestens 3.5 (hybrider Schlüsselaustausch)", () => {
  const have = process.versions.openssl;
  assert.ok(atLeast(have, MIN_OPENSSL),
    `Node ${process.version} bringt OpenSSL ${have} mit; für ${HYBRID} wird OpenSSL >= ${MIN_OPENSSL.join(".")} gebraucht. ` +
    `Basis-Image (Dockerfile/build.yaml) auf eine neuere Node-Version heben, siehe Issue #2.`);
});

test(`Laufzeit: TLS-1.3-Handshake nur mit ${HYBRID} gelingt`, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "heyclima-tls-"));
  try {
    // Wegwerf-Zertifikat nur für diesen Test, nie ausgeliefert
    execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes",
      "-keyout", path.join(tmp, "k.pem"), "-out", path.join(tmp, "c.pem"), "-subj", "/CN=localhost", "-days", "1"], { stdio: "ignore" });
    const opts = { ecdhCurve: HYBRID, minVersion: "TLSv1.3" };
    let server, client;
    try {
      server = tls.createServer({ ...opts, key: fs.readFileSync(path.join(tmp, "k.pem")), cert: fs.readFileSync(path.join(tmp, "c.pem")) }, (s) => s.end());
      await new Promise((r) => server.listen(0, "127.0.0.1", r));
      const proto = await new Promise((resolve, reject) => {
        client = tls.connect({ ...opts, host: "127.0.0.1", port: server.address().port, rejectUnauthorized: false }, () => resolve(client.getProtocol()));
        client.on("error", reject);
      });
      assert.equal(proto, "TLSv1.3");
    } catch (e) {
      assert.fail(`Handshake nur mit ${HYBRID} scheitert (${e.message}). Node ${process.version} / OpenSSL ${process.versions.openssl} ` +
        `bietet den hybriden Schlüsselaustausch nicht an. Basis-Image anheben, siehe Issue #2.`);
    } finally { client?.destroy(); server?.close(); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("Basis-Image: Node-Hauptversion und Pin", () => {
  const { dflt, pinned } = baseImages();
  assert.ok(dflt, "Dockerfile: ARG BUILD_FROM nicht gefunden");
  assert.ok(pinned.amd64 && pinned.aarch64, "build.yaml: build_from für amd64 und aarch64 erwartet");
  for (const ref of [dflt, pinned.amd64, pinned.aarch64]) {
    const major = nodeMajor(ref);
    assert.ok(major !== null, `Basis-Image ${ref} ist kein node:<Hauptversion>-Image; Prüfung unklar`);
    assert.ok(major >= MIN_NODE_MAJOR, `Basis-Image ${ref}: Node ${major} ist älter als ${MIN_NODE_MAJOR}; ältere Linien haben kein OpenSSL >= 3.5. Anheben, siehe Issue #2.`);
    if (major < 24) warn(`Basis-Image ${ref}: Node ${major} liefert OpenSSL 3.5 nur in neueren Ausgaben (Digest-Stand prüfen, HEYCLIMA_CHECK_IMAGE=1); Node 24 hat es von Anfang an.`);
  }
  assert.equal(pinned.amd64, pinned.aarch64, "build.yaml: amd64 und aarch64 sollen denselben Index-Digest nutzen");
  for (const [arch, ref] of Object.entries(pinned)) {
    if (!/@sha256:[0-9a-f]{64}$/.test(ref)) warn(`build.yaml (${arch}): ${ref} ist nicht auf einen Digest festgelegt`);
  }
});

test("Basis-Image echt: OpenSSL im gepinnten Image (nur mit HEYCLIMA_CHECK_IMAGE=1)", { skip: process.env.HEYCLIMA_CHECK_IMAGE !== "1" && "HEYCLIMA_CHECK_IMAGE=1 und Docker nötig" }, () => {
  const { pinned } = baseImages();
  const out = execFileSync("docker", ["run", "--rm", pinned.amd64, "node", "-p", "process.version+' '+process.versions.openssl"], { encoding: "utf8" }).trim();
  const [nv, ssl] = out.split(" ");
  assert.ok(atLeast(ssl, MIN_OPENSSL), `Image ${pinned.amd64}: Node ${nv} mit OpenSSL ${ssl}; gebraucht wird >= ${MIN_OPENSSL.join(".")}. Digest/Version anheben, siehe Issue #2.`);
});
