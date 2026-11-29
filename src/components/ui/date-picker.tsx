import { cn } from "cn";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import * as React from "react";
import { Button } from "#/components/ui/button.tsx";
import { Calendar } from "#/components/ui/calendar.tsx";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover.tsx";

function parseIsoDate(value: string): Date | undefined {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return undefined;
	return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function toIsoDate(date: Date): string {
	return format(date, "yyyy-MM-dd");
}

interface DatePickerProps {
	/** ISO date string (`YYYY-MM-DD`) or empty string. */
	value: string;
	onChange: (value: string) => void;
	id?: string;
	placeholder?: string;
	disabled?: boolean;
	/** When true, the user can clear the value. */
	clearable?: boolean;
	className?: string;
	"aria-label"?: string;
}

function DatePicker({
	value,
	onChange,
	id,
	placeholder = "Pick a date",
	disabled,
	clearable,
	className,
	"aria-label": ariaLabel,
}: DatePickerProps) {
	const [open, setOpen] = React.useState(false);
	const selected = parseIsoDate(value);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					id={id}
					type="button"
					variant="outline"
					disabled={disabled}
					aria-label={ariaLabel}
					data-empty={!selected}
					className={cn(
						"w-full justify-start text-left font-normal tabular-nums data-[empty=true]:text-muted-foreground",
						className,
					)}
				>
					<CalendarIcon className="size-4" />
					{selected ? format(selected, "PPP") : placeholder}
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-auto p-0" align="start">
				<Calendar
					mode="single"
					selected={selected}
					defaultMonth={selected}
					captionLayout="dropdown"
					onSelect={(date) => {
						onChange(date ? toIsoDate(date) : "");
						setOpen(false);
					}}
				/>
				{clearable && selected ? (
					<div className="border-t p-2">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="w-full"
							onClick={() => {
								onChange("");
								setOpen(false);
							}}
						>
							Clear
						</Button>
					</div>
				) : null}
			</PopoverContent>
		</Popover>
	);
}

export { DatePicker };
