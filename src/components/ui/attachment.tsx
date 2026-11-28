import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type * as React from "react";
import { Button } from "#/components/ui/button";

const attachmentGroupVariants = cva("w-full", {
	variants: {
		layout: {
			list: "flex flex-col gap-2",
			grid: "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3",
		},
	},
	defaultVariants: {
		layout: "list",
	},
});

function AttachmentGroup({
	className,
	layout,
	...props
}: React.ComponentProps<"ul"> & VariantProps<typeof attachmentGroupVariants>) {
	return (
		<ul
			data-slot="attachment-group"
			className={cn(attachmentGroupVariants({ layout }), className)}
			{...props}
		/>
	);
}

const attachmentVariants = cva(
	"group/attachment relative flex items-center gap-3 rounded-lg border border-border bg-card text-card-foreground transition-colors hover:bg-muted/40",
	{
		variants: {
			variant: {
				default: "px-3 py-2.5",
				card: "flex-col items-stretch overflow-hidden p-0",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	},
);

function Attachment({
	className,
	variant,
	...props
}: React.ComponentProps<"li"> & VariantProps<typeof attachmentVariants>) {
	return (
		<li
			data-slot="attachment"
			data-variant={variant ?? "default"}
			className={cn(attachmentVariants({ variant }), className)}
			{...props}
		/>
	);
}

const attachmentMediaVariants = cva(
	"flex shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground",
	{
		variants: {
			variant: {
				icon: "size-10 rounded-md border border-border/60",
				thumbnail: "size-10 rounded-md border border-border/60",
				cover: "aspect-video w-full border-b border-border/60",
			},
		},
		defaultVariants: {
			variant: "icon",
		},
	},
);

function AttachmentMedia({
	className,
	variant,
	...props
}: React.ComponentProps<"div"> & VariantProps<typeof attachmentMediaVariants>) {
	return (
		<div
			data-slot="attachment-media"
			className={cn(attachmentMediaVariants({ variant }), className)}
			{...props}
		/>
	);
}

function AttachmentContent({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="attachment-content"
			className={cn("min-w-0 flex-1 space-y-0.5", className)}
			{...props}
		/>
	);
}

function AttachmentTitle({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="attachment-title"
			className={cn("truncate text-sm font-medium text-foreground", className)}
			{...props}
		/>
	);
}

function AttachmentDescription({
	className,
	...props
}: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="attachment-description"
			className={cn("truncate text-xs text-muted-foreground", className)}
			{...props}
		/>
	);
}

function AttachmentActions({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="attachment-actions"
			className={cn("flex shrink-0 items-center gap-1", className)}
			{...props}
		/>
	);
}

function AttachmentAction({
	className,
	variant = "ghost",
	size = "icon",
	type = "button",
	...props
}: React.ComponentProps<typeof Button>) {
	return (
		<Button
			data-slot="attachment-action"
			type={type}
			variant={variant}
			size={size}
			className={cn(
				"size-7 text-muted-foreground hover:text-destructive",
				className,
			)}
			{...props}
		/>
	);
}

interface AttachmentDropzoneProps extends React.ComponentProps<"button"> {
	isDragActive?: boolean;
}

function AttachmentDropzone({
	className,
	isDragActive = false,
	type = "button",
	...props
}: AttachmentDropzoneProps) {
	return (
		<button
			data-slot="attachment-dropzone"
			data-drag-active={isDragActive}
			type={type}
			className={cn(
				"flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input bg-muted/20 px-4 py-6 text-center transition-colors outline-none hover:border-ring hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[drag-active=true]:border-primary data-[drag-active=true]:bg-primary/5",
				className,
			)}
			{...props}
		/>
	);
}

export {
	Attachment,
	AttachmentAction,
	AttachmentActions,
	AttachmentContent,
	AttachmentDescription,
	AttachmentDropzone,
	AttachmentGroup,
	AttachmentMedia,
	AttachmentTitle,
};
