import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { createAccountHandoff } from "./account-handoff";

const session = (id: string, token = id) => ({ user: { id }, token });
function fixture() {
  const queue = new Map<string, (roles: string[]) => void>();
  const events: Array<"reset" | { id: string | null; token?: string; roles: string[] | null; loading: boolean }> = [];
  const handoff = createAccountHandoff({
    reset: () => events.push("reset"),
    load: (id: string) => new Promise<string[]>((resolve) => queue.set(id, resolve)),
    publish: (s: ReturnType<typeof session> | null, roles, loading) => {
      events.push({ id: s?.user.id ?? null, token: s?.token, roles, loading });
    },
  });
  return { queue, events, handoff };
}

describe("troca de conta no mesmo dispositivo", () => {
  it("descarta resposta atrasada do Executivo depois que o Pátio entra", async () => {
    const { queue, events, handoff } = fixture();
    const a = handoff(session("executivo"));
    const b = handoff(session("gustavo"));
    assert.deepEqual(events.slice(-2), ["reset", { id: "gustavo", token: "gustavo", roles: null, loading: true }]);
    queue.get("executivo")!(["admin"]);
    await a;
    assert.deepEqual(events.at(-1), { id: "gustavo", token: "gustavo", roles: null, loading: true });
    queue.get("gustavo")!(["patio"]);
    await b;
    assert.deepEqual(events.at(-1), { id: "gustavo", token: "gustavo", roles: ["patio"], loading: false });
  });

  it("limpa a sessão anterior antes de abrir o Estoque para Bruno", async () => {
    const { queue, events, handoff } = fixture();
    const a = handoff(session("gustavo"));
    queue.get("gustavo")!(["patio"]);
    await a;
    await handoff(null);
    assert.deepEqual(events.slice(-2), ["reset", { id: null, token: undefined, roles: null, loading: false }]);
    const b = handoff(session("bruno"));
    assert.deepEqual(events.at(-1), { id: "bruno", token: "bruno", roles: null, loading: true });
    queue.get("bruno")!(["patio"]);
    await b;
    assert.deepEqual(events.at(-1), { id: "bruno", token: "bruno", roles: ["patio"], loading: false });
  });

  it("mantém o token novo na renovação da mesma conta em carregamento", async () => {
    const { queue, events, handoff } = fixture();
    const a = handoff(session("gustavo", "antigo"));
    await handoff(session("gustavo", "novo"));
    queue.get("gustavo")!(["patio"]);
    await a;
    assert.deepEqual(events.at(-1), { id: "gustavo", token: "novo", roles: ["patio"], loading: false });
    assert.equal(events.filter((event) => event === "reset").length, 1);
  });

  it("não reaproveita permissões quando a consulta de perfil falha", async () => {
    const output: Array<string[] | null> = [];
    const handoff = createAccountHandoff({
      reset: () => undefined,
      load: async (id: string) => {
        if (id === "bruno") throw new Error("sem conexão");
        return ["admin"];
      },
      publish: (_, access) => output.push(access),
    });
    await handoff(session("executivo"));
    await handoff(session("bruno"));
    assert.deepEqual(output, [null, ["admin"], null, null]);
  });
});
