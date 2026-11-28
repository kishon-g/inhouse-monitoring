import { CalendarIcon, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Calendar } from "#/components/ui/calendar";
import {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "#/components/ui/drawer";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { useI18n, useTranslations } from "#/i18n";
import { cn } from "#/lib/utils";
import type {
	AuditLogCategory,
	AuditLogDevice,
	AuditLogFilterOptions,
} from "#/server/repositories/audit.repository";

export const AUDIT_LOG_CATEGORIES: readonly AuditLogCategory[] = [
	"all",
	"actions_only",
	"page_views",
	"auth_security",
	"users_rbac",
];

export const AUDIT_LOG_DEVICE_OPTIONS: readonly AuditLogDevice[] = [
	"Windows",
	"macOS",
	"Linux",
	"Android",
	"iOS",
	"ChromeOS",
];

export interface AuditLogFilters {
	category: AuditLogCategory;
	action: string;
	pagePath: string;
	actorId: string;
	ipAddress: string;
	device: string;
	fromDate: string;
	toDate: string;
}

export interface AuditLogActorOption {
	id: string;
	name: string;
	email: string;
}

interface AuditLogFilterDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	appliedFilters: AuditLogFilters;
	isSuperAdmin: boolean;
	actorOptions: readonly AuditLogActorOption[];
	filterOptions: AuditLogFilterOptions;
	onApply: (nextFilters: AuditLogFilters) => void;
}

function parseIsoDate(iso: string): Date | undefined {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
	const [y, m, d] = iso.split("-").map(Number);
	return new Date(y, m - 1, d);
}

function formatIsoDate(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function AuditLogFilterDrawer({
	open,
	onOpenChange,
	appliedFilters,
	isSuperAdmin,
	actorOptions,
	filterOptions,
	onApply,
}: AuditLogFilterDrawerProps) {
	const t = useTranslations("settings");
	const { locale } = useI18n();
	const fromDateId = useId();
	const toDateId = useId();

	const [draft, setDraft] = useState<AuditLogFilters>(appliedFilters);
	const [fromCalendarOpen, setFromCalendarOpen] = useState(false);
	const [toCalendarOpen, setToCalendarOpen] = useState(false);

	useEffect(() => {
		if (open) {
			setDraft({ ...appliedFilters });
			setFromCalendarOpen(false);
			setToCalendarOpen(false);
		}
	}, [open, appliedFilters]);

	const dateFormatter = useMemo(
		() =>
			new Intl.DateTimeFormat(locale, {
				year: "numeric",
				month: "short",
				day: "2-digit",
			}),
		[locale],
	);

	const today = useMemo(() => {
		const now = new Date();
		return new Date(now.getFullYear(), now.getMonth(), now.getDate());
	}, []);

	const fromDateObj = useMemo(
		() => parseIsoDate(draft.fromDate),
		[draft.fromDate],
	);
	const toDateObj = useMemo(() => parseIsoDate(draft.toDate), [draft.toDate]);

	const isDateRangeInvalid = Boolean(
		draft.fromDate && draft.toDate && draft.fromDate > draft.toDate,
	);

	const dateRangeCount = (draft.fromDate ? 1 : 0) + (draft.toDate ? 1 : 0);

	const draftCount =
		(draft.category !== "all" ? 1 : 0) +
		(draft.action !== "all" ? 1 : 0) +
		(draft.pagePath !== "all" ? 1 : 0) +
		(isSuperAdmin && draft.actorId !== "all" ? 1 : 0) +
		(draft.ipAddress !== "all" ? 1 : 0) +
		(draft.device !== "all" ? 1 : 0) +
		dateRangeCount;

	function handleClearAll() {
		setDraft({
			category: "all",
			action: "all",
			pagePath: "all",
			actorId: "all",
			ipAddress: "all",
			device: "all",
			fromDate: "",
			toDate: "",
		});
	}

	function handleCancel() {
		setDraft({ ...appliedFilters });
		onOpenChange(false);
	}

	function handleApply() {
		if (isDateRangeInvalid) return;
		onApply(draft);
		onOpenChange(false);
	}

	return (
		<Drawer direction="right" open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
				<DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-6 py-4">
					<DrawerTitle className="text-base font-semibold">
						{t("auditLogs.filters.title")}
						{draftCount > 0 ? (
							<sup className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground tabular-nums">
								{draftCount}
							</sup>
						) : null}
					</DrawerTitle>
					<div className="flex items-center gap-1">
						{draftCount > 0 ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={handleClearAll}
								className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
							>
								{t("auditLogs.clearFilters")}
							</Button>
						) : null}
						<DrawerClose asChild>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="size-8 text-muted-foreground hover:text-foreground"
								aria-label={t("auditLogs.filters.cancel")}
							>
								<X className="size-4" aria-hidden="true" />
							</Button>
						</DrawerClose>
					</div>
				</DrawerHeader>

				<div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">
					<Accordion
						type="single"
						collapsible
						defaultValue="category"
						className="w-full"
					>
						<AccordionItem value="category">
							<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
								<span className="flex items-center gap-2">
									<span>{t("auditLogs.categoryLabel")}</span>
									{draft.category !== "all" ? (
										<Badge
											variant="secondary"
											className="h-5 px-1.5 text-[11px]"
										>
											1
										</Badge>
									) : null}
								</span>
							</AccordionTrigger>
							<AccordionContent className="pb-4">
								<Select
									value={draft.category}
									onValueChange={(val) =>
										setDraft((prev) => ({
											...prev,
											category: val as AuditLogCategory,
										}))
									}
								>
									<SelectTrigger
										aria-label={t("auditLogs.categoryLabel")}
										className="w-full"
									>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{AUDIT_LOG_CATEGORIES.map((cat) => (
											<SelectItem key={cat} value={cat}>
												{t(`auditLogs.categories.${cat}`)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="action">
							<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
								<span className="flex items-center gap-2">
									<span>{t("auditLogs.filters.actionLabel")}</span>
									{draft.action !== "all" ? (
										<Badge
											variant="secondary"
											className="h-5 px-1.5 text-[11px]"
										>
											1
										</Badge>
									) : null}
								</span>
							</AccordionTrigger>
							<AccordionContent className="pb-4">
								<Select
									value={draft.action}
									onValueChange={(val) =>
										setDraft((prev) => ({ ...prev, action: val }))
									}
								>
									<SelectTrigger
										aria-label={t("auditLogs.filters.actionLabel")}
										className="w-full"
									>
										<SelectValue
											placeholder={t("auditLogs.filters.allActions")}
										/>
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">
											{t("auditLogs.filters.allActions")}
										</SelectItem>
										{filterOptions.actions.map((action) => (
											<SelectItem key={action} value={action}>
												<span className="font-mono text-xs">{action}</span>
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="page">
							<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
								<span className="flex items-center gap-2">
									<span>{t("auditLogs.filters.pageLabel")}</span>
									{draft.pagePath !== "all" ? (
										<Badge
											variant="secondary"
											className="h-5 px-1.5 text-[11px]"
										>
											1
										</Badge>
									) : null}
								</span>
							</AccordionTrigger>
							<AccordionContent className="pb-4">
								<Select
									value={draft.pagePath}
									onValueChange={(val) =>
										setDraft((prev) => ({ ...prev, pagePath: val }))
									}
								>
									<SelectTrigger
										aria-label={t("auditLogs.filters.pageLabel")}
										className="w-full"
									>
										<SelectValue
											placeholder={t("auditLogs.filters.allPages")}
										/>
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">
											{t("auditLogs.filters.allPages")}
										</SelectItem>
										{filterOptions.pages.map((pagePath) => (
											<SelectItem key={pagePath} value={pagePath}>
												<span className="font-mono text-xs">{pagePath}</span>
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</AccordionContent>
						</AccordionItem>

						{isSuperAdmin ? (
							<AccordionItem value="user">
								<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
									<span className="flex items-center gap-2">
										<span>{t("auditLogs.userFilterLabel")}</span>
										{draft.actorId !== "all" ? (
											<Badge
												variant="secondary"
												className="h-5 px-1.5 text-[11px]"
											>
												1
											</Badge>
										) : null}
									</span>
								</AccordionTrigger>
								<AccordionContent className="pb-4">
									<Select
										value={draft.actorId}
										onValueChange={(val) =>
											setDraft((prev) => ({ ...prev, actorId: val }))
										}
									>
										<SelectTrigger
											aria-label={t("auditLogs.userFilterLabel")}
											className="w-full"
										>
											<SelectValue placeholder={t("auditLogs.allUsers")} />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="all">
												{t("auditLogs.allUsers")}
											</SelectItem>
											{actorOptions.map((actor) => (
												<SelectItem key={actor.id} value={actor.id}>
													{actor.name} ({actor.email})
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</AccordionContent>
							</AccordionItem>
						) : null}

						<AccordionItem value="ipAddress">
							<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
								<span className="flex items-center gap-2">
									<span>{t("auditLogs.filters.ipLabel")}</span>
									{draft.ipAddress !== "all" ? (
										<Badge
											variant="secondary"
											className="h-5 px-1.5 text-[11px]"
										>
											1
										</Badge>
									) : null}
								</span>
							</AccordionTrigger>
							<AccordionContent className="pb-4">
								<Select
									value={draft.ipAddress}
									onValueChange={(val) =>
										setDraft((prev) => ({ ...prev, ipAddress: val }))
									}
								>
									<SelectTrigger
										aria-label={t("auditLogs.filters.ipLabel")}
										className="w-full"
									>
										<SelectValue placeholder={t("auditLogs.filters.allIps")} />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">
											{t("auditLogs.filters.allIps")}
										</SelectItem>
										{filterOptions.ipAddresses.map((ip) => (
											<SelectItem key={ip} value={ip}>
												<span className="font-mono text-xs">{ip}</span>
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="device">
							<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
								<span className="flex items-center gap-2">
									<span>{t("auditLogs.filters.deviceLabel")}</span>
									{draft.device !== "all" ? (
										<Badge
											variant="secondary"
											className="h-5 px-1.5 text-[11px]"
										>
											1
										</Badge>
									) : null}
								</span>
							</AccordionTrigger>
							<AccordionContent className="pb-4">
								<Select
									value={draft.device}
									onValueChange={(val) =>
										setDraft((prev) => ({ ...prev, device: val }))
									}
								>
									<SelectTrigger
										aria-label={t("auditLogs.filters.deviceLabel")}
										className="w-full"
									>
										<SelectValue
											placeholder={t("auditLogs.filters.allDevices")}
										/>
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="all">
											{t("auditLogs.filters.allDevices")}
										</SelectItem>
										{AUDIT_LOG_DEVICE_OPTIONS.map((device) => (
											<SelectItem key={device} value={device}>
												{device}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="dateRange">
							<AccordionTrigger className="py-3.5 text-sm font-medium hover:no-underline">
								<span className="flex items-center gap-2">
									<span>{t("auditLogs.filters.dateRange")}</span>
									{dateRangeCount > 0 ? (
										<Badge
											variant="secondary"
											className="h-5 px-1.5 text-[11px]"
										>
											{dateRangeCount}
										</Badge>
									) : null}
								</span>
							</AccordionTrigger>
							<AccordionContent className="space-y-3 pb-4">
								<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
									<div className="space-y-1.5">
										<Label
											htmlFor={fromDateId}
											className="text-xs text-muted-foreground"
										>
											{t("auditLogs.fromDate")}
										</Label>
										<div className="relative">
											<Popover
												open={fromCalendarOpen}
												onOpenChange={setFromCalendarOpen}
											>
												<PopoverTrigger asChild>
													<Button
														id={fromDateId}
														type="button"
														variant="outline"
														className={cn(
															"h-9 w-full justify-start px-3 text-left text-sm font-normal",
															!fromDateObj && "text-muted-foreground",
															fromDateObj && "pr-8",
														)}
													>
														<CalendarIcon
															className="size-4 shrink-0 text-muted-foreground"
															aria-hidden="true"
														/>
														<span className="truncate">
															{fromDateObj
																? dateFormatter.format(fromDateObj)
																: t("auditLogs.filters.pickDate")}
														</span>
													</Button>
												</PopoverTrigger>
												<PopoverContent className="w-auto p-0" align="start">
													<Calendar
														mode="single"
														captionLayout="dropdown"
														startMonth={new Date(2020, 0)}
														endMonth={today}
														selected={fromDateObj}
														defaultMonth={fromDateObj ?? toDateObj ?? today}
														disabled={{ after: toDateObj ?? today }}
														onSelect={(date) => {
															const nextFrom = date ? formatIsoDate(date) : "";
															setDraft((prev) => ({
																...prev,
																fromDate: nextFrom,
																toDate:
																	nextFrom &&
																	prev.toDate &&
																	prev.toDate < nextFrom
																		? nextFrom
																		: prev.toDate,
															}));
															setFromCalendarOpen(false);
														}}
													/>
												</PopoverContent>
											</Popover>
											{fromDateObj ? (
												<button
													type="button"
													onClick={() =>
														setDraft((prev) => ({ ...prev, fromDate: "" }))
													}
													aria-label={t("auditLogs.clearFilters")}
													className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
												>
													<X className="size-3.5" aria-hidden="true" />
												</button>
											) : null}
										</div>
									</div>

									<div className="space-y-1.5">
										<Label
											htmlFor={toDateId}
											className="text-xs text-muted-foreground"
										>
											{t("auditLogs.toDate")}
										</Label>
										<div className="relative">
											<Popover
												open={toCalendarOpen}
												onOpenChange={setToCalendarOpen}
											>
												<PopoverTrigger asChild>
													<Button
														id={toDateId}
														type="button"
														variant="outline"
														className={cn(
															"h-9 w-full justify-start px-3 text-left text-sm font-normal",
															!toDateObj && "text-muted-foreground",
															toDateObj && "pr-8",
														)}
													>
														<CalendarIcon
															className="size-4 shrink-0 text-muted-foreground"
															aria-hidden="true"
														/>
														<span className="truncate">
															{toDateObj
																? dateFormatter.format(toDateObj)
																: t("auditLogs.filters.pickDate")}
														</span>
													</Button>
												</PopoverTrigger>
												<PopoverContent className="w-auto p-0" align="end">
													<Calendar
														mode="single"
														captionLayout="dropdown"
														startMonth={new Date(2020, 0)}
														endMonth={today}
														selected={toDateObj}
														defaultMonth={toDateObj ?? fromDateObj ?? today}
														disabled={[
															...(fromDateObj ? [{ before: fromDateObj }] : []),
															{ after: today },
														]}
														onSelect={(date) => {
															const nextTo = date ? formatIsoDate(date) : "";
															setDraft((prev) => ({
																...prev,
																fromDate:
																	nextTo &&
																	prev.fromDate &&
																	prev.fromDate > nextTo
																		? nextTo
																		: prev.fromDate,
																toDate: nextTo,
															}));
															setToCalendarOpen(false);
														}}
													/>
												</PopoverContent>
											</Popover>
											{toDateObj ? (
												<button
													type="button"
													onClick={() =>
														setDraft((prev) => ({ ...prev, toDate: "" }))
													}
													aria-label={t("auditLogs.clearFilters")}
													className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
												>
													<X className="size-3.5" aria-hidden="true" />
												</button>
											) : null}
										</div>
									</div>
								</div>
								{isDateRangeInvalid ? (
									<p role="alert" className="text-xs text-destructive">
										{t("auditLogs.filters.invalidDateRange")}
									</p>
								) : null}
							</AccordionContent>
						</AccordionItem>
					</Accordion>
				</div>

				<DrawerFooter className="flex-row items-center justify-end gap-2 border-t border-border px-6 py-4">
					<Button type="button" variant="outline" onClick={handleCancel}>
						{t("auditLogs.filters.cancel")}
					</Button>
					<Button
						type="button"
						disabled={isDateRangeInvalid}
						onClick={handleApply}
					>
						{t("auditLogs.filters.apply")}
					</Button>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}
