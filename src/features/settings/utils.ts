export function parseOsFromUserAgent(
	userAgent: string | null | undefined,
	fallback: string,
): string {
	if (!userAgent) {
		return fallback;
	}

	const ua = userAgent.toLowerCase();

	if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ipod")) {
		return "iOS";
	}
	if (ua.includes("android")) {
		return "Android";
	}
	if (ua.includes("windows")) {
		return "Windows";
	}
	if (ua.includes("mac os x") || ua.includes("macintosh")) {
		return "macOS";
	}
	if (ua.includes("cros")) {
		return "ChromeOS";
	}
	if (ua.includes("linux")) {
		return "Linux";
	}

	return fallback;
}

export function formatElapsedDuration(
	startIso: string,
	endIso: string,
): string {
	const diffMs = Math.max(
		0,
		new Date(endIso).getTime() - new Date(startIso).getTime(),
	);
	const totalMinutes = Math.floor(diffMs / (1000 * 60));

	if (totalMinutes < 1) {
		return "< 1m";
	}
	if (totalMinutes < 60) {
		return `${totalMinutes}m`;
	}

	const totalHours = Math.floor(totalMinutes / 60);
	const remMinutes = totalMinutes % 60;

	if (totalHours < 24) {
		return remMinutes > 0 ? `${totalHours}h ${remMinutes}m` : `${totalHours}h`;
	}

	const days = Math.floor(totalHours / 24);
	const remHours = totalHours % 24;
	return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}
