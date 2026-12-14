import { describe, expect, it } from "vitest"
import { createSecretSchema, updateSecretSchema, updateSecretValueSchema } from "../../shared/schemas/secret-schema"

describe("createSecretSchema", () => {
  it("accepts a valid secret key", () => {
    expect(createSecretSchema.parse({ key: "API_KEY", description: "  Primary API key  ", projectId: "tz4a98xxat96iws9zmbrgj3a" })).toMatchObject({ key: "API_KEY", description: "Primary API key", tags: [], projectId: "tz4a98xxat96iws9zmbrgj3a" })
  })

  it("rejects lowercase or punctuation in keys", () => {
    expect(createSecretSchema.safeParse({ key: "api-key", projectId: "tz4a98xxat96iws9zmbrgj3a" }).success).toBe(false)
  })

  it("rejects keys that start or end with an underscore", () => {
    expect(createSecretSchema.safeParse({ key: "_API_KEY", projectId: "tz4a98xxat96iws9zmbrgj3a" }).success).toBe(false)
    expect(createSecretSchema.safeParse({ key: "API_KEY_", projectId: "tz4a98xxat96iws9zmbrgj3a" }).success).toBe(false)
  })

  it("rejects consecutive underscores", () => {
    expect(createSecretSchema.safeParse({ key: "API__KEY", projectId: "tz4a98xxat96iws9zmbrgj3a" }).success).toBe(false)
  })

  it("accepts environment values when provided", () => {
    expect(createSecretSchema.parse({ key: "DB_URL", projectId: "tz4a98xxat96iws9zmbrgj3a", values: [{ environment: "DEVELOPMENT", value: "postgres://localhost" }] }).values).toHaveLength(1)
  })

  it("rejects duplicate environments", () => {
    expect(createSecretSchema.safeParse({
      key: "DB_URL",
      projectId: "tz4a98xxat96iws9zmbrgj3a",
      values: [
        { environment: "DEVELOPMENT", value: "one" },
        { environment: "DEVELOPMENT", value: "two" },
      ],
    }).success).toBe(false)
  })

  it("rejects more than three environment values", () => {
    expect(createSecretSchema.safeParse({
      key: "DB_URL",
      projectId: "tz4a98xxat96iws9zmbrgj3a",
      values: [
        { environment: "DEVELOPMENT", value: "one" },
        { environment: "STAGING", value: "two" },
        { environment: "PRODUCTION", value: "three" },
        { environment: "DEVELOPMENT", value: "four" },
      ],
    }).success).toBe(false)
  })

  it("rejects too many or oversized tags", () => {
    expect(createSecretSchema.safeParse({
      key: "DB_URL",
      projectId: "tz4a98xxat96iws9zmbrgj3a",
      tags: Array.from({ length: 11 }, (_, i) => `tag${i}`),
    }).success).toBe(false)
    expect(createSecretSchema.safeParse({
      key: "DB_URL",
      projectId: "tz4a98xxat96iws9zmbrgj3a",
      tags: ["x".repeat(33)],
    }).success).toBe(false)
  })
})

describe("updateSecretSchema", () => {
  it("allows clearing description", () => {
    expect(updateSecretSchema.parse({ description: null })).toEqual({ description: null })
  })

  it("trims description updates", () => {
    expect(updateSecretSchema.parse({ description: "  Updated  " })).toEqual({ description: "Updated" })
  })

  it("rejects duplicate environments on update", () => {
    expect(updateSecretSchema.safeParse({
      values: [
        { environment: "PRODUCTION", value: "one" },
        { environment: "PRODUCTION", value: "two" },
      ],
    }).success).toBe(false)
  })
})

describe("updateSecretValueSchema", () => {
  it("requires a non-empty value", () => {
    expect(updateSecretValueSchema.safeParse({ value: "" }).success).toBe(false)
    expect(updateSecretValueSchema.parse({ value: "secret" })).toEqual({ value: "secret" })
  })

  it("accepts multiline values up to 64 KB (PEM keys, service-account JSON)", () => {
    const pem = `-----BEGIN PRIVATE KEY-----\n${"A".repeat(1700)}\n-----END PRIVATE KEY-----`
    expect(updateSecretValueSchema.parse({ value: pem }).value).toBe(pem)
    expect(updateSecretValueSchema.safeParse({ value: "x".repeat(65536) }).success).toBe(true)
    expect(updateSecretValueSchema.safeParse({ value: "x".repeat(65537) }).success).toBe(false)
  })
})
