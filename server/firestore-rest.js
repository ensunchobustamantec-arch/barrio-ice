"use strict";
const { createSign } = require("node:crypto");
const { FIREBASE_CONFIG } = require("../shared/menu-schema.js");

const database = `projects/${FIREBASE_CONFIG.projectId}/databases/(default)`;
const documents = "https://firestore.googleapis.com/v1/" + database + "/documents";
let access;

function serviceAccount() {
  const raw = process.env.BARRIO_FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const data = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  if (data.project_id !== FIREBASE_CONFIG.projectId || !data.client_email || !data.private_key) throw new Error("service-account");
  return data;
}

async function credential(account) {
  if (access?.email === account.client_email && access.expires > Date.now() + 60000) return access.token;
  const now = Math.floor(Date.now() / 1000);
  const endpoint = "https://oauth2.googleapis.com/token";
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const claim = encode({ alg: "RS256", typ: "JWT" }) + "." + encode({
    iss: account.client_email, scope: "https://www.googleapis.com/auth/datastore",
    aud: endpoint, iat: now, exp: now + 3600,
  });
  const token = claim + "." + createSign("RSA-SHA256").update(claim).sign(account.private_key, "base64url");
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: token }),
    signal: AbortSignal.timeout(6000),
  });
  const data = await response.json();
  if (!response.ok || typeof data.access_token !== "string") throw new Error("firestore-auth");
  access = { email: account.client_email, token: data.access_token, expires: Date.now() + Number(data.expires_in || 3600) * 1000 };
  return access.token;
}

function decode(value) {
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decode);
  if ("integerValue" in value) return Number(value.integerValue);
  return value.stringValue ?? value.doubleValue ?? value.booleanValue ?? value.timestampValue ?? null;
}
function decodeFields(fields) {
  return Object.fromEntries(Object.entries(fields || {}).map(([key, value]) => [key, decode(value)]));
}
function encode(value) {
  if (value === null) return { nullValue: null };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { integerValue: String(value) };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "object") return { mapValue: { fields: encodeFields(value) } };
  return { stringValue: value };
}
function encodeFields(value) {
  return Object.fromEntries(Object.entries(value).map(([field, content]) => [field, encode(content)]));
}

async function connect({ account, appCheck } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (account) headers.Authorization = "Bearer " + await credential(account);
  else if (typeof appCheck === "string" && appCheck.length <= 4096) headers["X-Firebase-AppCheck"] = appCheck;
  const request = (path, body) => fetch(documents + path, {
    method: body ? "POST" : "GET", headers, ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(8000),
  });
  const read = async (path, transaction) => {
    if (transaction) {
      const response = await request(":batchGet", { documents: [database + "/documents/" + path], transaction });
      if (!response.ok) throw new Error("firestore-read");
      const [entry] = await response.json();
      return entry?.found ? decodeFields(entry.found.fields) : null;
    }
    const response = await request("/" + path);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("firestore-read");
    return decodeFields((await response.json()).fields);
  };
  return { read, request };
}

function write(path, value, create = true, stamp = true) {
  return {
    update: { name: database + "/documents/" + path, fields: encodeFields(value) },
    ...(create ? { currentDocument: { exists: false } } : {}),
    ...(stamp ? { updateTransforms: [{ fieldPath: "creadoEn", setToServerValue: "REQUEST_TIME" }] } : {}),
  };
}

module.exports = { connect, serviceAccount, write };
