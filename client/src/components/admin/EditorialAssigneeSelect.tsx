import { UserRound } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type EditorialAssignee = {
  email: string;
  name: string | null;
};

export const UNASSIGNED_EDITOR = "__unassigned__";

export function editorialAssigneeLabel(assignee: EditorialAssignee): string {
  return assignee.name?.trim() || assignee.email;
}

export function EditorialAssigneeSelect({
  assignees,
  value,
  onChange,
  disabled = false,
  className,
  ariaLabel = "Responsable editorial",
}: {
  assignees: EditorialAssignee[];
  value: string | null | undefined;
  onChange: (email: string | null) => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const normalizedValue = value?.trim().toLowerCase() || UNASSIGNED_EDITOR;
  const knownAssignee = assignees.some(
    assignee => assignee.email.toLowerCase() === normalizedValue
  );

  return (
    <Select
      value={normalizedValue}
      disabled={disabled}
      onValueChange={next => onChange(next === UNASSIGNED_EDITOR ? null : next)}
    >
      <SelectTrigger className={cn("w-full", className)} aria-label={ariaLabel}>
        <SelectValue placeholder="Sin asignar" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={UNASSIGNED_EDITOR}>Sin asignar</SelectItem>
        {!knownAssignee && normalizedValue !== UNASSIGNED_EDITOR ? (
          <SelectItem value={normalizedValue}>{normalizedValue}</SelectItem>
        ) : null}
        {assignees.map(assignee => (
          <SelectItem key={assignee.email} value={assignee.email}>
            <span className="flex min-w-0 items-center gap-2">
              <UserRound className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {editorialAssigneeLabel(assignee)}
              </span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
