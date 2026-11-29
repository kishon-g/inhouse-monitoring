import { useEffect, useMemo, useState } from "react";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
	Drawer,
	DrawerContent,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "#/components/ui/drawer";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	EMPLOYMENT_STATUSES,
	EMPLOYMENT_TYPES,
	SYSTEM_ROLE_FILTERS,
	WORK_MODES,
} from "#/features/employees/schemas";
import { useTranslations } from "#/i18n";
import type { EmployeeFilterOptions } from "#/server/repositories/employee.repository";

export interface EmployeeFilterState {
	organizationIds: string[];
	employeeRoleIds: string[];
	departments: string[];
	employmentStatuses: Array<(typeof EMPLOYMENT_STATUSES)[number]>;
	employmentTypes: Array<(typeof EMPLOYMENT_TYPES)[number]>;
	workModes: Array<(typeof WORK_MODES)[number]>;
	systemRoles: Array<(typeof SYSTEM_ROLE_FILTERS)[number]>;
}

export const EMPTY_EMPLOYEE_FILTERS: EmployeeFilterState = {
	organizationIds: [],
	employeeRoleIds: [],
	departments: [],
	employmentStatuses: [],
	employmentTypes: [],
	workModes: [],
	systemRoles: [],
};

export function countActiveEmployeeFilters(
	filters: EmployeeFilterState,
	isSuperAdmin: boolean,
): number {
	return (
		(isSuperAdmin ? filters.organizationIds.length : 0) +
		filters.employeeRoleIds.length +
		filters.departments.length +
		filters.employmentStatuses.length +
		filters.employmentTypes.length +
		filters.workModes.length +
		filters.systemRoles.length
	);
}

interface EmployeesFilterDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	isSuperAdmin: boolean;
	value: EmployeeFilterState;
	options?: EmployeeFilterOptions;
	onApply: (next: EmployeeFilterState) => void;
}

function toggleArrayItem<T extends string>(list: T[], item: T): T[] {
	return list.includes(item) ? list.filter((v) => v !== item) : [...list, item];
}

export function EmployeesFilterDrawer({
	open,
	onOpenChange,
	isSuperAdmin,
	value,
	options,
	onApply,
}: EmployeesFilterDrawerProps) {
	const t = useTranslations("employees");
	const [draft, setDraft] = useState<EmployeeFilterState>(value);
	const [orgSearch, setOrgSearch] = useState("");

	useEffect(() => {
		if (open) {
			setDraft(value);
			setOrgSearch("");
		}
	}, [open, value]);

	const activeCount = countActiveEmployeeFilters(draft, isSuperAdmin);

	const filteredOrgs = useMemo(() => {
		const orgs = options?.organizations ?? [];
		const q = orgSearch.trim().toLowerCase();
		return q ? orgs.filter((o) => o.name.toLowerCase().includes(q)) : orgs;
	}, [options?.organizations, orgSearch]);

	return (
		<Drawer direction="right" open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="flex h-full flex-col sm:max-w-md">
				<DrawerHeader className="flex flex-row items-center justify-between border-b">
					<DrawerTitle className="flex items-center gap-1">
						<span>{t("filters.title")}</span>
						{activeCount > 0 ? (
							<sup className="text-xs font-medium text-primary">
								{activeCount}
							</sup>
						) : null}
					</DrawerTitle>
					{activeCount > 0 ? (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => setDraft(EMPTY_EMPLOYEE_FILTERS)}
						>
							{t("filters.clearAll")}
						</Button>
					) : null}
				</DrawerHeader>

				<div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
					<Accordion type="single" collapsible>
						{isSuperAdmin ? (
							<AccordionItem value="organization">
								<AccordionTrigger>
									{t("filters.groups.organization")}
								</AccordionTrigger>
								<AccordionContent className="space-y-3">
									{(options?.organizations.length ?? 0) > 6 ? (
										<Input
											value={orgSearch}
											onChange={(e) => setOrgSearch(e.target.value)}
											placeholder={t("filters.searchOrganizations")}
											className="h-8 text-sm"
										/>
									) : null}
									{filteredOrgs.length === 0 ? (
										<p className="text-xs text-muted-foreground">
											{t("filters.noOptions")}
										</p>
									) : (
										<div className="space-y-2">
											{filteredOrgs.map((org) => (
												<Label
													key={org.id}
													className="flex cursor-pointer items-center gap-2 text-sm font-normal"
												>
													<Checkbox
														checked={draft.organizationIds.includes(org.id)}
														onCheckedChange={() =>
															setDraft((prev) => ({
																...prev,
																organizationIds: toggleArrayItem(
																	prev.organizationIds,
																	org.id,
																),
															}))
														}
													/>
													<span>{org.name}</span>
												</Label>
											))}
										</div>
									)}
								</AccordionContent>
							</AccordionItem>
						) : null}

						<AccordionItem value="employeeRole">
							<AccordionTrigger>
								{t("filters.groups.employeeRole")}
							</AccordionTrigger>
							<AccordionContent className="space-y-2">
								{(options?.employeeRoles.length ?? 0) === 0 ? (
									<p className="text-xs text-muted-foreground">
										{t("filters.noOptions")}
									</p>
								) : (
									options?.employeeRoles.map((role) => (
										<Label
											key={role.id}
											className="flex cursor-pointer items-center gap-2 text-sm font-normal"
										>
											<Checkbox
												checked={draft.employeeRoleIds.includes(role.id)}
												onCheckedChange={() =>
													setDraft((prev) => ({
														...prev,
														employeeRoleIds: toggleArrayItem(
															prev.employeeRoleIds,
															role.id,
														),
													}))
												}
											/>
											<span>{role.name}</span>
										</Label>
									))
								)}
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="department">
							<AccordionTrigger>
								{t("filters.groups.department")}
							</AccordionTrigger>
							<AccordionContent className="space-y-2">
								{(options?.departments.length ?? 0) === 0 ? (
									<p className="text-xs text-muted-foreground">
										{t("filters.noOptions")}
									</p>
								) : (
									options?.departments.map((dept) => (
										<Label
											key={dept}
											className="flex cursor-pointer items-center gap-2 text-sm font-normal"
										>
											<Checkbox
												checked={draft.departments.includes(dept)}
												onCheckedChange={() =>
													setDraft((prev) => ({
														...prev,
														departments: toggleArrayItem(
															prev.departments,
															dept,
														),
													}))
												}
											/>
											<span>{dept}</span>
										</Label>
									))
								)}
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="employmentStatus">
							<AccordionTrigger>
								{t("filters.groups.employmentStatus")}
							</AccordionTrigger>
							<AccordionContent className="space-y-2">
								{EMPLOYMENT_STATUSES.map((status) => (
									<Label
										key={status}
										className="flex cursor-pointer items-center gap-2 text-sm font-normal"
									>
										<Checkbox
											checked={draft.employmentStatuses.includes(status)}
											onCheckedChange={() =>
												setDraft((prev) => ({
													...prev,
													employmentStatuses: toggleArrayItem(
														prev.employmentStatuses,
														status,
													),
												}))
											}
										/>
										<span>{t(`enums.employmentStatus.${status}`)}</span>
									</Label>
								))}
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="employmentType">
							<AccordionTrigger>
								{t("filters.groups.employmentType")}
							</AccordionTrigger>
							<AccordionContent className="space-y-2">
								{EMPLOYMENT_TYPES.map((type) => (
									<Label
										key={type}
										className="flex cursor-pointer items-center gap-2 text-sm font-normal"
									>
										<Checkbox
											checked={draft.employmentTypes.includes(type)}
											onCheckedChange={() =>
												setDraft((prev) => ({
													...prev,
													employmentTypes: toggleArrayItem(
														prev.employmentTypes,
														type,
													),
												}))
											}
										/>
										<span>{t(`enums.employmentType.${type}`)}</span>
									</Label>
								))}
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="workMode">
							<AccordionTrigger>
								{t("filters.groups.workMode")}
							</AccordionTrigger>
							<AccordionContent className="space-y-2">
								{WORK_MODES.map((mode) => (
									<Label
										key={mode}
										className="flex cursor-pointer items-center gap-2 text-sm font-normal"
									>
										<Checkbox
											checked={draft.workModes.includes(mode)}
											onCheckedChange={() =>
												setDraft((prev) => ({
													...prev,
													workModes: toggleArrayItem(prev.workModes, mode),
												}))
											}
										/>
										<span>{t(`enums.workMode.${mode}`)}</span>
									</Label>
								))}
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="systemRole">
							<AccordionTrigger>
								{t("filters.groups.systemRole")}
							</AccordionTrigger>
							<AccordionContent className="space-y-2">
								{SYSTEM_ROLE_FILTERS.map((role) => (
									<Label
										key={role}
										className="flex cursor-pointer items-center gap-2 text-sm font-normal"
									>
										<Checkbox
											checked={draft.systemRoles.includes(role)}
											onCheckedChange={() =>
												setDraft((prev) => ({
													...prev,
													systemRoles: toggleArrayItem(prev.systemRoles, role),
												}))
											}
										/>
										<span>{t(`enums.systemRole.${role}`)}</span>
									</Label>
								))}
							</AccordionContent>
						</AccordionItem>
					</Accordion>
				</div>

				<DrawerFooter className="flex-row justify-end gap-2 border-t">
					<Button
						type="button"
						variant="outline"
						onClick={() => onOpenChange(false)}
					>
						{t("actions.cancel")}
					</Button>
					<Button
						type="button"
						onClick={() => {
							onApply(draft);
							onOpenChange(false);
						}}
					>
						{t("filters.apply")}
					</Button>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}
