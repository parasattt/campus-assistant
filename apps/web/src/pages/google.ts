type GoogleIdentity = {
  initialize(options: {
    client_id: string;
    callback: (result: { credential: string }) => void;
  }): void;
  renderButton(
    element: HTMLElement,
    options: { theme: "outline"; size: "large"; locale: string },
  ): void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } };
  }
}

let pending: Promise<GoogleIdentity> | null = null;

function loadGoogle(): Promise<GoogleIdentity> {
  if (window.google) return Promise.resolve(window.google.accounts.id);
  if (pending) return pending;
  pending = new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      if (window.google) resolve(window.google.accounts.id);
      else reject(new Error("Google Identity Services did not initialize"));
    };
    script.onerror = () =>
      reject(new Error("Google Identity Services could not be loaded"));
    document.head.append(script);
  }).catch((error) => {
    pending = null;
    throw error;
  });
  return pending;
}

export async function renderGoogle(
  element: HTMLElement,
  clientId: string,
  locale: string,
  signIn: (credential: string) => void,
) {
  const provider = await loadGoogle();
  provider.initialize({
    client_id: clientId,
    callback: ({ credential }) => signIn(credential),
  });
  element.replaceChildren();
  provider.renderButton(element, { theme: "outline", size: "large", locale });
}
