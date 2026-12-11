#!/usr/bin/env node
"use strict";

// The debug logger prints request headers, including the bearer token.
const debugNames = (process.env.DEBUG || "")
  .split(/[\s,]+/)
  .filter((name) => name && !name.includes("grist-api"));
process.env.DEBUG = debugNames.join(",");

const { GristDocAPI } = require("grist-api");

function die(message) {
  const secret = process.env.GRIST_API_KEY || "";
  let text = String(message == null ? "" : message);
  if (secret) text = text.split(secret).join("[redacted]");
  process.stderr.write(`grist-cli: ${text}\n`);
  process.exit(1);
}

function usage() {
  process.stdout.write(
    `grist-cli docs
grist-cli fetch DOC TABLE
grist-cli add DOC TABLE
grist-cli update DOC TABLE
grist-cli delete DOC TABLE
grist-cli sync DOC TABLE
grist-cli create doc
grist-cli create table DOC

fetch reads {"Column":["value"]} from stdin when stdin is not a
terminal. add and update read a list of row objects. delete reads a
list of row ids. sync reads {"keys":["Col"],"records":[...]}.
create doc reads {"name":"..."}. create table reads
{"id":"Name","columns":[...]}.
Set GRIST_API_KEY and GRIST_SERVER. GRIST_WORKSPACE names the
workspace for docs and create doc (default Home).
`);
  process.exit(0);
}

function serverUrl() {
  const value = process.env.GRIST_SERVER || "";
  if (!value) die("GRIST_SERVER is empty");
  return value.replace(/\/+$/, "");
}

function workspaceName() {
  return process.env.GRIST_WORKSPACE || "Home";
}

async function readStdin() {
  if (process.stdin.isTTY) return null;
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    die(`stdin is not JSON: ${err.message}`);
  }
}

function apiKey() {
  const value = process.env.GRIST_API_KEY || "";
  if (!value) die("GRIST_API_KEY is empty");
  return value;
}

function docApi(docId) {
  return new GristDocAPI(docId, {
    server: serverUrl(),
    apiKey: apiKey(),
  });
}

async function call(method, path, body) {
  const url = `${serverUrl()}${path}`;
  const key = apiKey();
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
      ...(body === undefined
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const detail = typeof data === "string"
      ? data
      : JSON.stringify(data);
    die(`HTTP ${response.status} ${method} ${path}: ${detail}`);
  }
  return data;
}

async function homeWorkspace() {
  const workspaces = await call(
    "GET",
    "/api/orgs/current/workspaces",
  );
  const name = workspaceName();
  const home = (workspaces || []).find((item) => item.name === name);
  if (!home) die(`workspace ${name} was not found`);
  return home;
}

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function main() {
  const [cmd, arg1, arg2] = process.argv.slice(2);
  if (!cmd || cmd === "-h" || cmd === "--help") usage();
  if (cmd === "docs") {
    const home = await homeWorkspace();
    print((home.docs || []).map((doc) => ({
      id: doc.id,
      name: doc.name,
    })));
    return;
  }
  if (cmd === "fetch") {
    if (!arg1 || !arg2) die("usage: grist-cli fetch DOC TABLE");
    const filters = await readStdin();
    if (filters && (typeof filters !== "object" || Array.isArray(filters))) {
      die('fetch stdin must be {"Column":["value"]}');
    }
    const api = docApi(arg1);
    print(filters
      ? await api.fetchTable(arg2, filters)
      : await api.fetchTable(arg2));
    return;
  }
  if (cmd === "add") {
    if (!arg1 || !arg2) die("usage: grist-cli add DOC TABLE");
    const rows = await readStdin();
    if (!Array.isArray(rows)) die("stdin must be a list of row objects");
    print(await docApi(arg1).addRecords(arg2, rows));
    return;
  }
  if (cmd === "update") {
    if (!arg1 || !arg2) die("usage: grist-cli update DOC TABLE");
    const rows = await readStdin();
    if (!Array.isArray(rows)) die("stdin must be a list of row objects");
    await docApi(arg1).updateRecords(arg2, rows);
    print({ updated: rows.map((row) => row.id) });
    return;
  }
  if (cmd === "delete") {
    if (!arg1 || !arg2) die("usage: grist-cli delete DOC TABLE");
    const ids = await readStdin();
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "number")) {
      die("stdin must be a list of numeric row ids");
    }
    await docApi(arg1).deleteRecords(arg2, ids);
    print({ deleted: ids });
    return;
  }
  if (cmd === "sync") {
    if (!arg1 || !arg2) die("usage: grist-cli sync DOC TABLE");
    const body = await readStdin();
    if (!body || !Array.isArray(body.records) || !Array.isArray(body.keys)) {
      die('stdin must be {"keys":["Col"],"records":[...]}');
    }
    await docApi(arg1).syncTable(
      arg2,
      body.records,
      body.keys,
      { filters: body.filters },
    );
    print({ synced: body.records.length });
    return;
  }
  if (cmd === "create" && arg1 === "doc") {
    const body = await readStdin();
    if (!body || typeof body.name !== "string" || body.name === "") {
      die('stdin must be {"name":"..."}');
    }
    const workspaceId = body.workspaceId || (await homeWorkspace()).id;
    const id = await call(
      "POST",
      `/api/workspaces/${workspaceId}/docs`,
      { name: body.name },
    );
    print({ id, name: body.name, workspaceId });
    return;
  }
  if (cmd === "create" && arg1 === "table") {
    if (!arg2) die("usage: grist-cli create table DOC");
    const body = await readStdin();
    let tables = null;
    if (body && Array.isArray(body.tables)) tables = body.tables;
    else if (body && body.id && Array.isArray(body.columns)) {
      tables = [body];
    }
    if (!tables) die('stdin must be {"id":"Name","columns":[...]}');
    print(await call(
      "POST",
      `/api/docs/${arg2}/tables`,
      { tables },
    ));
    return;
  }
  die(`unknown command ${cmd}`);
}

main().catch((err) => die(err && err.message ? err.message : err));
