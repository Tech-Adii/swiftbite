import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  let lastFingerprint = "";
  let timer: ReturnType<typeof setInterval> | null = null;
  let maxTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (timer) clearInterval(timer);
        if (maxTimer) clearTimeout(maxTimer);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const pushIfChanged = async () => {
        if (closed) return;
        try {
          const order = await getFullSupabaseOrder(ctx.supabase, id);
          if (!order) {
            controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "Not found" })}\n\n`));
            return;
          }
          const fingerprint = `${order.status}|${order.paymentStatus}|${order.updatedAt}|${order.riderUpdatedAt || ""}|${order.riderLat ?? ""}|${order.riderLng ?? ""}|${order.messages?.length || 0}`;
          if (fingerprint !== lastFingerprint) {
            lastFingerprint = fingerprint;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ order })}\n\n`));
          }
        } catch {
          // ignore transient stream read errors
        }
      };

      void pushIfChanged();
      timer = setInterval(() => void pushIfChanged(), 1500);
      // Graceful 45s serverless close so EventSource reconnects cleanly without gateway timeout
      maxTimer = setTimeout(cleanup, 45_000);

      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      closed = true;
      if (timer) clearInterval(timer);
      if (maxTimer) clearTimeout(maxTimer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
