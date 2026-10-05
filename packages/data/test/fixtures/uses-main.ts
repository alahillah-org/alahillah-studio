// Bundled by bundle-guard.test.ts: everything the browser-safe entry exports, as the portal and
// the studio get it. A relative import of src/server.ts inside the package would bypass the
// export conditions; this build would then contain the secret-key client.
export * from "@alahillah/data";
