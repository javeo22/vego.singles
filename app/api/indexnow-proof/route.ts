import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

// Store the hash so the public repository does not publish the proof URL.
const proofHash = "cec10cacb5cebdcf3d2c6c45272af2b0980eb437e5897acfa6fc312654fa75b6";

export function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get("key");
  if (
    !key ||
    !/^[a-f0-9]{32}$/.test(key) ||
    createHash("sha256").update(key).digest("hex") !== proofHash
  ) {
    return new Response(null, { status: 404 });
  }
  return new Response(key, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
