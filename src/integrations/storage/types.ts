export type AttachmentKind = "HOUSE_IMAGE" | "PROOF_LETTER";

export interface UploadObjectInput {
	key: string;
	body: Uint8Array;
	contentType: string;
	contentLength?: number;
}

export interface UploadObjectResult {
	key: string;
	sizeBytes: number;
	contentType: string;
}

export interface StorageProvider {
	readonly name: string;
	uploadObject(input: UploadObjectInput): Promise<UploadObjectResult>;
	deleteObject(key: string): Promise<void>;
	getObject(key: string): Promise<Uint8Array | null>;
	getPresignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
}

export const HOUSE_IMAGE_MAX_COUNT = 10;
export const HOUSE_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const PROOF_LETTER_MAX_IMAGES = 5;
export const PROOF_LETTER_MAX_DOCS = 1;
export const PROOF_LETTER_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIMES = [
	"image/jpeg",
	"image/png",
	"image/webp",
] as const;

export const ALLOWED_PROOF_DOC_MIMES = [
	"application/pdf",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const ALLOWED_PROOF_MIMES = [
	...ALLOWED_PROOF_DOC_MIMES,
	...ALLOWED_IMAGE_MIMES,
] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number];
export type AllowedProofDocMime = (typeof ALLOWED_PROOF_DOC_MIMES)[number];
export type AllowedProofMime = (typeof ALLOWED_PROOF_MIMES)[number];

const MIME_TO_EXTENSION: Record<AllowedProofMime, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"application/pdf": "pdf",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document":
		"docx",
};

export interface ValidatedAttachment {
	kind: AttachmentKind;
	fileName: string;
	mimeType: AllowedProofMime;
	extension: string;
	sizeBytes: number;
	buffer: Uint8Array;
}

export class AttachmentValidationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "AttachmentValidationError";
	}
}

export function sanitizeFileName(rawName: string): string {
	const baseName = rawName.split(/[\\/]/).pop() ?? "attachment";
	const cleaned = baseName
		.replace(/[^\w.\-()\s]/g, "_")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 180);
	return cleaned.length > 0 ? cleaned : "attachment";
}

function startsWithBytes(
	buffer: Uint8Array,
	prefix: readonly number[],
): boolean {
	if (buffer.length < prefix.length) return false;
	for (let i = 0; i < prefix.length; i++) {
		if (buffer[i] !== prefix[i]) return false;
	}
	return true;
}

function looksLikeSvgOrHtml(buffer: Uint8Array): boolean {
	const sample = new TextDecoder("utf-8", { fatal: false })
		.decode(buffer.subarray(0, 512))
		.trimStart()
		.toLowerCase();
	return (
		sample.startsWith("<svg") ||
		sample.startsWith("<!doctype html") ||
		sample.startsWith("<html") ||
		sample.startsWith("<script") ||
		(sample.startsWith("<?xml") && sample.includes("<svg"))
	);
}

/**
 * Inspects magic bytes to determine the real file type, never trusting client extension/MIME alone.
 */
export function detectMimeFromMagicBytes(
	buffer: Uint8Array,
	claimedMimeType: string,
	fileName: string,
): AllowedProofMime | null {
	if (buffer.length < 4) return null;

	const lowerName = fileName.toLowerCase();
	const lowerMime = claimedMimeType.toLowerCase();

	if (
		lowerMime.includes("svg") ||
		lowerName.endsWith(".svg") ||
		looksLikeSvgOrHtml(buffer)
	) {
		return null;
	}

	// JPEG: FF D8 FF
	if (startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
		return "image/jpeg";
	}

	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if (
		startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
	) {
		return "image/png";
	}

	// WebP: RIFF....WEBP
	if (
		buffer.length >= 12 &&
		startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]) &&
		buffer[8] === 0x57 &&
		buffer[9] === 0x45 &&
		buffer[10] === 0x42 &&
		buffer[11] === 0x50
	) {
		return "image/webp";
	}

	// PDF: %PDF-
	if (startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
		return "application/pdf";
	}

	// DOCX: ZIP local file header PK\x03\x04 (must also claim DOCX MIME or .docx extension)
	if (
		startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) &&
		(lowerMime ===
			"application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
			lowerName.endsWith(".docx"))
	) {
		return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
	}

	return null;
}

export function validateAttachmentBuffer(input: {
	buffer: Uint8Array;
	claimedMimeType: string;
	fileName: string;
	kind: AttachmentKind;
}): ValidatedAttachment {
	const { buffer, claimedMimeType, fileName, kind } = input;
	const sizeBytes = buffer.byteLength;

	if (sizeBytes === 0) {
		throw new AttachmentValidationError("Attachment file cannot be empty.");
	}

	const maxBytes =
		kind === "HOUSE_IMAGE" ? HOUSE_IMAGE_MAX_BYTES : PROOF_LETTER_MAX_BYTES;
	if (sizeBytes > maxBytes) {
		throw new AttachmentValidationError(
			kind === "HOUSE_IMAGE"
				? "Each house image must be 5 MB or smaller."
				: "Each proof letter file must be 10 MB or smaller.",
		);
	}

	const detectedMime = detectMimeFromMagicBytes(
		buffer,
		claimedMimeType,
		fileName,
	);
	if (!detectedMime) {
		throw new AttachmentValidationError(
			"Unsupported or invalid file format. SVG and executable files are not allowed.",
		);
	}

	if (kind === "HOUSE_IMAGE") {
		if (!(ALLOWED_IMAGE_MIMES as readonly string[]).includes(detectedMime)) {
			throw new AttachmentValidationError(
				"House images must be JPEG, PNG, or WebP.",
			);
		}
	} else if (
		!(ALLOWED_PROOF_MIMES as readonly string[]).includes(detectedMime)
	) {
		throw new AttachmentValidationError(
			"Proof letter must be a PDF, DOCX, JPEG, PNG, or WebP file.",
		);
	}

	return {
		kind,
		fileName: sanitizeFileName(fileName),
		mimeType: detectedMime,
		extension: MIME_TO_EXTENSION[detectedMime],
		sizeBytes,
		buffer,
	};
}

export function validateAttachmentBatch(
	houseImages: readonly ValidatedAttachment[],
	proofLetters: readonly ValidatedAttachment[],
): void {
	if (houseImages.length > HOUSE_IMAGE_MAX_COUNT) {
		throw new AttachmentValidationError(
			`A maximum of ${HOUSE_IMAGE_MAX_COUNT} house images is allowed.`,
		);
	}

	if (proofLetters.length === 0) {
		return;
	}

	const docFiles = proofLetters.filter((item) =>
		(ALLOWED_PROOF_DOC_MIMES as readonly string[]).includes(item.mimeType),
	);
	const imageFiles = proofLetters.filter((item) =>
		(ALLOWED_IMAGE_MIMES as readonly string[]).includes(item.mimeType),
	);

	if (docFiles.length > 0 && imageFiles.length > 0) {
		throw new AttachmentValidationError(
			"Proof letter cannot mix document files (PDF/DOCX) with images.",
		);
	}

	if (docFiles.length > PROOF_LETTER_MAX_DOCS) {
		throw new AttachmentValidationError(
			"Only 1 PDF or DOCX proof letter document is allowed.",
		);
	}

	if (imageFiles.length > PROOF_LETTER_MAX_IMAGES) {
		throw new AttachmentValidationError(
			`A maximum of ${PROOF_LETTER_MAX_IMAGES} proof letter images is allowed.`,
		);
	}
}
