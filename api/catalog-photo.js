"use strict";
const { createHash } = require("node:crypto");
const { FIREBASE_CONFIG, ADMIN_UID } = require("../shared/menu-schema.js");
const { MAX_PHOTO_LENGTH, validPhotoId } = require("../shared/catalog.js");
const { connect, serviceAccount, write } = require("../server/firestore-rest.js");

const folder = "fotos_carta/";

function readPhoto(value) {
  if (typeof value !== "string" || value.length > MAX_PHOTO_LENGTH || value.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value, "base64");
  if (bytes.length < 20) return null;
  if (bytes.readUInt16BE(0) === 0xffd8 && bytes[2] === 0xff && bytes.readUInt16BE(bytes.length - 2) === 0xffd9) {
    return { bytes, type: "image/jpeg" };
  }
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP" &&
      ["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("latin1", 12, 16)) && bytes.readUInt32LE(4) === bytes.length - 8) {
    return { bytes, type: "image/webp" };
  }
  return null;
}

async function isOwner(request) {
  const authorization = request.headers?.authorization;
  const token = typeof authorization === "string" && authorization.match(/^Bearer ([\w.-]{1,4096})$/i)?.[1];
  if (!token) return false;
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_CONFIG.apiKey}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token }), signal: AbortSignal.timeout(6000),
  });
  if (response.status === 400 || response.status === 401 || response.status === 403) return false;
  if (!response.ok) throw new Error("photo-auth");
  const { users } = await response.json();
  return users?.[0]?.localId === ADMIN_UID && users[0].disabled !== true;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    if (req.method === "GET") {
      const id = req.query?.id;
      if (!validPhotoId(id)) return res.status(404).end();
      const db = await connect({ account: serviceAccount() });
      const document = await db.read(folder + id);
      const photo = readPhoto(document?.data);
      if (!photo) return res.status(404).end();
      res.setHeader("Content-Type", photo.type);
      res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
      return res.status(200).end(photo.bytes);
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ code: "method" });
    }
    if (!await isOwner(req)) return res.status(403).json({ code: "photo-forbidden" });
    const photo = readPhoto(req.body?.photo);
    if (!photo) return res.status(422).json({ code: "photo-invalid" });
    const id = createHash("sha256").update(photo.bytes).digest("hex");
    const path = folder + id;
    const db = await connect({ account: serviceAccount() });
    const data = photo.bytes.toString("base64");
    const written = await db.request(":commit", { writes: [write(path, { data }, true, false)] });
    if (!written.ok) {
      const result = await written.json().catch(() => null);
      if (result?.error?.status !== "ALREADY_EXISTS" && (await db.read(path))?.data !== data) throw new Error("photo-write");
    }
    return res.status(200).json({ image: "/api/catalog-photo?id=" + id });
  } catch {
    console.error("[catalog-photo] Storage or authentication unavailable");
    return res.status(503).json({ code: "photo-unavailable" });
  }
};
