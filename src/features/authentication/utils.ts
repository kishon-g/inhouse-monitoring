export function extractTotpSecret(totpUri: string): string {
	try {
		const url = new URL(totpUri);
		return url.searchParams.get("secret") ?? totpUri;
	} catch {
		return totpUri;
	}
}

export function formatRoleLabel(role: string): string {
	switch (role) {
		case "SUPER_ADMIN":
			return "Super Admin";
		case "ADMIN":
			return "Admin";
		default:
			return role;
	}
}
