import { createServerFn } from "@tanstack/react-start";
import { supportRequestSchema } from "#/features/support/schemas";
import { submitSupportRequest } from "#/server/services/support.service";

export const submitSupportRequestFn = createServerFn({ method: "POST" })
	.validator(supportRequestSchema)
	.handler(async ({ data }) => {
		return submitSupportRequest(data);
	});
