import type { EventHandlerRequest, H3Event } from "h3"
import { createHash, createHmac, randomBytes } from "node:crypto"

/**
 * Ensure required environment variables are set, throwing an error if missing.
 */
export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }

  return value
}

/**
 * Retrieves the authenticated user from the current session or API token.
 * Throws 401 if no valid session exists.
 */
export async function getUserFromSession(event: H3Event<EventHandlerRequest>): Promise<User> {
  const session = await getUserSession(event)
  if (session?.user?.id) {
    const validSession = await assertValidUserSession(event, session)
    const { id, email, name, image } = validSession.user
    return { id, email, name, image: image ?? "" }
  }

  // Fall back to API token auth (for CLI access)
  const authHeader = getHeader(event, "authorization")
  if (authHeader?.startsWith("Bearer ")) {
    const user = await db.user.findFirst({
      where: { apiToken: hashToken(authHeader.substring(7)) },
      select: { id: true, email: true, name: true, image: true, apiTokenExpiresAt: true },
    })
    if (user?.apiTokenExpiresAt && user.apiTokenExpiresAt > new Date()) {
      return { id: user.id, email: user.email, name: user.name, image: user.image ?? "" }
    }
  }

  throw createError({ statusCode: 401, statusMessage: "Unauthorized" })
}

/**
 * Generates a secure random token as a hexadecimal string.
 * Default length is 12 bytes (24 hex characters).
 */
export function generateToken(byteLength: number = 12): string {
  return randomBytes(byteLength).toString("hex")
}

/**
 * Hashes tokens before persistence/comparison to avoid storing raw bearer credentials.
 * Service tokens (st_…) use plain SHA-256; personal API tokens use HMAC-SHA256.
 */
export function hashToken(token: string): string {
  if (token.startsWith("st_")) {
    return createHash("sha256").update(token).digest("hex")
  }
  return createHmac("sha256", requireEnv("ENCRYPTION_KEY")).update(token).digest("hex")
}

/**
 * Extracts a raw service token from an Authorization header (`Bearer st_...`).
 */
export function extractServiceToken(authHeader: string | undefined): string | null {
  if (!authHeader?.startsWith("Bearer st_")) {
    return null
  }
  return authHeader.slice(7)
}

/**
 * Looks up a valid (non-expired) service token and updates lastUsedAt.
 * Throws 401 when the token is missing or expired.
 */
export async function requireServiceToken(rawToken: string) {
  const serviceToken = await db.serviceToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: {
      id: true,
      name: true,
      environment: true,
      expiresAt: true,
      projectId: true,
      project: { select: { id: true, name: true, slug: true, orgId: true } },
    },
  })
  if (!serviceToken) {
    throw createError({ statusCode: 401, statusMessage: "Invalid service token" })
  }
  if (serviceToken.expiresAt && serviceToken.expiresAt < new Date()) {
    throw createError({ statusCode: 401, statusMessage: "Service token has expired" })
  }

  await db.serviceToken.update({ where: { id: serviceToken.id }, data: { lastUsedAt: new Date() } })

  return serviceToken
}

/**
 * Generates a unique slug based on the provided base string.
 */
export async function generateSlug(base: string, orgId: string): Promise<string> {
  let cleaned = base.normalize("NFKD").replace(/[\u0300-\u036F]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
  let start = 0
  let end = cleaned.length
  while (start < end && cleaned[start] === "-") {
    start++
  }
  while (end > start && cleaned[end - 1] === "-") {
    end--
  }

  cleaned = cleaned.slice(start, end).substring(0, 50)
  if (!cleaned) {
    return crypto.randomUUID().replaceAll("-", "").slice(0, 12)
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const RESERVED_SLUGS = new Set(["organization", "preferences"])
    const slug = attempt === 0 && !RESERVED_SLUGS.has(cleaned) ? cleaned : `${cleaned}-${crypto.randomUUID().slice(0, 6)}`
    const exists = await db.project.findUnique({ where: { slug_orgId: { slug, orgId } }, select: { id: true } })
    if (!exists) {
      return slug
    }
  }

  return crypto.randomUUID().replaceAll("-", "").slice(0, 12)
}

/**
 * Ensures a user has the required role for an organization or project.
 * Organization OWNERs have implicit OWNER access on every project in that org.
 * Throws 401 if not authenticated, 403 if insufficient permissions.
 */
export async function requireRole(userId: string, scope: { type: "org", orgId: string } | { type: "project", projectId: string }, roles: Role[]) {
  if (!userId) {
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" })
  }

  let membership
  if (scope.type === "org") {
    membership = await db.orgMembership.findUnique({ where: { userId_orgId: { userId, orgId: scope.orgId } } })
  }
  else {
    const project = await db.project.findUnique({ where: { id: scope.projectId }, select: { orgId: true } })
    if (!project) {
      throw createError({ statusCode: 404, statusMessage: "Project not found" })
    }

    const orgMembership = await db.orgMembership.findUnique({ where: { userId_orgId: { userId, orgId: project.orgId } } })
    if (!orgMembership?.isActive) {
      throw createError({ statusCode: 403, statusMessage: "Forbidden: project is not in the active organization" })
    }

    // Org owners have implicit OWNER permissions on all org projects when they also hold a lower project membership (e.g. after transfer)
    if (orgMembership.role === "OWNER") {
      return { userId, projectId: scope.projectId, role: "OWNER" as Role, environment: ["DEVELOPMENT", "STAGING", "PRODUCTION"] }
    }

    membership = await db.projectMembership.findUnique({ where: { userId_projectId: { userId, projectId: scope.projectId } } })
  }
  if (!membership || !roles.includes(membership.role)) {
    throw createError({ statusCode: 403, statusMessage: "Forbidden: insufficient permissions" })
  }

  return membership
}

/**
 * Clears cached project lists for an organization owner and any extra users.
 */
export async function invalidateOrgProjectCaches(orgId: string, ...extraUserIds: string[]) {
  const owners = await db.orgMembership.findMany({ where: { orgId, role: "OWNER" }, select: { userId: true } })
  const userIds = new Set([...owners.map(o => o.userId), ...extraUserIds.filter(Boolean)])
  if (userIds.size === 0) {
    return
  }
  await deleteCached(...[...userIds].map(id => CacheKeys.userProjects(id, orgId)))
}

/**
 * Invalidates the project membership caches for a project and all its members.
 */
export async function invalidateProjectMembershipCaches(projectId: string, orgId: string, ...extraUserIds: string[]) {
  const members = await db.projectMembership.findMany({ where: { projectId }, select: { userId: true } })
  await invalidateOrgProjectCaches(orgId, ...members.map(m => m.userId), ...extraUserIds)
}

/**
 * Creates an audit log entry for a user action, capturing relevant metadata.
 */
export async function createAuditLog({ userId, orgId, projectId, serviceTokenId, action, resource, metadata, description, event }: {
  userId: string
  orgId?: string
  projectId?: string
  serviceTokenId?: string
  action: string
  resource?: string
  metadata?: Record<string, unknown>
  description?: string
  event?: H3Event<EventHandlerRequest>
}) {
  const forwarded = event?.node?.req?.headers?.["x-forwarded-for"]
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(",")[0]?.trim()) || event?.node?.req?.socket?.remoteAddress || "unknown"
  const ua = event?.node?.req?.headers?.["user-agent"] || "unknown"

  await db.auditLog.create({
    data: {
      userId,
      orgId,
      projectId,
      serviceTokenId,
      action,
      resource,
      metadata: metadata ? JSON.stringify(metadata) : undefined,
      ip,
      ua,
      description: description || `${action} performed on ${resource || "resource"}`,
    },
  })
}

/**
 * Returns the base URL used for invite links.
 */
export function getInviteBaseUrl(_event: H3Event<EventHandlerRequest>): string {
  const base = requireEnv("NUXT_PUBLIC_BASE_URL").trim()
  let end = base.length
  while (end > 0 && base[end - 1] === "/") {
    end--
  }
  return base.slice(0, end)
}

/**
 * Returns the public URL for a given binary key.
 * Throws 404 if the binary key is not recognized.
 */
export async function getBinaryBlobUrl(binaryKey: string): Promise<string> {
  const baseUrl = requireEnv("R2_PUBLIC_URL")
  const BINARIES: Record<string, string> = {
    "windkeep-linux-amd64": `${baseUrl}/binaries/windkeep-linux-amd64`,
    "windkeep-windows-amd64.exe": `${baseUrl}/binaries/windkeep-windows-amd64.exe`,
    "checksums.txt": `${baseUrl}/binaries/checksums.txt`,
  }

  const url = BINARIES[binaryKey]
  if (!url) {
    throw createError({ statusCode: 404, statusMessage: "Binary not found" })
  }

  return url
}
