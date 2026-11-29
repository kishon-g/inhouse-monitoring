import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Maximize2 } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Drawer,
	DrawerContent,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "#/components/ui/drawer";
import { Skeleton } from "#/components/ui/skeleton";
import { getEmployeeDetailsFn } from "#/features/employees/server";
import { useTranslations } from "#/i18n";

interface EmployeeDocumentsDrawerProps {
	employeeId: string | null;
	onOpenChange: (open: boolean) => void;
}

export function EmployeeDocumentsDrawer({
	employeeId,
	onOpenChange,
}: EmployeeDocumentsDrawerProps) {
	const t = useTranslations("employees");
	const [lightboxImage, setLightboxImage] = useState<{
		url: string;
		name: string;
	} | null>(null);

	const { data, isLoading } = useQuery({
		queryKey: ["employee-details", employeeId],
		queryFn: () => getEmployeeDetailsFn({ data: { id: employeeId ?? "" } }),
		enabled: Boolean(employeeId),
	});

	return (
		<>
			<Drawer
				direction="right"
				open={Boolean(employeeId)}
				onOpenChange={onOpenChange}
			>
				<DrawerContent className="flex h-full flex-col sm:max-w-md">
					<DrawerHeader className="border-b">
						<DrawerTitle>
							{data
								? `${data.firstName} ${data.lastName} — ${t("documents.title")}`
								: t("documents.title")}
						</DrawerTitle>
					</DrawerHeader>

					<div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
						{isLoading ? (
							<div className="space-y-3">
								<Skeleton className="h-16 w-full" />
								<Skeleton className="h-16 w-full" />
							</div>
						) : !data || data.attachments.length === 0 ? (
							<p className="py-8 text-center text-sm text-muted-foreground">
								{t("documents.empty")}
							</p>
						) : (
							data.attachments.map((att) => {
								const isImage = att.mimeType.startsWith("image/");
								return (
									<div
										key={att.id}
										className="space-y-2 rounded-md border p-3 text-sm"
									>
										<div className="flex items-center justify-between gap-2">
											<div className="flex min-w-0 items-center gap-2">
												<FileText className="size-4 shrink-0 text-muted-foreground" />
												<span className="truncate font-medium">
													{att.fileName}
												</span>
											</div>
											<div className="flex shrink-0 items-center gap-1">
												{isImage && att.downloadUrl ? (
													<Button
														type="button"
														variant="ghost"
														size="icon"
														aria-label={t("documents.fullscreen")}
														onClick={() =>
															setLightboxImage({
																url: att.downloadUrl ?? "",
																name: att.fileName,
															})
														}
													>
														<Maximize2 className="size-4" />
													</Button>
												) : null}
												{att.downloadUrl ? (
													<Button
														type="button"
														variant="outline"
														size="sm"
														asChild
													>
														<a
															href={att.downloadUrl}
															download={att.fileName}
															target="_blank"
															rel="noreferrer"
														>
															<Download className="mr-1.5 size-3.5" />
															{t("documents.download")}
														</a>
													</Button>
												) : null}
											</div>
										</div>
										{isImage && att.downloadUrl ? (
											<img
												src={att.downloadUrl}
												alt={att.fileName}
												className="max-h-40 w-full rounded border object-cover"
											/>
										) : null}
									</div>
								);
							})
						)}
					</div>

					<DrawerFooter className="border-t">
						<Button
							type="button"
							variant="outline"
							onClick={() => onOpenChange(false)}
						>
							{t("documents.close")}
						</Button>
					</DrawerFooter>
				</DrawerContent>
			</Drawer>

			<Dialog
				open={Boolean(lightboxImage)}
				onOpenChange={(open) => {
					if (!open) setLightboxImage(null);
				}}
			>
				<DialogContent className="max-w-3xl">
					<DialogHeader>
						<DialogTitle>{lightboxImage?.name}</DialogTitle>
					</DialogHeader>
					{lightboxImage ? (
						<img
							src={lightboxImage.url}
							alt={lightboxImage.name}
							className="max-h-[75vh] w-full rounded object-contain"
						/>
					) : null}
				</DialogContent>
			</Dialog>
		</>
	);
}
