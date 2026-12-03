import "./styles/navigator.css";
import { createApi } from "./api/client";
import { detectLanguage, translate } from "./i18n";
import { loadCampus } from "./state/campus";
import { restoreSession } from "./state/account";
import { mountNavigator } from "./navigator";

const api = createApi();
void Promise.all([loadCampus(api), restoreSession(api)])
  .then(([campus, session]) => {
    return mountNavigator(campus, api, session);
  })
  .catch((error) => {
    console.error("Navigator initialization failed", error);
    const lang = detectLanguage(navigator.language);
    document.documentElement.lang = lang;
    const status = document.querySelector<HTMLElement>("#offline-status");
    if (status) status.textContent = translate(lang, "campus_load_error");
  });
