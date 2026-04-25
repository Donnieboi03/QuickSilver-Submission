// Secure store adapter. v1: localStorage-backed (NOT secure — placeholder only).
// TODO: AWS Nitro Enclaves adapter for production secret custody.

export interface SecureStore {
  readonly name: string;
  put(key: string, value: string): Promise<void>;
  get(key: string): Promise<string | null>;
  remove(key: string): Promise<void>;
}

const PREFIX = "qs_secure_v1_";

export const LocalSecureStore: SecureStore = {
  name: "local",
  async put(key, value) {
    localStorage.setItem(PREFIX + key, value);
  },
  async get(key) {
    return localStorage.getItem(PREFIX + key);
  },
  async remove(key) {
    localStorage.removeItem(PREFIX + key);
  },
};

export const secureStore: SecureStore = LocalSecureStore;
