/**
 * Sharing without a backend: the system share sheet where the browser has one
 * (Safari, Chrome on Mac, phones), otherwise the text and link go to the clipboard.
 * Desktop Firefox has no share sheet, so there it always copies.
 */
export type ShareResult = "shared" | "copied" | "failed";

export async function share(text: string, url: string): Promise<ShareResult> {
  const data = { title: "tiktik", text, url };
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try {
      await navigator.share(data);
      return "shared";
    } catch (error) {
      // Closing the share sheet is not a failure, and not a reason to copy instead.
      if (error instanceof DOMException && error.name === "AbortError") return "failed";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}

/** A short confirmation that fades out by itself; also read out by screen readers. */
export function toast(message: string): void {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("p");
    el.id = "toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  // A dialog sits in the top layer; inside it the toast stays visible above the backdrop.
  const open = document.querySelector<HTMLDialogElement>("dialog[open]");
  (open ?? document.body).append(el);
  el.textContent = message;
  el.classList.remove("is-visible");
  void el.offsetWidth;
  el.classList.add("is-visible");
  window.clearTimeout(Number(el.dataset.timer));
  el.dataset.timer = String(window.setTimeout(() => el?.classList.remove("is-visible"), 2400));
}
