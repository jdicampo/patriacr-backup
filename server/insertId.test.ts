/**
 * Guards the insert-result unwrapping that caused the 5 August scheduling failure.
 *
 * `db.insert(...)` resolves to `[ResultSetHeader, null]` under mysql2, so reading
 * `result.insertId` yielded `undefined`. Every claim therefore returned `null`,
 * every later `if (rowId)` write was skipped without an error, and stories were
 * republished for hours. A silent `null` is the worst possible failure mode here,
 * which is why the unwrapping is pinned by tests instead of trusted.
 */
import { describe, expect, it } from "vitest";

import { readAffectedRows, readInsertId } from "./socialDb";

describe("lectura del id recien insertado", () => {
  it("lee el id de la forma real de mysql2: [header, null]", () => {
    const result = [
      { fieldCount: 0, affectedRows: 1, insertId: 2910002, warningStatus: 0 },
      null,
    ];
    expect(readInsertId(result)).toBe(2910002);
  });

  it("tambien acepta el header suelto", () => {
    expect(readInsertId({ insertId: 42, affectedRows: 1 })).toBe(42);
  });

  it("acepta ids gigantes que el driver entrega como texto", () => {
    // TiDB hands out ids in blocks, so these numbers get large quickly.
    expect(readInsertId([{ insertId: "3600001" }, null])).toBe(3600001);
  });

  it("devuelve null cuando no hay id, en vez de un valor enganoso", () => {
    expect(readInsertId([{ affectedRows: 1 }, null])).toBeNull();
    expect(readInsertId({ insertId: 0 })).toBeNull();
    expect(readInsertId(null)).toBeNull();
    expect(readInsertId(undefined)).toBeNull();
    expect(readInsertId([])).toBeNull();
  });

  it("no confunde el segundo elemento del arreglo con el header", () => {
    // The tuple's tail is null; picking it up would silently produce null ids.
    const result = [{ insertId: 7 }, null];
    expect(readInsertId(result)).toBe(7);
  });

  it("lee las filas afectadas con la misma tolerancia de forma", () => {
    expect(readAffectedRows([{ affectedRows: 3 }, null])).toBe(3);
    expect(readAffectedRows({ affectedRows: 5 })).toBe(5);
    expect(readAffectedRows([{ affectedRows: "2" }, null])).toBe(2);
    expect(readAffectedRows(null)).toBe(0);
    expect(readAffectedRows([{}, null])).toBe(0);
  });
});
