/**
 * Reading a ticket number from the image a citizen downloaded after filing a
 * complaint (or a photo / screenshot of it). The image holds a QR code with the
 * tracking link, e.g. https://…/en/track-complaint?ticketNumber=TICK-26-AB3K9-7QXPM
 *
 * Everything happens in the browser: the image is never uploaded. Only a ticket
 * number is taken from the QR code; a link in it is never opened, so a tampered
 * code cannot send people to another site.
 */

// Current tickets: TICK-26-AB3K9-7QXPM. Older ones: TICK-26-9EFF6E.
const TICKET_PATTERN = /^TICK-\d{2}-(?:[A-Z0-9]{5}-[A-Z0-9]{5}|[A-Z0-9]{6})$/;

export const MAX_TICKET_IMAGE_BYTES = 15 * 1024 * 1024;

/** The ticket number in a ticket's QR text, or null if it does not hold one. */
export function ticketFromQrText(text: string): string | null {
  const raw = text.trim();
  const asTicket = (value: string | null | undefined) => {
    const ticket = value?.trim().toUpperCase();
    return ticket && TICKET_PATTERN.test(ticket) ? ticket : null;
  };

  const direct = asTicket(raw);
  if (direct) return direct;

  try {
    const url = new URL(raw);
    if (!/\/track-complaint\/?$/.test(url.pathname)) return null;
    return asTicket(url.searchParams.get("ticketNumber"));
  } catch {
    return null;
  }
}

export type TicketImageResult =
  | { ok: true; ticket: string }
  | { ok: false; reason: "not_image" | "too_large" | "unreadable" | "no_qr" | "not_ticket" };

const loadImage = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable image"));
    };
    img.src = url;
  });

/** Pixels of the image, scaled so its longer side is at most maxSide. */
const pixelsAt = (img: HTMLImageElement, maxSide: number) => {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = "#fff"; // transparent PNGs: read them on white
  ctx.fillRect(0, 0, width, height);
  // Averaging pixels while shrinking removes camera noise that the QR reader trips over
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
};

export async function readTicketFromImage(file: File): Promise<TicketImageResult> {
  if (!file.type.startsWith("image/")) return { ok: false, reason: "not_image" };
  if (file.size > MAX_TICKET_IMAGE_BYTES) return { ok: false, reason: "too_large" };

  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    return { ok: false, reason: "unreadable" };
  }

  // Loaded only when someone uses this, so the tracking page stays light
  const { default: jsQR } = await import("jsqr");

  // Large phone photos read faster and often better when scaled down; small
  // screenshots are read as they are. Try a few sizes before giving up.
  let qrText: string | null = null;
  for (const side of [1600, 1000, 600, 2400]) {
    const pixels = pixelsAt(img, side);
    if (!pixels) break;
    const code = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
    if (code?.data) {
      qrText = code.data;
      break;
    }
  }
  if (!qrText) return { ok: false, reason: "no_qr" };

  const ticket = ticketFromQrText(qrText);
  return ticket ? { ok: true, ticket } : { ok: false, reason: "not_ticket" };
}
