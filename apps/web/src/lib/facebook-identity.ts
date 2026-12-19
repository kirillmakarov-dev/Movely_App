import { UI_LOCALE } from "./locale";

type FacebookResponse = {
  status?: string;
  authResponse?: { accessToken?: string };
};
export type FacebookSdk = {
  init(options: { appId: string; version: string; autoLogAppEvents: boolean; xfbml: boolean; cookie: boolean; status: boolean }): void;
  login(callback: (response: FacebookResponse) => void, options: { scope: "public_profile" }): void;
};

const language = { he: "he_IL", ru: "ru_RU", en: "en_US" };
let instance: { key: string; sdk: Promise<FacebookSdk> } | undefined;

// Load only after an explicit action. No automatic session or app-event collection.
export function loadFacebook(appId: string, version: string): Promise<FacebookSdk> {
  if (!/^[1-9]\d{4,29}$/.test(appId) || !/^v[1-9]\d?\.0$/.test(version)) return Promise.reject(new Error("Configuration"));
  const key = appId + "/" + version;
  if (instance) return instance.key === key ? instance.sdk : Promise.reject(new Error("Configuration changed"));
  const sdk = new Promise<FacebookSdk>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/" + language[UI_LOCALE] + "/sdk.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.referrerPolicy = "no-referrer";
    const timeout = window.setTimeout(fail, 12000);
    function stop() {
      window.clearTimeout(timeout);
      script.onerror = null;
      script.onload = null;
    }
    function fail() {
      stop();
      script.remove();
      reject(new Error("Facebook unavailable"));
    }
    script.onerror = fail;
    script.onload = () => {
      const client = (window as Window & { FB?: FacebookSdk }).FB;
      if (!client?.login) return fail();
      try {
        client.init({ appId, version, autoLogAppEvents: false, xfbml: false, cookie: false, status: false });
        stop();
        resolve(client);
      } catch { fail(); }
    };
    document.head.appendChild(script);
  });
  instance = { key, sdk };
  void sdk.catch(() => { if (instance?.sdk === sdk) instance = undefined; });
  return sdk;
}
