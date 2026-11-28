import {
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Button } from "#/components/ui/button";

export interface SettingsContentSection {
	id: string;
	label: string;
	content: ReactNode;
}

interface SectionedSettingsLayoutProps {
	title: string;
	sections: readonly SettingsContentSection[];
	defaultOpenId?: string;
	activeId?: string;
	onActiveIdChange?: (id: string) => void;
	headerAction?: ReactNode;
	containScroll?: boolean;
}

export function SectionedSettingsLayout({
	title,
	sections,
	defaultOpenId,
	activeId: controlledActiveId,
	onActiveIdChange,
	headerAction,
	containScroll = true,
}: SectionedSettingsLayoutProps) {
	const [uncontrolledActiveId, setUncontrolledActiveId] = useState<string>(
		defaultOpenId ?? sections[0]?.id ?? "",
	);
	const activeId = controlledActiveId ?? uncontrolledActiveId;
	const accordionScrollRef = useRef<HTMLDivElement | null>(null);
	const prevControlledIdRef = useRef<string | undefined>(controlledActiveId);

	const scrollSectionIntoView = useCallback(
		(sectionId: string) => {
			if (!containScroll) {
				const element = document.getElementById(sectionId);
				element?.scrollIntoView({ behavior: "smooth", block: "start" });
				return;
			}

			window.setTimeout(() => {
				const container = accordionScrollRef.current;
				const element = document.getElementById(sectionId);
				if (!container || !element) return;
				const containerRect = container.getBoundingClientRect();
				const elRect = element.getBoundingClientRect();
				const targetTop =
					container.scrollTop + (elRect.top - containerRect.top);
				container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
			}, 220);
		},
		[containScroll],
	);

	useEffect(() => {
		if (
			controlledActiveId &&
			controlledActiveId !== prevControlledIdRef.current
		) {
			scrollSectionIntoView(controlledActiveId);
		}
		prevControlledIdRef.current = controlledActiveId;
	}, [controlledActiveId, scrollSectionIntoView]);

	function handleSelectSection(sectionId: string) {
		if (!sectionId) return;
		if (controlledActiveId === undefined) {
			setUncontrolledActiveId(sectionId);
		}
		onActiveIdChange?.(sectionId);
		scrollSectionIntoView(sectionId);
	}

	return (
		<div
			className={
				containScroll
					? "flex min-h-0 flex-1 flex-col gap-6 overflow-hidden"
					: "flex flex-1 flex-col gap-6"
			}
		>
			<div
				className={`flex shrink-0 flex-wrap items-center justify-between gap-3${containScroll ? " pt-1" : ""}`}
			>
				<h1 className="text-2xl font-semibold text-foreground">{title}</h1>
				{headerAction}
			</div>

			<div
				className={
					containScroll
						? "flex min-h-0 flex-1 flex-col gap-6 overflow-hidden lg:flex-row lg:items-stretch lg:gap-10"
						: "flex flex-1 flex-col gap-6 lg:flex-row lg:items-stretch lg:gap-10"
				}
			>
				{/* Non-collapsible secondary section sidebar inside the content area */}
				<aside
					aria-label={title}
					className={
						containScroll
							? "shrink-0 lg:w-44 lg:self-start"
							: "shrink-0 lg:sticky lg:top-20 lg:w-44 lg:self-start"
					}
				>
					<nav
						className={
							containScroll
								? "flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
								: "flex flex-wrap gap-1 lg:flex-col"
						}
					>
						{sections.map((section) => {
							const isActive = activeId === section.id;
							return (
								<Button
									key={section.id}
									type="button"
									variant="ghost"
									size="sm"
									title={section.label}
									onClick={() => handleSelectSection(section.id)}
									aria-current={isActive ? "true" : undefined}
									className={`min-w-0 shrink-0 justify-start overflow-hidden font-normal lg:w-full ${
										isActive
											? "bg-muted font-medium text-foreground hover:bg-muted"
											: "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
									}`}
								>
									<span className="truncate">{section.label}</span>
								</Button>
							);
						})}
					</nav>
				</aside>

				{/* Single-open, non-collapsible accordion sections */}
				<div
					ref={accordionScrollRef}
					className={
						containScroll
							? "min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:border-l lg:border-border lg:px-16"
							: "min-w-0 flex-1 lg:border-l lg:border-border lg:px-16"
					}
				>
					<Accordion
						type="single"
						collapsible={false}
						value={activeId}
						onValueChange={(next) => {
							if (next) {
								handleSelectSection(next);
							}
						}}
						className="w-full"
					>
						{sections.map((section) => (
							<AccordionItem
								key={section.id}
								id={section.id}
								value={section.id}
								className="scroll-mt-20"
							>
								<AccordionTrigger className="text-base font-medium text-foreground hover:no-underline">
									{section.label}
								</AccordionTrigger>
								<AccordionContent className="pt-2 pb-6">
									{section.content}
								</AccordionContent>
							</AccordionItem>
						))}
					</Accordion>
				</div>
			</div>
		</div>
	);
}
