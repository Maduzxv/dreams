/*
 * Armazenamento do app fora do Claude.
 * Implementa a mesma interface (window.storage.get/set) que o app usa,
 * gravando no localStorage do navegador deste aparelho.
 * - get: rejeita se não houver dado ainda (primeira visita) e com
 *   code "read_failed" se o navegador não deixar ler (o app então pausa
 *   o salvamento para nunca sobrescrever dados).
 * - set: devolve null se não conseguir gravar (o app mostra "Erro ao salvar").
 */
const PREFIX = "jardim:";

const readFailed = (cause) => {
  const err = new Error("read failed");
  err.code = "read_failed";
  err.cause = cause;
  return err;
};

window.storage = {
  async get(key) {
    let v;
    try {
      v = window.localStorage.getItem(PREFIX + key);
    } catch (e) {
      throw readFailed(e);
    }
    if (v === null) throw new Error("Key not found");
    return { key, value: v, shared: false };
  },
  async set(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, value);
      return { key, value, shared: false };
    } catch (e) {
      return null;
    }
  },
  async delete(key) {
    try {
      window.localStorage.removeItem(PREFIX + key);
      return { key, deleted: true, shared: false };
    } catch (e) {
      return null;
    }
  },
  async list(prefix = "") {
    try {
      const keys = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(PREFIX + prefix)) keys.push(k.slice(PREFIX.length));
      }
      return { keys, prefix, shared: false };
    } catch (e) {
      return null;
    }
  },
};

// Pede ao navegador para não apagar os dados do site por falta de espaço/uso.
try {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
} catch (e) {
  /* sem problemas se não houver suporte */
}
