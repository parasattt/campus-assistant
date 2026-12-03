import { $, esc, ico } from "../ui/dom";
import type { BrowserState, DomHelpers } from "../state/types";
export function createAccountView(S: BrowserState, t: DomHelpers["t"]) {
  function showAcctErr(key: string | null) {
    const e = $("#acct-err");
    e.hidden = !key;
    e.innerHTML = key ? `${ico("alert")}<span>${esc(t(key))}</span>` : "";
  }
  function renderAccount() {
    const u = S.user,
      btn = $("#acctbtn");
    btn.classList.toggle("on", !!u);
    btn.setAttribute(
      "aria-label",
      u ? t("acct_btn_in", { u: u.email }) : t("acct_btn"),
    );
    btn.title = btn.getAttribute("aria-label")!;
    $("#acct-sub").textContent = t(u ? "acct_sub_in" : "acct_sub_out");
    $("#loginform").hidden = !!u;
    $("#acct-in").hidden = !u;
    if (u) {
      $("#acct-who").tabIndex = -1;
      $("#acct-who").textContent = t("acct_who", { u: u.email });
      $("#acct-data").textContent = t("acct_data", {
        f: S.favorites.length,
        c: S.chatHistory.length,
      });
    }
    const rated = S.chatHistory.filter(
        (x) => x.feedback === "up" || x.feedback === "down",
      ),
      up = rated.filter((x) => x.feedback === "up").length;
    $("#acct-fb-sum").textContent = rated.length
      ? t("fb_sum", { n: rated.length, u: up, d: rated.length - up })
      : t("fb_none");
    $<HTMLButtonElement>("#fb-export").disabled = !rated.length;
  }
  return { showAcctErr, renderAccount };
}
