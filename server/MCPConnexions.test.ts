import { describe, expect, it } from "vitest";
import { handleMCPMessage } from "./MCPConnexions";

describe("MCPConnexions", () => {
  it("responde al handshake y anuncia sus herramientas", async () => {
    const initialized = await handleMCPMessage({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {},
    });
    expect(initialized).toMatchObject({
      jsonrpc: "2.0",
      id: 1,
      result: {
        serverInfo: { name: "MCPConnexions" },
      },
    });

    const listed = await handleMCPMessage({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    });
    const tools = (listed as { result: { tools: Array<{ name: string }> } }).result.tools;
    expect(tools.map(tool => tool.name)).toEqual([
      "improve_note",
      "create_social_post",
      "generate_image",
    ]);
  });

  it("no intenta generar imágenes con Claude o DeepSeek", async () => {
    const response = await handleMCPMessage({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "generate_image",
        arguments: { provider: "anthropic", prompt: "una portada editorial" },
      },
    });
    expect(response).toMatchObject({
      jsonrpc: "2.0",
      id: 3,
      result: {
        isError: true,
      },
    });
    expect(JSON.stringify(response)).toContain("no ofrece generación de imágenes");
  });
});
