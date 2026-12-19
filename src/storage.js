const PREFIX = "jardim:";

// Preencha para ativar a sincronização entre celular e computador.
// Se deixar vazio, o app funciona 100% salvo no aparelho como antes.
const CLOUD_CONFIG = {
  url: "", // ex.: "https://xxxx.supabase.co"
  anonKey: "", // chave anon/public do Supabase
  syncKey: "", // ex.: "meu-jardim-secreto" (use o mesmo no celular e PC)
  table: "jardim_storage",
};

const hasCloud = () =>
  Boolean(CLOUD_CONFIG.url && CLOUD_CONFIG.anonKey && CLOUD_CONFIG.syncKey);

const readFailed = (cause) => {
  const err = new Error("read failed");
  err.code = "read_failed";
  err.cause = cause;
  return err;
};

async function cloudGet(key) {
  const endpoint =
    `${CLOUD_CONFIG.url}/rest/v1/${CLOUD_CONFIG.table}` +
    `?sync_key=eq.${encodeURIComponent(CLOUD_CONFIG.syncKey)}` +
    `&storage_key=eq.${encodeURIComponent(key)}` +
    `&select=value,updated_at&limit=1`;

  const res = await fetch(endpoint, {
    headers: {
      apikey: CLOUD_CONFIG.anonKey,
      Authorization: `Bearer ${CLOUD_CONFIG.anonKey}`,
    },
  });
  if (!res.ok) throw new Error(`Cloud GET ${res.status}`);
  const rows = await res.json();
  return rows?.[0] || null;
}

async function cloudUpsert(key, value) {
  const endpoint =
    `${CLOUD_CONFIG.url}/rest/v1/${CLOUD_CONFIG.table}?on_conflict=sync_key,storage_key`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: CLOUD_CONFIG.anonKey,
      Authorization: `Bearer ${CLOUD_CONFIG.anonKey}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([
      {
        sync_key: CLOUD_CONFIG.syncKey,
        storage_key: key,
        value,
        updated_at: new Date().toISOString(),
      },
    ]),
  });
  if (!res.ok) throw new Error(`Cloud UPSERT ${res.status}`);
}

window.storage = {
  async get(key) {
    let localValue = null;
    let localReadError = null;

    try {
      localValue = window.localStorage.getItem(PREFIX + key);
    } catch (e) {
      localReadError = e;
    }

    if (hasCloud()) {
      try {
        const remote = await cloudGet(key);
        if (remote && typeof remote.value === "string") {
          try {
            window.localStorage.setItem(PREFIX + key, remote.value);
          } catch (_) {
            // ignora falha de cache local
          }
          return { key, value: remote.value, shared: true };
        }
      } catch (_) {
        // se falhar a rede, cai para o cache local
      }
    }

    if (localReadError && localValue === null) {
      throw readFailed(localReadError);
    }
    if (localValue === null) {
      throw new Error("Key not found");
    }
    return { key, value: localValue, shared: false };
  },

  async set(key, value) {
    let localOk = false;
    try {
      window.localStorage.setItem(PREFIX + key, value);
      localOk = true;
    } catch (_) {
      localOk = false;
    }

    if (hasCloud()) {
      try {
        await cloudUpsert(key, value);
        return { key, value, shared: true };
      } catch (_) {
        return localOk ? { key, value, shared: false } : null;
      }
    }

    return localOk ? { key, value, shared: false } : null;
  },

  async delete(key) {
    try {
      window.localStorage.removeItem(PREFIX + key);
    } catch (_) {
      return null;
    }
    if (hasCloud()) {
      try {
        const endpoint =
          `${CLOUD_CONFIG.url}/rest/v1/${CLOUD_CONFIG.table}` +
          `?sync_key=eq.${encodeURIComponent(CLOUD_CONFIG.syncKey)}` +
          `&storage_key=eq.${encodeURIComponent(key)}`;
        await fetch(endpoint, {
          method: "DELETE",
          headers: {
            apikey: CLOUD_CONFIG.anonKey,
            Authorization: `Bearer ${CLOUD_CONFIG.anonKey}`,
          },
        });
      } catch (_) {
        // mantém remoção local
      }
    }
    return { key, deleted: true, shared: hasCloud() };
  },

  async list(prefix = "") {
    try {
      const keys = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(PREFIX + prefix)) {
          keys.push(k.slice(PREFIX.length));
        }
      }
      return { keys, prefix, shared: hasCloud() };
    } catch (_) {
      return null;
    }
  },
};

try {
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist();
  }
} catch (_) {
  // sem suporte
}
