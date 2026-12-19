import { collect } from "../../../../acquisition/collector";
import { localStore } from "../../../../acquisition/local-store";

export async function POST(request: Request) {
  // Next may use localhost in its internal request URL even when a browser uses another host.
  const origin = new URL(request.url);
  const protocol = request.headers.get("x-forwarded-proto");
  if (protocol === "https" || protocol === "http") origin.protocol = protocol + ":";
  const host = request.headers.get("host");
  if (host) {
    origin.port = "";
    origin.host = host;
  }
  return collect(request, localStore, process.env.MOVELY_SITE_URL || origin.origin);
}
