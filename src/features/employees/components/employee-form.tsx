import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Circle, CircleCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import {
	EMPLOYMENT_STATUSES,
	EMPLOYMENT_TYPES,
	WORK_MODES,
} from "#/features/employees/schemas";
import {
	createEmployeeFn,
	listEmployeeRolesFn,
	updateEmployeeFn,
} from "#/features/employees/server";
import { useTranslations } from "#/i18n";
import type { EmployeeDetailsWithUrls } from "#/server/services/employee.service";

type SectionId = "identity" | "contact" | "employment";

interface EmployeeFormProps {
	mode: "create" | "view" | "edit";
	initialData?: EmployeeDetailsWithUrls;
	onSwitchToEdit?: () => void;
}

export function EmployeeForm({
	mode,
	initialData,
	onSwitchToEdit,
}: EmployeeFormProps) {
	const t = useTranslations("employees");
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const isReadOnly = mode === "view";

	const [activeSection, setActiveSection] = useState<SectionId>("identity");
	const [completed, setCompleted] = useState<Record<SectionId, boolean>>({
		identity: mode !== "create",
		contact: mode !== "create",
		employment: mode !== "create",
	});

	const [firstName, setFirstName] = useState(initialData?.firstName ?? "");
	const [lastName, setLastName] = useState(initialData?.lastName ?? "");
	const [workEmail, setWorkEmail] = useState(initialData?.workEmail ?? "");
	const [nationalId, setNationalId] = useState(initialData?.nationalId ?? "");
	const [dateOfBirth, setDateOfBirth] = useState(
		initialData?.dateOfBirth ?? "",
	);
	const [primaryPhone, setPrimaryPhone] = useState(
		initialData?.primaryPhone ?? "",
	);
	const [addressStreet1, setAddressStreet1] = useState(
		initialData?.addressStreet1 ?? "",
	);
	const [addressCity, setAddressCity] = useState(
		initialData?.addressCity ?? "",
	);
	const [emergencyContactName, setEmergencyContactName] = useState(
		initialData?.emergencyContactName ?? "",
	);
	const [emergencyContactPhone, setEmergencyContactPhone] = useState(
		initialData?.emergencyContactPhone ?? "",
	);
	const [employeeRoleId, setEmployeeRoleId] = useState(
		initialData?.employeeRoleId ?? "",
	);
	const [department, setDepartment] = useState(initialData?.department ?? "");
	const [jobTitle, setJobTitle] = useState(initialData?.jobTitle ?? "");
	const [workLocation, setWorkLocation] = useState(
		initialData?.workLocation ?? "",
	);
	const [employmentType, setEmploymentType] = useState<
		(typeof EMPLOYMENT_TYPES)[number]
	>(initialData?.employmentType ?? "FULL_TIME");
	const [workMode, setWorkMode] = useState<(typeof WORK_MODES)[number]>(
		initialData?.workMode ?? "ONSITE",
	);
	const [employmentStatus, setEmploymentStatus] = useState<
		(typeof EMPLOYMENT_STATUSES)[number]
	>(initialData?.employmentStatus ?? "ACTIVE");
	const [hireDate, setHireDate] = useState(
		initialData?.hireDate ?? new Date().toISOString().slice(0, 10),
	);
	const [weeklyHoursTarget, setWeeklyHoursTarget] = useState(
		String(initialData?.weeklyHoursTarget ?? 40),
	);

	const { data: roles = [] } = useQuery({
		queryKey: ["employee-roles", initialData?.organizationId ?? null],
		queryFn: () =>
			listEmployeeRolesFn({
				data: { organizationId: initialData?.organizationId ?? null },
			}),
	});

	const saveMutation = useMutation({
		mutationFn: async () => {
			if (mode === "edit" && initialData) {
				return updateEmployeeFn({
					data: {
						id: initialData.id,
						organizationId: initialData.organizationId,
						firstName,
						lastName,
						workEmail,
						nationalId: nationalId || null,
						dateOfBirth: dateOfBirth || null,
						primaryPhone,
						addressStreet1: addressStreet1 || null,
						addressCity: addressCity || null,
						emergencyContactName: emergencyContactName || null,
						emergencyContactPhone: emergencyContactPhone || null,
						employeeRoleId,
						department: department || null,
						jobTitle,
						workLocation: workLocation || null,
						employmentType,
						workMode,
						employmentStatus,
						hireDate,
						weeklyHoursTarget: Number(weeklyHoursTarget) || 40,
					},
				});
			}

			return createEmployeeFn({
				data: {
					firstName,
					lastName,
					workEmail,
					nationalId: nationalId || null,
					dateOfBirth: dateOfBirth || null,
					primaryPhone,
					addressStreet1: addressStreet1 || null,
					addressCity: addressCity || null,
					emergencyContactName: emergencyContactName || null,
					emergencyContactPhone: emergencyContactPhone || null,
					employeeRoleId,
					department: department || null,
					jobTitle,
					employmentType,
					workMode,
					employmentStatus,
					hireDate,
					weeklyHoursTarget: Number(weeklyHoursTarget) || 40,
					employeeCode: null,
					personalEmail: null,
					gender: null,
					secondaryPhone: null,
					addressStreet2: null,
					addressState: null,
					addressPostalCode: null,
					addressCountry: null,
					emergencyContactRelationship: null,
					managerEmployeeId: null,
					endDate: null,
					workLocation: workLocation || null,
					userId: null,
				},
			});
		},
		onSuccess: () => {
			toast.success(mode === "edit" ? t("toast.updated") : t("toast.created"));
			void queryClient.invalidateQueries({ queryKey: ["employees"] });
			if (initialData) {
				void queryClient.invalidateQueries({
					queryKey: ["employee-details", initialData.id],
				});
			}
			void navigate({ to: "/employees" });
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : t("toast.error"));
		},
	});

	const sections: Array<{ id: SectionId; label: string }> = [
		{ id: "identity", label: t("sections.identity") },
		{ id: "contact", label: t("sections.contact") },
		{ id: "employment", label: t("sections.employment") },
	];

	function advance(current: SectionId, next: SectionId) {
		setCompleted((prev) => ({ ...prev, [current]: true }));
		setActiveSection(next);
	}

	return (
		<div className="grid gap-8 lg:grid-cols-[220px_1fr]">
			<nav className="flex gap-2 overflow-x-auto lg:flex-col">
				{sections.map((section) => (
					<button
						key={section.id}
						type="button"
						onClick={() => setActiveSection(section.id)}
						className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm whitespace-nowrap transition-colors ${
							activeSection === section.id
								? "bg-muted font-medium"
								: "text-muted-foreground hover:bg-muted/50"
						}`}
					>
						{completed[section.id] ? (
							<CircleCheck className="size-4 text-emerald-500" />
						) : (
							<Circle className="size-4 text-muted-foreground" />
						)}
						<span>{section.label}</span>
					</button>
				))}
			</nav>

			<form
				onSubmit={(e) => {
					e.preventDefault();
					if (!isReadOnly) {
						saveMutation.mutate();
					}
				}}
				className="space-y-6"
			>
				<Accordion
					type="single"
					collapsible
					value={activeSection}
					onValueChange={(v) => {
						if (v) setActiveSection(v as SectionId);
					}}
				>
					<AccordionItem value="identity">
						<AccordionTrigger>{t("sections.identity")}</AccordionTrigger>
						<AccordionContent className="space-y-4 pt-2">
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="emp-first">{t("fields.firstName")}</Label>
									<Input
										id="emp-first"
										value={firstName}
										onChange={(e) => setFirstName(e.target.value)}
										disabled={isReadOnly}
										required
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-last">{t("fields.lastName")}</Label>
									<Input
										id="emp-last"
										value={lastName}
										onChange={(e) => setLastName(e.target.value)}
										disabled={isReadOnly}
										required
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-email">{t("fields.workEmail")}</Label>
									<Input
										id="emp-email"
										type="email"
										value={workEmail}
										onChange={(e) => setWorkEmail(e.target.value)}
										disabled={isReadOnly}
										required
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-dob">{t("fields.dateOfBirth")}</Label>
									<Input
										id="emp-dob"
										type="date"
										value={dateOfBirth}
										onChange={(e) => setDateOfBirth(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-nid">{t("fields.nationalId")}</Label>
									<Input
										id="emp-nid"
										value={nationalId}
										onChange={(e) => setNationalId(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
							</div>
							{!isReadOnly ? (
								<div className="flex justify-end">
									<Button
										type="button"
										onClick={() => advance("identity", "contact")}
									>
										{t("actions.next")}
									</Button>
								</div>
							) : null}
						</AccordionContent>
					</AccordionItem>

					<AccordionItem value="contact">
						<AccordionTrigger>{t("sections.contact")}</AccordionTrigger>
						<AccordionContent className="space-y-4 pt-2">
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="emp-phone">{t("fields.primaryPhone")}</Label>
									<Input
										id="emp-phone"
										value={primaryPhone}
										onChange={(e) => setPrimaryPhone(e.target.value)}
										disabled={isReadOnly}
										required
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-city">{t("fields.addressCity")}</Label>
									<Input
										id="emp-city"
										value={addressCity}
										onChange={(e) => setAddressCity(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
								<div className="space-y-1.5 sm:col-span-2">
									<Label htmlFor="emp-street">
										{t("fields.addressStreet1")}
									</Label>
									<Input
										id="emp-street"
										value={addressStreet1}
										onChange={(e) => setAddressStreet1(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-em-name">
										{t("fields.emergencyContactName")}
									</Label>
									<Input
										id="emp-em-name"
										value={emergencyContactName}
										onChange={(e) => setEmergencyContactName(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-em-phone">
										{t("fields.emergencyContactPhone")}
									</Label>
									<Input
										id="emp-em-phone"
										value={emergencyContactPhone}
										onChange={(e) => setEmergencyContactPhone(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
							</div>
							{!isReadOnly ? (
								<div className="flex justify-end">
									<Button
										type="button"
										onClick={() => advance("contact", "employment")}
									>
										{t("actions.next")}
									</Button>
								</div>
							) : null}
						</AccordionContent>
					</AccordionItem>

					<AccordionItem value="employment">
						<AccordionTrigger>{t("sections.employment")}</AccordionTrigger>
						<AccordionContent className="space-y-4 pt-2">
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label>{t("fields.employeeRole")}</Label>
									<Select
										value={employeeRoleId}
										onValueChange={setEmployeeRoleId}
										disabled={isReadOnly}
									>
										<SelectTrigger>
											<SelectValue placeholder={t("fields.employeeRole")} />
										</SelectTrigger>
										<SelectContent>
											{roles.map((r) => (
												<SelectItem key={r.id} value={r.id}>
													L{r.hierarchyLevel} · {r.name}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-title">{t("fields.jobTitle")}</Label>
									<Input
										id="emp-title"
										value={jobTitle}
										onChange={(e) => setJobTitle(e.target.value)}
										disabled={isReadOnly}
										required
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-dept">{t("fields.department")}</Label>
									<Input
										id="emp-dept"
										value={department}
										onChange={(e) => setDepartment(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-location">
										{t("columns.workLocation")}
									</Label>
									<Input
										id="emp-location"
										value={workLocation}
										onChange={(e) => setWorkLocation(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-hire">{t("fields.hireDate")}</Label>
									<Input
										id="emp-hire"
										type="date"
										value={hireDate}
										onChange={(e) => setHireDate(e.target.value)}
										disabled={isReadOnly}
										required
									/>
								</div>
								<div className="space-y-1.5">
									<Label>{t("fields.employmentStatus")}</Label>
									<Select
										value={employmentStatus}
										onValueChange={(v) =>
											setEmploymentStatus(
												v as (typeof EMPLOYMENT_STATUSES)[number],
											)
										}
										disabled={isReadOnly}
									>
										<SelectTrigger>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{EMPLOYMENT_STATUSES.map((st) => (
												<SelectItem key={st} value={st}>
													{t(`enums.employmentStatus.${st}`)}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label>{t("fields.employmentType")}</Label>
									<Select
										value={employmentType}
										onValueChange={(v) =>
											setEmploymentType(v as (typeof EMPLOYMENT_TYPES)[number])
										}
										disabled={isReadOnly}
									>
										<SelectTrigger>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{EMPLOYMENT_TYPES.map((type) => (
												<SelectItem key={type} value={type}>
													{t(`enums.employmentType.${type}`)}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label>{t("fields.workMode")}</Label>
									<Select
										value={workMode}
										onValueChange={(v) =>
											setWorkMode(v as (typeof WORK_MODES)[number])
										}
										disabled={isReadOnly}
									>
										<SelectTrigger>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{WORK_MODES.map((m) => (
												<SelectItem key={m} value={m}>
													{t(`enums.workMode.${m}`)}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="emp-hours">
										{t("fields.weeklyHoursTarget")}
									</Label>
									<Input
										id="emp-hours"
										type="number"
										min={1}
										max={80}
										value={weeklyHoursTarget}
										onChange={(e) => setWeeklyHoursTarget(e.target.value)}
										disabled={isReadOnly}
									/>
								</div>
							</div>
						</AccordionContent>
					</AccordionItem>
				</Accordion>

				<div className="flex justify-end gap-2">
					<Button
						type="button"
						variant="outline"
						onClick={() => void navigate({ to: "/employees" })}
					>
						{isReadOnly ? t("actions.back") : t("actions.cancel")}
					</Button>
					{isReadOnly ? (
						onSwitchToEdit ? (
							<Button type="button" onClick={onSwitchToEdit}>
								{t("actions.edit")}
							</Button>
						) : null
					) : (
						<Button type="submit" disabled={saveMutation.isPending}>
							{mode === "edit" ? t("actions.saveChanges") : t("actions.submit")}
						</Button>
					)}
				</div>
			</form>
		</div>
	);
}
