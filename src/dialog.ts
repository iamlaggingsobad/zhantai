/* LearnTW · In-app dialogs (replace alert / confirm / prompt) */

/* ================= in-app dialog: replaces the browser's alert / confirm / prompt ================= */
let dlgQ: Promise<unknown> = Promise.resolve();
let autoYes = false;
/** closes the open dialog without choosing either button (Escape, a click beside it, a phone's back) */
let dlgShut: (() => void) | null = null;

/** a dialog's text and buttons. input: show a text box holding this (the answer is then its text, or null) */
interface DlgOpts {
  title?: string;
  body?: string;
  zi?: string;
  ok?: string;
  cancel?: string;
  danger?: boolean;
  note?: boolean;
  input?: string;
  type?: string;
  placeholder?: string;
}

function uiDialog(o: DlgOpts & { input: string }): Promise<string | null>;
/** true: the main button; false: the other one; null: closed without choosing */
function uiDialog(o: DlgOpts & { input?: undefined }): Promise<boolean | null>;
function uiDialog(o: DlgOpts): Promise<string | boolean | null> {
  const run = () => new Promise<string | boolean | null>(res => {
    const d = $("dlg");
    const i = $("dlgi");
    const ok = $("dlgo");
    const cc = $("dlgc");
    const prev = document.activeElement as HTMLElement | null;
    $("dlgt").textContent = o.title || "";
    $("dlgb").textContent = o.body || "";
    $("dlgz").textContent = o.zi || (o.input != null ? "填" : o.danger ? "慎" : o.note ? "注" : "問");
    ok.textContent = o.ok || (o.note ? "OK" : o.input != null ? "Save" : "OK");
    cc.textContent = o.cancel || "Cancel";
    d.className = "dlg" + (o.danger ? " danger" : "") + (o.note ? " note" : "");
    i.classList.toggle("hid", o.input == null);
    if (o.input != null) {
      i.type = o.type || "text";
      i.value = o.input;
      i.placeholder = o.placeholder || "";
      i.inputMode = o.type === "number" ? "numeric" : "";
    }
    const done = (v: string | boolean | null) => {
      dlgShut = null;
      d.classList.add("out");
      document.removeEventListener("keydown", key, true);
      setTimeout(() => {
        d.className = "dlg hid";
        if (prev && prev.focus) {
          try {
            prev.focus();
          }
          catch (e) {
          }
        }
        res(v);
      }, 170);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        done(null);
      } else if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        e.stopPropagation();
        // on Cancel, Enter means Cancel
        (document.activeElement === cc ? cc : ok).click();
      }
    };
    ok.onclick = () => done(o.input != null ? i.value : true);
    cc.onclick = () => done(o.input != null ? null : false);
    d.onclick = e => {
      if (e.target === d) {
        done(null);
      }
    };
    dlgShut = () => done(null);
    document.addEventListener("keydown", key, true);
    setTimeout(() => {
      if (o.input != null) {
        i.focus();
        i.select();
      } else {
        ok.focus();
      }
    }, 40);
  });
  const p = dlgQ.then(run);
  dlgQ = p.catch(() => {
  });
  return p;
}
const uiAlert = (title: string, body?: string) => uiDialog({ title, body, note: true });
const uiConfirm = (title: string, body?: string, o?: Omit<DlgOpts, "input">) => autoYes ? Promise.resolve(true) : uiDialog({ title, body, ...(o || {}) });
const uiPrompt = (title: string, body: string, value: unknown, o?: Omit<DlgOpts, "input">) => uiDialog({ title, body, input: value == null ? "" : String(value), ...(o || {}) });
