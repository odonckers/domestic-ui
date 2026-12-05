/** Expando properties the specs attach to window inside page.evaluate callbacks. */
interface Window {
  /** Values of the `change` events recorded on the combobox input. */
  changes: string[];
  /** The combobox filter queries recorded from `dui-combobox-filter`. */
  queries: string[];
  /** Set by the pagereveal listener in the docs spec: whether a view transition revealed the page. */
  __dvt?: { supported: boolean; transition: boolean };
  /** Events recorded by the contract spec: one entry per input or change event. */
  log: string[];
  /** How many dui-toaster-dismiss events the toaster test saw. */
  dismissals(): number;
  /** Whether #nav was hidden at DOMContentLoaded, recorded by the app-shell spec. */
  navHiddenAtLoad?: boolean | "until-found";
  /** Exposed by page.exposeFunction in the combobox spec. */
  onChanged(): void;
}

/** The custom elements the contract spec drives, typed as the classes web-components/ defines. */
interface HTMLElementTagNameMap {
  "dui-app-shell": import("../../web-components/dui-app-shell.js").DuiAppShell;
  "dui-toaster": import("../../web-components/dui-toaster.js").DuiToaster;
}
