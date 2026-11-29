import { createServerFn } from "@tanstack/react-start";
import {
	listTrashQuerySchema,
	trashBulkActionSchema,
} from "#/features/trash/schemas";
import {
	listTrashItems,
	permanentlyDeleteTrashItems,
	restoreTrashItems,
} from "#/server/services/trash.service";

export const listTrashItemsFn = createServerFn({ method: "POST" })
	.validator(listTrashQuerySchema)
	.handler(async ({ data }) => {
		return listTrashItems(data);
	});

export const restoreTrashItemsFn = createServerFn({ method: "POST" })
	.validator(trashBulkActionSchema)
	.handler(async ({ data }) => {
		return restoreTrashItems(data);
	});

export const permanentlyDeleteTrashItemsFn = createServerFn({ method: "POST" })
	.validator(trashBulkActionSchema)
	.handler(async ({ data }) => {
		return permanentlyDeleteTrashItems(data);
	});
