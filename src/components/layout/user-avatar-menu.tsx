import { useNavigate } from "@tanstack/react-router";
import { LogOut, Settings } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import type { UserRole } from "#/db/schema";
import { useTranslations } from "#/i18n";
import { authClient } from "#/lib/auth-client";

interface UserAvatarMenuProps {
	user: {
		name: string;
		email: string;
		image?: string | null;
		role: UserRole;
	};
}

function getInitials(name: string, email: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
	}
	if (parts.length === 1 && parts[0].length > 0) {
		return parts[0].slice(0, 2).toUpperCase();
	}
	return email.slice(0, 2).toUpperCase();
}

export function UserAvatarMenu({ user }: UserAvatarMenuProps) {
	const navigate = useNavigate();
	const tCommon = useTranslations("common");
	const tDash = useTranslations("dashboard");
	const initials = getInitials(user.name, user.email);

	async function handleSignOut() {
		await authClient.signOut();
		toast.success(tDash("topbar.signedOutToast"));
		await navigate({ to: "/login" });
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8 rounded-full p-0"
					aria-label={user.name || user.email}
				>
					<Avatar>
						{user.image ? (
							<AvatarImage src={user.image} alt={user.name} />
						) : null}
						<AvatarFallback className="text-xs font-medium">
							{initials}
						</AvatarFallback>
					</Avatar>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="max-w-56">
				<DropdownMenuGroup>
					<DropdownMenuItem
						onSelect={() => navigate({ to: "/settings/profile" })}
						className="gap-2 cursor-pointer"
					>
						<Settings className="size-4" aria-hidden="true" />
						<span>{tDash("topbar.settings")}</span>
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem
						onSelect={handleSignOut}
						variant="destructive"
						className="gap-2 cursor-pointer"
					>
						<LogOut className="size-4" aria-hidden="true" />
						<span>{tCommon("actions.signOut")}</span>
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
