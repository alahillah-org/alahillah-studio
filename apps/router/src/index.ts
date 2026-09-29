// Site router Worker. Implemented by prompts P0-03/P0-04 (spikes) and P1-12.
export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/__health") {
      return new Response("ok", { headers: { "content-type": "text/plain" } });
    }
    return new Response("Not implemented yet", { status: 501 });
  },
} satisfies ExportedHandler;
