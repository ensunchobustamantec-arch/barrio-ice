"use strict";
const { createSign } = require("node:crypto");
const { FIREBASE_CONFIG } = require("../shared/menu-schema.js");

const database = `projects/${FIREBASE_CONFIG.projectId}/databases/(default)`;
const documents = "https://firestore.googleapis.com/v1/" + database + "/documents";
let access;

function failure(stage, upstreamStatus, upstreamCode) {
  return Object.assign(new Error(stage), { firestoreStage: stage, upstreamStatus, upstreamCode });
}

function serviceAccount() {
  const raw = process.env.BARRIO_FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw failure("credential-missing");
  let data;
  try {
    const json = /^[{"]/.test(raw) ? raw : Buffer.from(raw, "base64").toString("utf8").trim();
    data = JSON.parse(json);
    if (typeof data === "string") data = JSON.parse(data.trim());
  } catch {
    throw failure("credential-format");
  }
  if (typeof data?.client_email !== "string" || !data.client_email || typeof data.private_key !== "string" || !data.private_key) {
    throw failure("credential-format");
  }
  if (data.project_id !== FIREBASE_CONFIG.projectId) throw failure("credential-project");
  return { ...data, private_key: data.private_key.replace(/\\n/g, "\n") };
}

async function credential(account) {
  if (access?.email === account.client_email && access.expires > Date.now() + 60000) return access.token;
  const now = Math.floor(Date.now() / 1000);
  const endpoint = "https://oauth2.googleapis.com/token";
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const claim = encode({ alg: "RS256", typ: "JWT", kid: account.private_key_id }) + "." + encode({
    iss: account.client_email, scope: "https://www.googleapis.com/auth/datastore",
    aud: endpoint, iat: now, exp: now + 3600,
  });
  let signature;
  try {
    signature = createSign("RSA-SHA256").update(claim).sign(account.private_key, "base64url");
  } catch {
    throw failure("credential-key");
  }
  const response = await fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: claim + "." + signature }),
    signal: AbortSignal.timeout(6000),
  }).catch(() => { throw failure("google-oauth-network"); });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.access_token !== "string") {
    const code = ["invalid_grant", "invalid_client", "invalid_scope", "unauthorized_client"].find((value) => value === data?.error);
    const invalidSignature = code === "invalid_grant" && /invalid jwt signature/i.test(data?.error_description || "");
    throw failure("google-oauth", response.status, invalidSignature ? "jwt-signature" : code);
  }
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

async function checkRead(response) {
  if (response.ok) return;
  const data = await response.json().catch(() => null);
  const details = data?.error?.details;
  const serviceDisabled = Array.isArray(details) && details.some((detail) => detail?.reason === "SERVICE_DISABLED");
  const code = ["PERMISSION_DENIED", "UNAUTHENTICATED", "RESOURCE_EXHAUSTED", "UNAVAILABLE", "DEADLINE_EXCEEDED"]
    .find((value) => value === data?.error?.status);
  throw failure("firestore-read", response.status, serviceDisabled ? "SERVICE_DISABLED" : code);
}

async function connect({ account, appCheck } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (account) headers.Authorization = "Bearer " + await credential(account);
  else if (typeof appCheck === "string" && appCheck.length <= 4096) headers["X-Firebase-AppCheck"] = appCheck;
  const request = (path, body) => fetch(documents + path, {
    method: body ? "POST" : "GET", headers, ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(8000),
  }).catch(() => { throw failure("firestore-network"); });
  const read = async (path, transaction) => {
    if (transaction) {
      const response = await request(":batchGet", { documents: [database + "/documents/" + path], transaction });
      await checkRead(response);
      const [entry] = await response.json();
      return entry?.found ? decodeFields(entry.found.fields) : null;
    }
    const response = await request("/" + path);
    if (response.status === 404) return null;
    await checkRead(response);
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
