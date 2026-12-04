import { z } from "zod";
type Json = z.infer<ReturnType<typeof z.json>>;
export const store = {
  get(key: string, fallback: Json): Json {
    try {
      const value = localStorage.getItem("sdunav." + key);
      return value === null ? fallback : z.json().parse(JSON.parse(value));
    } catch (error) {
      console.warn("Browser preference could not be read", { key, error });
      return fallback;
    }
  },
  set(key: string, value: object | string | number | boolean | null) {
    try {
      localStorage.setItem("sdunav." + key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.warn("Browser preference could not be saved", { key, error });
      return false;
    }
  },
};
