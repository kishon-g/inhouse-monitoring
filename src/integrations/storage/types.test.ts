import { describe, expect, it } from "vitest";
import {
	AttachmentValidationError,
	detectMimeFromMagicBytes,
	HOUSE_IMAGE_MAX_BYTES,
	PROOF_LETTER_MAX_BYTES,
	sanitizeFileName,
	type ValidatedAttachment,
	validateAttachmentBatch,
	validateAttachmentBuffer,
} from "#/integrations/storage/types";

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = new Uint8Array([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
]);
const WEBP_BYTES = new Uint8Array([
	0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n1 0 obj");
const DOCX_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
const SVG_BYTES = new TextEncoder().encode(
	'<svg xmlns="http://www.w3.org/2000/svg"></svg>',
);
const XML_SVG_BYTES = new TextEncoder().encode(
	'<?xml version="1.0"?><svg></svg>',
);
const HTML_BYTES = new TextEncoder().encode("<!DOCTYPE html><html></html>");

function makeValidated(
	kind: "HOUSE_IMAGE" | "PROOF_LETTER",
	mimeType: ValidatedAttachment["mimeType"],
): ValidatedAttachment {
	return {
		kind,
		fileName: "file",
		mimeType,
		extension: mimeType === "application/pdf" ? "pdf" : "jpg",
		sizeBytes: 100,
		buffer: JPEG_BYTES,
	};
}

describe("ADR-007 attachment magic-byte validation & batch limits", () => {
	describe("sanitizeFileName", () => {
		it("strips directory traversal, unsafe characters, and falls back when empty", () => {
			expect(sanitizeFileName("../../evil/<script>photo.jpg")).toBe(
				"_script_photo.jpg",
			);
			expect(sanitizeFileName("C:\\Users\\test\\my   house (1).png")).toBe(
				"my house (1).png",
			);
			expect(sanitizeFileName("   ")).toBe("attachment");
		});
	});

	describe("detectMimeFromMagicBytes", () => {
		it("detects JPEG, PNG, WebP, PDF, and DOCX from magic bytes", () => {
			expect(
				detectMimeFromMagicBytes(
					JPEG_BYTES,
					"application/octet-stream",
					"a.jpg",
				),
			).toBe("image/jpeg");
			expect(detectMimeFromMagicBytes(PNG_BYTES, "image/png", "a.png")).toBe(
				"image/png",
			);
			expect(detectMimeFromMagicBytes(WEBP_BYTES, "image/webp", "a.webp")).toBe(
				"image/webp",
			);
			expect(
				detectMimeFromMagicBytes(PDF_BYTES, "application/pdf", "proof.pdf"),
			).toBe("application/pdf");
			expect(
				detectMimeFromMagicBytes(
					DOCX_BYTES,
					"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
					"proof.docx",
				),
			).toBe(
				"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
			);
		});

		it("strictly rejects SVG, HTML, short buffers, unknown binaries, and non-DOCX ZIPs", () => {
			expect(
				detectMimeFromMagicBytes(SVG_BYTES, "image/svg+xml", "icon.svg"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(XML_SVG_BYTES, "image/png", "disguised.png"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(HTML_BYTES, "image/jpeg", "xss.jpg"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(JPEG_BYTES, "image/svg+xml", "bad.jpg"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(JPEG_BYTES, "image/jpeg", "bad.svg"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(new Uint8Array([1, 2]), "image/jpeg", "a.jpg"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(DOCX_BYTES, "application/zip", "archive.zip"),
			).toBeNull();
			expect(
				detectMimeFromMagicBytes(
					new Uint8Array([0x4d, 0x5a, 0x90, 0x00]),
					"application/octet-stream",
					"malware.exe",
				),
			).toBeNull();
		});
	});

	describe("validateAttachmentBuffer", () => {
		it("accepts valid house images and proof letters with sanitized filenames", () => {
			const img = validateAttachmentBuffer({
				buffer: PNG_BYTES,
				claimedMimeType: "image/png",
				fileName: "../front view.png",
				kind: "HOUSE_IMAGE",
			});
			expect(img).toMatchObject({
				kind: "HOUSE_IMAGE",
				fileName: "front view.png",
				mimeType: "image/png",
				extension: "png",
				sizeBytes: PNG_BYTES.byteLength,
			});

			const proof = validateAttachmentBuffer({
				buffer: PDF_BYTES,
				claimedMimeType: "application/pdf",
				fileName: "gn-letter.pdf",
				kind: "PROOF_LETTER",
			});
			expect(proof.extension).toBe("pdf");
		});

		it("rejects empty files, oversized files, SVG, and PDFs uploaded as HOUSE_IMAGE", () => {
			expect(() =>
				validateAttachmentBuffer({
					buffer: new Uint8Array(0),
					claimedMimeType: "image/jpeg",
					fileName: "empty.jpg",
					kind: "HOUSE_IMAGE",
				}),
			).toThrow(AttachmentValidationError);

			const oversizedImage = new Uint8Array(HOUSE_IMAGE_MAX_BYTES + 1);
			oversizedImage.set(JPEG_BYTES);
			expect(() =>
				validateAttachmentBuffer({
					buffer: oversizedImage,
					claimedMimeType: "image/jpeg",
					fileName: "huge.jpg",
					kind: "HOUSE_IMAGE",
				}),
			).toThrow(/5 MB/);

			const oversizedProof = new Uint8Array(PROOF_LETTER_MAX_BYTES + 1);
			oversizedProof.set(PDF_BYTES);
			expect(() =>
				validateAttachmentBuffer({
					buffer: oversizedProof,
					claimedMimeType: "application/pdf",
					fileName: "huge.pdf",
					kind: "PROOF_LETTER",
				}),
			).toThrow(/10 MB/);

			expect(() =>
				validateAttachmentBuffer({
					buffer: PDF_BYTES,
					claimedMimeType: "application/pdf",
					fileName: "doc.pdf",
					kind: "HOUSE_IMAGE",
				}),
			).toThrow(/JPEG, PNG, or WebP/);

			expect(() =>
				validateAttachmentBuffer({
					buffer: SVG_BYTES,
					claimedMimeType: "image/svg+xml",
					fileName: "xss.svg",
					kind: "PROOF_LETTER",
				}),
			).toThrow(AttachmentValidationError);
		});
	});

	describe("validateAttachmentBatch", () => {
		it("allows up to 10 house images and either 1 proof doc or up to 5 proof images", () => {
			const tenImages = Array.from({ length: 10 }, () =>
				makeValidated("HOUSE_IMAGE", "image/jpeg"),
			);
			const fiveProofImages = Array.from({ length: 5 }, () =>
				makeValidated("PROOF_LETTER", "image/png"),
			);
			const oneProofDoc = [makeValidated("PROOF_LETTER", "application/pdf")];

			expect(() => validateAttachmentBatch(tenImages, [])).not.toThrow();
			expect(() =>
				validateAttachmentBatch(tenImages, fiveProofImages),
			).not.toThrow();
			expect(() =>
				validateAttachmentBatch(tenImages, oneProofDoc),
			).not.toThrow();
		});

		it("rejects >10 house images, mixed proof doc+images, >1 proof doc, and >5 proof images", () => {
			const elevenImages = Array.from({ length: 11 }, () =>
				makeValidated("HOUSE_IMAGE", "image/jpeg"),
			);
			expect(() => validateAttachmentBatch(elevenImages, [])).toThrow(
				/maximum of 10/,
			);

			expect(() =>
				validateAttachmentBatch(
					[],
					[
						makeValidated("PROOF_LETTER", "application/pdf"),
						makeValidated("PROOF_LETTER", "image/jpeg"),
					],
				),
			).toThrow(/cannot mix/);

			expect(() =>
				validateAttachmentBatch(
					[],
					[
						makeValidated("PROOF_LETTER", "application/pdf"),
						makeValidated("PROOF_LETTER", "application/pdf"),
					],
				),
			).toThrow(/Only 1 PDF or DOCX/);

			const sixProofImages = Array.from({ length: 6 }, () =>
				makeValidated("PROOF_LETTER", "image/jpeg"),
			);
			expect(() => validateAttachmentBatch([], sixProofImages)).toThrow(
				/maximum of 5/,
			);
		});
	});
});
