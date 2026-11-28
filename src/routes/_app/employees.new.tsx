import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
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
import { EMPLOYMENT_TYPES, WORK_MODES } from "#/features/employees/schemas";
import {
	createEmployeeFn,
	listEmployeeRolesFn,
} from "#/features/employees/server";
import { useTranslations } from "#/i18n";

export const Route = createFileRoute("/_app/employees/new")({
	component: NewEmployeePage,
});

type SectionId = "identity" | "contact" | "employment";

function NewEmployeePage() {
	const t = useTranslations("employees");
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [activeSection, setActiveSection] = useState<SectionId>("identity");
	const [completed, setCompleted] = useState<Record<SectionId, boolean>>({
		identity: false,
		contact: false,
		employment: false,
	});

	const [firstName, setFirstName] = useState("");
	const [lastName, setLastName] = useState("");
	const [workEmail, setWorkEmail] = useState("");
	const [nationalId, setNationalId] = useState("");
	const [dateOfBirth, setDateOfBirth] = useState("");
	const [primaryPhone, setPrimaryPhone] = useState("");
	const [addressStreet1, setAddressStreet1] = useState("");
	const [addressCity, setAddressCity] = useState("");
	const [emergencyContactName, setEmergencyContactName] = useState("");
	const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
	const [employeeRoleId, setEmployeeRoleId] = useState("");
	const [department, setDepartment] = useState("");
	const [jobTitle, setJobTitle] = useState("");
	const [employmentType, setEmploymentType] =
		useState<(typeof EMPLOYMENT_TYPES)[number]>("FULL_TIME");
	const [workMode, setWorkMode] =
		useState<(typeof WORK_MODES)[number]>("ONSITE");
	const [hireDate, setHireDate] = useState(
		new Date().toISOString().slice(0, 10),
	);
	const [weeklyHoursTarget, setWeeklyHoursTarget] = useState("40");

	const { data: roles = [] } = useQuery({
		queryKey: ["employee-roles"],
		queryFn: () => listEmployeeRolesFn({ data: {} }),
	});

	const createMutation = useMutation({
		mutationFn: () =>
			createEmployeeFn({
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
					employmentStatus: "ACTIVE",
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
					workLocation: null,
					userId: null,
				},
			}),
		onSuccess: () => {
			toast.success(t("toast.created"));
			void queryClient.invalidateQueries({ queryKey: ["employees"] });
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
		<div className="space-y-6 p-6">
			<h1 className="text-2xl font-semibold tracking-tight">
				{t("addEmployee")}
			</h1>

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
						createMutation.mutate();
					}}
					className="space-y-6"
				>
					<Accordion
						type="single"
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
											required
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="emp-last">{t("fields.lastName")}</Label>
										<Input
											id="emp-last"
											value={lastName}
											onChange={(e) => setLastName(e.target.value)}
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
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="emp-nid">{t("fields.nationalId")}</Label>
										<Input
											id="emp-nid"
											value={nationalId}
											onChange={(e) => setNationalId(e.target.value)}
										/>
									</div>
								</div>
								<div className="flex justify-end">
									<Button
										type="button"
										onClick={() => advance("identity", "contact")}
									>
										{t("actions.next")}
									</Button>
								</div>
							</AccordionContent>
						</AccordionItem>

						<AccordionItem value="contact">
							<AccordionTrigger>{t("sections.contact")}</AccordionTrigger>
							<AccordionContent className="space-y-4 pt-2">
								<div className="grid gap-4 sm:grid-cols-2">
									<div className="space-y-1.5">
										<Label htmlFor="emp-phone">
											{t("fields.primaryPhone")}
										</Label>
										<Input
											id="emp-phone"
											value={primaryPhone}
											onChange={(e) => setPrimaryPhone(e.target.value)}
											required
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="emp-city">{t("fields.addressCity")}</Label>
										<Input
											id="emp-city"
											value={addressCity}
											onChange={(e) => setAddressCity(e.target.value)}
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
										/>
									</div>
								</div>
								<div className="flex justify-end">
									<Button
										type="button"
										onClick={() => advance("contact", "employment")}
									>
										{t("actions.next")}
									</Button>
								</div>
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
											required
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="emp-dept">{t("fields.department")}</Label>
										<Input
											id="emp-dept"
											value={department}
											onChange={(e) => setDepartment(e.target.value)}
										/>
									</div>
									<div className="space-y-1.5">
										<Label htmlFor="emp-hire">{t("fields.hireDate")}</Label>
										<Input
											id="emp-hire"
											type="date"
											value={hireDate}
											onChange={(e) => setHireDate(e.target.value)}
											required
										/>
									</div>
									<div className="space-y-1.5">
										<Label>{t("fields.employmentType")}</Label>
										<Select
											value={employmentType}
											onValueChange={(v) =>
												setEmploymentType(
													v as (typeof EMPLOYMENT_TYPES)[number],
												)
											}
										>
											<SelectTrigger>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{EMPLOYMENT_TYPES.map((type) => (
													<SelectItem key={type} value={type}>
														{type}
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
										>
											<SelectTrigger>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
												{WORK_MODES.map((mode) => (
													<SelectItem key={mode} value={mode}>
														{mode}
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
							{t("actions.cancel")}
						</Button>
						<Button type="submit" disabled={createMutation.isPending}>
							{t("actions.submit")}
						</Button>
					</div>
				</form>
			</div>
		</div>
	);
}
