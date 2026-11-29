import { NextResponse, type NextRequest } from "next/server";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function proxy(req: NextRequest) {
  const token = process.env.BD_LAUNCH_TOKEN;
  const port = process.env.PORT;
  if (!token || !port) return new NextResponse(null, { status: 503 });
  if (req.headers.get("host") !== `127.0.0.1:${port}`) return new NextResponse(null, { status: 403 });
  const provided = req.cookies.get("bd_launch")?.value ?? req.headers.get("x-bd-launch");
  if (!provided || !safeEqual(provided, token)) return new NextResponse(null, { status: 403 });
  return NextResponse.next();
}

export const config = { matcher: "/:path*" };
