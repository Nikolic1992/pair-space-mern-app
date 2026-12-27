import type { PublicUser } from "@contracts";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

export function UserAvatar({
  user,
  self = false,
  className,
}: {
  user: Pick<PublicUser, "name" | "imageUrl">;
  self?: boolean;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {user.imageUrl && <AvatarImage src={user.imageUrl} alt="" />}
      <AvatarFallback
        className={cn("font-medium", self ? "bg-mine-soft" : "bg-peer-soft", "text-foreground")}
      >
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
