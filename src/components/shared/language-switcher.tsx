import { Check, Languages } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { LOCALE_META, LOCALES, useI18n, useTranslations } from "#/i18n";

export function LanguageSwitcher() {
	const { locale, setLocale } = useI18n();
	const tCommon = useTranslations("common");
	const current = LOCALE_META[locale];

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="sm"
					aria-label={tCommon("language.label")}
					className="gap-1.5 text-muted-foreground hover:text-foreground"
				>
					<Languages className="size-4 shrink-0" aria-hidden="true" />
					<span>{current.nativeLabel}</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{LOCALES.map((code) => {
					const meta = LOCALE_META[code];
					const isSelected = code === locale;
					return (
						<DropdownMenuItem
							key={code}
							onSelect={() => setLocale(code)}
							className="flex items-center justify-between gap-4 cursor-pointer"
						>
							<span>{meta.nativeLabel}</span>
							{isSelected ? (
								<Check className="size-4" aria-hidden="true" />
							) : null}
						</DropdownMenuItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
