import { NextResponse, type NextRequest } from "next/server";

/** Optimistic check only: real authorization happens server-side in the data access layer. */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("axiom_session");
  const { pathname } = request.nextUrl;
  // The landing page and sign-in page are public; everything else needs a session cookie.
  if (!hasSession && pathname !== "/login" && pathname !== "/") {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|\\.well-known|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
