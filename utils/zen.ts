import { readStoredString, writeStoredString } from "@/utils/browserStorage";

// Zen mode is a reading mode for posts: one attribute on <html> that CSS turns
// into "everything but the article fades out". The preference lives in
// sessionStorage so it follows you from post to post and ends with the tab.
const STORAGE_KEY = "zen";
const ATTRIBUTE = "data-zen";
export const ZEN_EVENT = "zenchange";

// Runs before first paint so a reload in zen mode never flashes the chrome.
export const ZEN_INIT_SCRIPT = `(function(){try{if(sessionStorage.getItem("${STORAGE_KEY}")==="1"&&location.pathname.indexOf("/posts/")===0)document.documentElement.setAttribute("${ATTRIBUTE}","");}catch(e){}})();`;

// Only a post (/posts/slug) has a margin worth emptying. The archive and the
// other pages keep their navigation even while the preference is on.
function isPostPath(pathname: string | null) {
  return !!pathname && pathname.startsWith("/posts/");
}

// Below lg the sidebar sits in the flow and there is no margin to empty, so
// zen has nothing to do and stays out of the way.
export function zenAvailable(pathname: string | null) {
  return (
    isPostPath(pathname) && window.matchMedia("(min-width: 64rem)").matches
  );
}

export function isZen() {
  return document.documentElement.hasAttribute(ATTRIBUTE);
}

/** Matches the attribute to the stored preference for the page you are on. */
export function syncZen(pathname: string | null) {
  const on =
    readStoredString(STORAGE_KEY, "session") === "1" && isPostPath(pathname);
  document.documentElement.toggleAttribute(ATTRIBUTE, on);
}

export function toggleZen() {
  const on = !isZen();
  writeStoredString(STORAGE_KEY, on ? "1" : "0", "session");
  syncZen(window.location.pathname);
  window.dispatchEvent(new CustomEvent(ZEN_EVENT, { detail: { on } }));
}

// The command palette lists it once what you type starts like its name.
export function matchesZenQuery(query: string) {
  const typed = query.trim().toLowerCase();
  return typed.length > 0 && "zen mode".startsWith(typed);
}

export interface ZenKeyState {
  key: string;
  defaultPrevented: boolean;
  repeat: boolean;
  composing: boolean;
  modified: boolean;
  blocked: boolean; // typing in a field, or a dialog is open
  available: boolean;
  zen: boolean;
}

// `z` flips it, Esc only ever leaves it.
export function zenKeyAction(s: ZenKeyState): "toggle" | "exit" | null {
  if (s.defaultPrevented || s.repeat || s.composing || s.modified) return null;
  if (s.blocked || !s.available) return null;
  if (s.key.toLowerCase() === "z") return "toggle";
  if (s.key === "Escape" && s.zen) return "exit";
  return null;
}
