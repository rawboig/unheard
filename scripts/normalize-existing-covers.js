"use strict";

const sharp = require("sharp");
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

if (!SUPABASE_URL || !SERVICE_KEY) {
  throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment.");
}

const headers = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY };
const encodePath = value => String(value).split("/").map(encodeURIComponent).join("/");
const webpPath = value => {
  const clean = String(value).replace(/^\/+/, "");
  return /\.[^/.]+$/.test(clean) ? clean.replace(/\.[^/.]+$/, ".webp") : clean + ".webp";
};

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  if (!response.ok) {
    const message = (await response.text()).slice(0, 500);
    throw new Error("HTTP " + response.status + " " + url + ": " + message);
  }
  return response;
}

async function getAll(table, select) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const response = await request(
      SUPABASE_URL + "/rest/v1/" + table + "?select=" + encodeURIComponent(select) + "&" + (table === "tracks" ? "cover_path=not.is.null" : "cover_path=not.is.null"),
      { headers: { Range: offset + "-" + (offset + 999), "Range-Unit": "items" } }
    );
    const batch = await response.json();
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  return rows;
}

async function main() {
  const [tracks, albums] = await Promise.all([
    getAll("tracks", "id,cover_path"),
    getAll("albums", "id,cover_path")
  ]);

  const uniquePaths = [...new Set([...tracks, ...albums].map(row => row.cover_path).filter(Boolean))];
  console.log("Found " + tracks.length + " track rows, " + albums.length + " album rows, " + uniquePaths.length + " unique cover files.");

  const converted = new Map();
  let failures = 0;

  for (const oldPath of uniquePaths) {
    try {
      const download = await request(SUPABASE_URL + "/storage/v1/object/track-files/" + encodePath(oldPath));
      const original = Buffer.from(await download.arrayBuffer());
      const output = await sharp(original, { failOn: "none" })
        .rotate()
        .resize(2000, 2000, { fit: "cover", position: "centre" })
        .webp({ quality: 90, effort: 5 })
        .toBuffer();

      const newPath = webpPath(oldPath);
      await request(SUPABASE_URL + "/storage/v1/object/track-files/" + encodePath(newPath), {
        method: "POST",
        headers: { "Content-Type": "image/webp", "x-upsert": "true", "Cache-Control": "31536000" },
        body: output
      });

      converted.set(oldPath, newPath);
      console.log("Converted " + oldPath + " -> " + newPath + " (" + output.length + " bytes)");
    } catch (error) {
      failures++;
      console.error("FAILED " + oldPath + ": " + error.message);
    }
  }

  let updatedTracks = 0;
  let updatedAlbums = 0;
  for (const row of tracks) {
    const next = converted.get(row.cover_path);
    if (!next || next === row.cover_path) continue;
    try {
      await request(SUPABASE_URL + "/rest/v1/tracks?id=eq." + encodeURIComponent(row.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ cover_path: next })
      });
      updatedTracks++;
    } catch (error) {
      failures++;
      console.error("TRACK UPDATE FAILED " + row.id + ": " + error.message);
    }
  }

  for (const row of albums) {
    const next = converted.get(row.cover_path);
    if (!next || next === row.cover_path) continue;
    try {
      await request(SUPABASE_URL + "/rest/v1/albums?id=eq." + encodeURIComponent(row.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ cover_path: next })
      });
      updatedAlbums++;
    } catch (error) {
      failures++;
      console.error("ALBUM UPDATE FAILED " + row.id + ": " + error.message);
    }
  }

  console.log(JSON.stringify({
    totalUniqueCovers: uniquePaths.length,
    convertedFiles: converted.size,
    updatedTracks,
    updatedAlbums,
    failures
  }, null, 2));

  if (failures) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
