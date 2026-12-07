import { createFileRoute } from "@tanstack/react-router";

// POST /logout — видаляє cookie сесії і веде на сторінку входу.
export const Route = createFileRoute("/logout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { sessionCookieHeader } = await import("@/core/auth.server");
        return new Response(null, {
          status: 303,
          headers: { location: "/login", "set-cookie": sessionCookieHeader(request, null) },
        });
      },
    },
  },
});
