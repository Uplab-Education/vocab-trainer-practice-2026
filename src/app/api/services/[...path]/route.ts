import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { sessionCookieName } from "@/auth/session";
import { createApiServer } from "@/server";

/*Course project: the one Next.js route that hands every /api/services/** request to the ApiServer*/

type RouteContext = { params: Promise<{ path: string[] }> };

const apiServer = createApiServer();

async function handle(request: NextRequest, { params }: RouteContext) {
  const { path } = await params;
  const token = (await cookies()).get(sessionCookieName)?.value;
  const hasBody = request.method !== "GET" && request.method !== "DELETE";

  const response = await apiServer.handleRequest({
    method: request.method,
    path: `/${path.join("/")}`,
    body: hasBody ? await request.json().catch(() => null) : null,
    token,
  });

  if (response.body === null) {
    return new NextResponse(null, { status: response.status });
  }
  return NextResponse.json(response.body, { status: response.status });
}

export { handle as GET, handle as POST, handle as DELETE };
