import { zodResolver } from "@hookform/resolvers/zod";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Check, Copy, Eye, EyeOff, Loader2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "#/components/ui/form";
import {
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
} from "#/components/ui/input-otp";
import {
	createOtpCodeSchema,
	type OtpCodeInput,
} from "#/features/authentication/schemas";
import { extractTotpSecret } from "#/features/authentication/utils";
import { useTranslations } from "#/i18n";

export interface TotpEnrollmentPayload {
	totpURI: string;
	backupCodes: string[];
}

interface TotpVerificationStepProps {
	totpURI: string;
	onVerify: (code: string) => Promise<void>;
}

function formatSetupKey(secret: string): string {
	return secret.replace(/(.{4})(?=.)/g, "$1 ");
}

export function TotpVerificationStep({
	totpURI,
	onVerify,
}: TotpVerificationStepProps) {
	const t = useTranslations("auth");
	const tCommon = useTranslations("common");

	const [showSetupKey, setShowSetupKey] = useState(false);
	const [copiedKey, setCopiedKey] = useState(false);

	const otpCodeSchema = useMemo(() => createOtpCodeSchema(t), [t]);
	const totpForm = useForm<OtpCodeInput>({
		resolver: zodResolver(otpCodeSchema),
		defaultValues: { code: "" },
	});

	const totpSecret = extractTotpSecret(totpURI);
	const formattedSecret = formatSetupKey(totpSecret);

	async function handleCopySetupKey() {
		try {
			await navigator.clipboard.writeText(totpSecret);
			setCopiedKey(true);
			window.setTimeout(() => setCopiedKey(false), 2000);
			toast.success(t("setup2fa.setupKeyCopied"));
		} catch {
			toast.error(tCommon("actions.copyFailed"));
		}
	}

	async function handleSubmit(values: OtpCodeInput) {
		await onVerify(values.code);
	}

	return (
		<div className="space-y-6">
			<div className="space-y-4">
				<div className="flex justify-center">
					<div className="rounded-xl border border-border bg-white p-3.5 shadow-xs">
						<QRCodeSVG value={totpURI} size={168} level="M" />
					</div>
				</div>

				<div className="flex items-center gap-3">
					<span className="h-px flex-1 bg-border" aria-hidden="true" />
					<span className="text-xs text-muted-foreground">
						{t("setup2fa.or")}
					</span>
					<span className="h-px flex-1 bg-border" aria-hidden="true" />
				</div>

				<div className="space-y-1.5">
					<p className="text-center text-xs font-medium text-muted-foreground">
						{t("setup2fa.manualTab")}
					</p>
					<div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-1.5">
						<code
							className={`min-w-0 flex-1 truncate font-mono text-xs tracking-wider text-foreground ${showSetupKey ? "select-all" : "select-none text-muted-foreground"}`}
							title={showSetupKey ? formattedSecret : undefined}
						>
							{showSetupKey ? formattedSecret : "•••• •••• •••• ••••"}
						</code>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
							onClick={() => setShowSetupKey((prev) => !prev)}
							aria-label={
								showSetupKey
									? t("setup2fa.hideSetupKey")
									: t("setup2fa.showSetupKey")
							}
						>
							{showSetupKey ? (
								<EyeOff className="size-3.5" aria-hidden="true" />
							) : (
								<Eye className="size-3.5" aria-hidden="true" />
							)}
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
							onClick={handleCopySetupKey}
							aria-label={t("setup2fa.copySetupKey")}
						>
							{copiedKey ? (
								<Check className="size-3.5" aria-hidden="true" />
							) : (
								<Copy className="size-3.5" aria-hidden="true" />
							)}
						</Button>
					</div>
				</div>
			</div>

			<Form {...totpForm}>
				<form
					onSubmit={totpForm.handleSubmit(handleSubmit)}
					className="space-y-4"
					noValidate
				>
					<FormField
						control={totpForm.control}
						name="code"
						render={({ field }) => (
							<FormItem className="flex flex-col items-center">
								<FormLabel className="text-center">
									{t("setup2fa.code")}
								</FormLabel>
								<FormControl>
									<InputOTP
										maxLength={6}
										pattern={REGEXP_ONLY_DIGITS}
										autoComplete="one-time-code"
										containerClassName="justify-center"
										disabled={totpForm.formState.isSubmitting}
										value={field.value}
										onChange={field.onChange}
									>
										<InputOTPGroup>
											<InputOTPSlot index={0} />
											<InputOTPSlot index={1} />
											<InputOTPSlot index={2} />
											<InputOTPSlot index={3} />
											<InputOTPSlot index={4} />
											<InputOTPSlot index={5} />
										</InputOTPGroup>
									</InputOTP>
								</FormControl>
								<FormMessage className="text-center" />
							</FormItem>
						)}
					/>

					<Button
						type="submit"
						className="w-full"
						disabled={totpForm.formState.isSubmitting}
					>
						{totpForm.formState.isSubmitting ? (
							<Loader2 className="size-4 animate-spin" aria-hidden="true" />
						) : null}
						{t("setup2fa.enable")}
					</Button>
				</form>
			</Form>
		</div>
	);
}

interface BackupCodesStepProps {
	backupCodes: string[];
	continueLabel: string;
	onContinue: () => void;
}

export function BackupCodesStep({
	backupCodes,
	continueLabel,
	onContinue,
}: BackupCodesStepProps) {
	const t = useTranslations("auth");
	const tCommon = useTranslations("common");
	const confirmId = useId();

	const [copiedCodes, setCopiedCodes] = useState(false);
	const [hasConfirmedSaved, setHasConfirmedSaved] = useState(false);

	async function handleCopyCodes() {
		try {
			await navigator.clipboard.writeText(backupCodes.join("\n"));
			setCopiedCodes(true);
			setHasConfirmedSaved(true);
			window.setTimeout(() => setCopiedCodes(false), 2000);
			toast.success(t("setup2fa.backupCodesCopied"));
		} catch {
			toast.error(tCommon("actions.copyFailed"));
		}
	}

	return (
		<div className="space-y-6">
			<div className="grid grid-cols-2 gap-2 font-mono text-sm">
				{backupCodes.map((code) => (
					<div
						key={code}
						className="rounded-md bg-muted px-3 py-2 text-center select-all"
					>
						{code}
					</div>
				))}
			</div>

			<div className="space-y-4">
				<Button
					type="button"
					variant="outline"
					className="w-full"
					onClick={handleCopyCodes}
				>
					{copiedCodes ? (
						<Check className="size-4" aria-hidden="true" />
					) : (
						<Copy className="size-4" aria-hidden="true" />
					)}
					{copiedCodes ? tCommon("actions.copied") : t("setup2fa.copyCodes")}
				</Button>

				<div className="flex items-start gap-2.5">
					<Checkbox
						id={confirmId}
						checked={hasConfirmedSaved}
						onCheckedChange={(checked) =>
							setHasConfirmedSaved(checked === true)
						}
						className="mt-0.5"
					/>
					<label
						htmlFor={confirmId}
						className="cursor-pointer text-sm leading-snug text-muted-foreground select-none"
					>
						{t("setup2fa.confirmSavedCodes")}
					</label>
				</div>

				<Button
					type="button"
					className="w-full"
					disabled={!hasConfirmedSaved}
					onClick={onContinue}
				>
					{continueLabel}
				</Button>
			</div>
		</div>
	);
}
