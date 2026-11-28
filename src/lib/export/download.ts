/**
 * Sanitizes a base filename for cross-platform browser downloads.
 */
export function sanitizeExportFileName(baseName: string): string {
	let withoutControl = "";
	for (const ch of baseName.trim()) {
		const code = ch.charCodeAt(0);
		withoutControl += code < 32 ? "-" : ch;
	}

	const cleaned = withoutControl
		.replace(/[<>:"/\\|?*]+/g, "-")
		.replace(/\s+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-+|-+$/g, "");
	return cleaned.length > 0 ? cleaned.slice(0, 120) : "export";
}

/**
 * Triggers a browser download for a Blob and cleans up the object URL.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
	if (typeof window === "undefined" || typeof document === "undefined") {
		throw new Error("File download is only supported in the browser.");
	}

	const url = URL.createObjectURL(blob);
	try {
		const link = document.createElement("a");
		link.href = url;
		link.download = fileName;
		link.rel = "noopener";
		link.style.display = "none";
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
	} finally {
		window.setTimeout(() => {
			URL.revokeObjectURL(url);
		}, 1000);
	}
}
