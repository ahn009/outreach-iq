import { z } from "zod";
import { describe, expect, it } from "vitest";

import { parseEnvironment } from "./environment.js";

describe("parseEnvironment", () => {
  it("returns typed, validated configuration", () => {
    const schema = z.object({
      PORT: z.coerce.number().int().positive(),
    });

    expect(parseEnvironment(schema, { PORT: "4000" })).toEqual({
      PORT: 4000,
    });
  });

  it("rejects invalid configuration", () => {
    const schema = z.object({
      REQUIRED_VALUE: z.string().min(1),
    });

    expect(() => parseEnvironment(schema, {})).toThrow(z.ZodError);
  });
});
