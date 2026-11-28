import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	exportAuditLogs,
	getAuditLogFilterActors,
	getAuditLogFilterOptions,
	listAuditLogs,
	recordPageView,
} from "#/server/audit/audit.service";
import {
	changeOwnPassword,
	confirmOwnEmailChange,
	deactivateOwnAccount,
	deleteOwnAccount,
	disableOwnTwoFactor,
	getOwnActiveSessions,
	getOwnPastActivity,
	getOwnTwoFactorStatus,
	regenerateOwnBackupCodes,
	requestOwnEmailChange,
	revealOwnBackupCodes,
	revokeAllOtherOwnSessions,
	revokeOwnSession,
	updateOwnProfile,
	verifyOwnEmailChange,
	verifyOwnPassword,
} from "#/server/services/settings.service";
import {
	createManagedUser,
	deleteManagedUser,
	getInactiveUserCredentials,
	listManageableUsers,
	resetManagedUserTwoFactor,
	sendManagedUserPasswordResetLink,
	updateManagedUser,
	updateManagedUserStatus,
} from "#/server/services/user-management.service";

const updateProfileInputSchema = z.object({
	firstName: z.string().trim().min(1).max(100),
	lastName: z.string().trim().min(1).max(100),
	image: z.string().nullable().optional(),
});

export const updateOwnProfileFn = createServerFn({ method: "POST" })
	.validator(updateProfileInputSchema)
	.handler(async ({ data }) => {
		return updateOwnProfile(data);
	});

const requestEmailChangeInputSchema = z.object({
	newEmail: z.email(),
	currentPassword: z.string().min(1),
});

export const verifyOwnEmailChangeFn = createServerFn({ method: "POST" })
	.validator(requestEmailChangeInputSchema)
	.handler(async ({ data }) => {
		return verifyOwnEmailChange(data);
	});

export const requestOwnEmailChangeFn = createServerFn({ method: "POST" })
	.validator(requestEmailChangeInputSchema)
	.handler(async ({ data }) => {
		return requestOwnEmailChange(data);
	});

const confirmEmailChangeInputSchema = z.object({
	otp: z
		.string()
		.trim()
		.regex(/^\d{6}$/),
});

export const confirmOwnEmailChangeFn = createServerFn({ method: "POST" })
	.validator(confirmEmailChangeInputSchema)
	.handler(async ({ data }) => {
		return confirmOwnEmailChange(data);
	});

const changePasswordInputSchema = z.object({
	currentPassword: z.string().min(1),
	newPassword: z
		.string()
		.min(12)
		.regex(/[A-Z]/)
		.regex(/[a-z]/)
		.regex(/\d/)
		.regex(/[^A-Za-z0-9]/),
});

export const changeOwnPasswordFn = createServerFn({ method: "POST" })
	.validator(changePasswordInputSchema)
	.handler(async ({ data }) => {
		return changeOwnPassword(data);
	});

export const disableOwnTwoFactorFn = createServerFn({ method: "POST" }).handler(
	async () => {
		return disableOwnTwoFactor();
	},
);

export const getOwnTwoFactorStatusFn = createServerFn({
	method: "GET",
}).handler(async () => {
	return getOwnTwoFactorStatus();
});

export const regenerateOwnBackupCodesFn = createServerFn({
	method: "POST",
}).handler(async () => {
	return regenerateOwnBackupCodes();
});

export const revealOwnBackupCodesFn = createServerFn({ method: "POST" })
	.validator(z.object({ currentPassword: z.string().min(1) }))
	.handler(async ({ data }) => {
		try {
			const { backupCodes } = await revealOwnBackupCodes(data);
			return { ok: true as const, backupCodes };
		} catch (error) {
			const message = error instanceof Error ? error.message : "";
			if (message.includes("INVALID_PASSWORD")) {
				return { ok: false as const, code: "INVALID_PASSWORD" as const };
			}
			if (message.includes("TWO_FACTOR_NOT_ENABLED")) {
				return {
					ok: false as const,
					code: "TWO_FACTOR_NOT_ENABLED" as const,
				};
			}
			throw error;
		}
	});

export const listOwnPastActivityFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getOwnPastActivity();
	},
);

export const listOwnSessionsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getOwnActiveSessions();
	},
);

export const revokeOwnSessionFn = createServerFn({ method: "POST" })
	.validator(z.object({ sessionId: z.string().min(1) }))
	.handler(async ({ data }) => {
		return revokeOwnSession(data.sessionId);
	});

export const revokeOtherSessionsFn = createServerFn({ method: "POST" }).handler(
	async () => {
		return revokeAllOtherOwnSessions();
	},
);

export const verifyOwnPasswordFn = createServerFn({ method: "POST" })
	.validator(z.object({ currentPassword: z.string().min(1) }))
	.handler(async ({ data }) => {
		return verifyOwnPassword(data);
	});
export const deactivateOwnAccountFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			currentPassword: z.string().min(1),
			confirmEmail: z.email(),
		}),
	)
	.handler(async ({ data }) => {
		return deactivateOwnAccount(data);
	});
export const deleteOwnAccountFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			currentPassword: z.string().min(1),
			confirmEmail: z.email(),
		}),
	)
	.handler(async ({ data }) => {
		return deleteOwnAccount(data);
	});

export const listManageableUsersFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return listManageableUsers();
	},
);

export const createManagedUserFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			firstName: z.string().trim().min(1).max(100),
			lastName: z.string().trim().min(1).max(100),
			email: z.email(),
			role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
		}),
	)
	.handler(async ({ data }) => {
		return createManagedUser(data);
	});

export const updateManagedUserFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			targetUserId: z.string().min(1),
			firstName: z.string().trim().min(2).max(50),
			lastName: z.string().trim().min(2).max(50),
			email: z.email().max(254),
			role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
		}),
	)
	.handler(async ({ data }) => {
		return updateManagedUser(data);
	});

export const updateManagedUserStatusFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			targetUserId: z.string().min(1),
			status: z.enum(["ACTIVE", "SUSPENDED"]),
		}),
	)
	.handler(async ({ data }) => {
		return updateManagedUserStatus(data);
	});

export const resetManagedUserTwoFactorFn = createServerFn({ method: "POST" })
	.validator(z.object({ targetUserId: z.string().min(1) }))
	.handler(async ({ data }) => {
		return resetManagedUserTwoFactor(data.targetUserId);
	});

export const deleteManagedUserFn = createServerFn({ method: "POST" })
	.validator(z.object({ targetUserId: z.string().min(1) }))
	.handler(async ({ data }) => {
		return deleteManagedUser(data.targetUserId);
	});

export const getInactiveUserCredentialsFn = createServerFn({ method: "POST" })
	.validator(z.object({ targetUserId: z.string().min(1) }))
	.handler(async ({ data }) => {
		return getInactiveUserCredentials(data.targetUserId);
	});

export const sendManagedUserPasswordResetLinkFn = createServerFn({
	method: "POST",
})
	.validator(z.object({ targetUserId: z.string().min(1) }))
	.handler(async ({ data }) => {
		return sendManagedUserPasswordResetLink(data.targetUserId);
	});

const auditLogCategorySchema = z.enum([
	"all",
	"actions_only",
	"page_views",
	"auth_security",
	"users_rbac",
]);

const auditLogDeviceSchema = z.enum([
	"Windows",
	"macOS",
	"Linux",
	"Android",
	"iOS",
	"ChromeOS",
]);

function validateAuditDateRange(
	data: { from?: string; to?: string },
	ctx: z.RefinementCtx,
) {
	if (!data.from || !data.to) return;
	const fromDate = new Date(data.from);
	const toDate = new Date(data.to);
	if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
		return;
	}
	if (fromDate > toDate) {
		ctx.addIssue({
			code: "custom",
			path: ["to"],
			message: "To date cannot be earlier than from date",
		});
	}
}

export const listAuditLogsFn = createServerFn({ method: "GET" })
	.validator(
		z
			.object({
				page: z.number().int().min(1).default(1),
				pageSize: z
					.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)])
					.default(25),
				actorId: z.string().trim().max(64).optional(),
				category: auditLogCategorySchema.default("all"),
				action: z.string().trim().max(100).optional(),
				pagePath: z.string().trim().max(300).optional(),
				ipAddress: z.string().trim().max(64).optional(),
				device: auditLogDeviceSchema.optional(),
				search: z.string().trim().max(200).optional(),
				from: z.string().trim().max(32).optional(),
				to: z.string().trim().max(32).optional(),
			})
			.superRefine(validateAuditDateRange),
	)
	.handler(async ({ data }) => {
		return listAuditLogs(data);
	});

export const getAuditLogActorsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		return getAuditLogFilterActors();
	},
);

export const getAuditLogFilterOptionsFn = createServerFn({
	method: "GET",
}).handler(async () => {
	return getAuditLogFilterOptions();
});

export const exportAuditLogsFn = createServerFn({ method: "POST" })
	.validator(
		z
			.object({
				format: z.enum(["pdf", "xlsx"]),
				actorId: z.string().trim().max(64).optional(),
				category: auditLogCategorySchema.default("all"),
				action: z.string().trim().max(100).optional(),
				pagePath: z.string().trim().max(300).optional(),
				ipAddress: z.string().trim().max(64).optional(),
				device: auditLogDeviceSchema.optional(),
				search: z.string().trim().max(200).optional(),
				from: z.string().trim().max(32).optional(),
				to: z.string().trim().max(32).optional(),
			})
			.superRefine(validateAuditDateRange),
	)
	.handler(async ({ data }) => {
		return exportAuditLogs(data);
	});

export const recordPageViewFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			pathname: z.string().trim().min(1).max(300),
			routeGroup: z.enum(["app", "settings"]).optional(),
			mode: z.enum(["view", "edit"]).optional(),
		}),
	)
	.handler(async ({ data }) => {
		return recordPageView(data);
	});
