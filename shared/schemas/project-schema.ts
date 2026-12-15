import { z } from "zod"

export const RESERVED_SLUGS = new Set(["organization", "preferences"])

export const createProjectSchema = z.object({
  name: z
    .string()
    .min(3, "Project name must be at least 3 characters")
    .max(50, "Project name must be at most 50 characters")
    .transform(val => val.trim())
    .refine(val => val.length >= 3, { message: "Project name cannot be empty" }),
  description: z.string().max(255, "Description must be at most 255 characters").transform(val => val.trim()).optional(),
  website: z.url("Website must be a valid URL").max(255, "Website URL must be at most 255 characters").optional(),
  orgId: z.cuid2(),
})

export const updateProjectSchema = z.object({
  name: z
    .string()
    .min(3, "Project name must be at least 3 characters")
    .max(50, "Project name must be at most 50 characters")
    .transform(val => val.trim())
    .refine(val => val.length >= 3, { message: "Project name cannot be empty" })
    .optional(),
  slug: z
    .string()
    .min(3, "Slug must be at least 3 characters")
    .max(50, "Slug must be at most 50 characters")
    .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens")
    .refine(val => !RESERVED_SLUGS.has(val), { message: "This slug is reserved" })
    .optional(),
  description: z.string().trim().max(255, "Description must be at most 255 characters").nullable().optional(),
  website: z.url("Website must be a valid URL").max(255, "Website URL must be at most 255 characters").nullable().optional(),
})

export const addProjectMemberSchema = z.object({
  userId: z.cuid2(),
  role: z.enum(["ADMIN", "MEMBER"]).optional().default("MEMBER"),
  environment: z.array(z.enum(["DEVELOPMENT", "STAGING", "PRODUCTION"])).min(1, "Member must be assigned to at least one environment").optional(),
})

export const updateProjectMemberSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
  environment: z.array(z.enum(["DEVELOPMENT", "STAGING", "PRODUCTION"])).min(1, "Member must be assigned to at least one environment").optional(),
}).refine(data => data.role !== undefined || data.environment !== undefined, {
  message: "At least one of role or environment must be provided",
})
export const removeProjectMemberSchema = z.object({ projectId: z.cuid2(), userId: z.cuid2() })
export const transferProjectOwnershipSchema = z.object({ newOwnerId: z.cuid2() })

export type CreateProjectInput = z.infer<typeof createProjectSchema>
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>
export type AddProjectMemberInput = z.infer<typeof addProjectMemberSchema>
export type UpdateProjectMemberInput = z.infer<typeof updateProjectMemberSchema>
export type RemoveProjectMemberInput = z.infer<typeof removeProjectMemberSchema>
export type TransferProjectOwnershipInput = z.infer<typeof transferProjectOwnershipSchema>
