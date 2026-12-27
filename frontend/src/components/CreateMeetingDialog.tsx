import type { MeetingType } from "@contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MEETING_TYPES } from "@/constants/meeting-types";
import { useCreateMeeting } from "@/hooks/queries";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Field } from "./Field";

const schema = z.object({
  type: z.enum(["meeting", "pair", "interview"]),
  title: z.string().max(80, "Keep it under 80 characters"),
  isPrivate: z.boolean(),
  scheduledFor: z
    .string()
    .refine((value) => !value || new Date(value).getTime() > Date.now(), "Pick a time in the future"),
  durationMinutes: z.number({ error: "Enter a number" }).int().min(5, "At least 5").max(240, "At most 240"),
  questions: z
    .string()
    .refine((value) => value.split("\n").filter((line) => line.trim()).length <= 30, "Up to 30 questions")
    .refine((value) => value.split("\n").every((line) => line.length <= 500), "Keep each under 500 characters"),
});
type FormValues = z.infer<typeof schema>;

export function CreateMeetingDialog({
  type,
  children,
}: {
  type: MeetingType;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create a meeting</DialogTitle>
          <DialogDescription>You get a link to share as soon as it exists.</DialogDescription>
        </DialogHeader>
        <CreateMeetingForm initialType={type} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateMeetingForm({
  initialType,
  onDone,
}: {
  initialType: MeetingType;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const create = useCreateMeeting();
  const { register, control, handleSubmit, setValue, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: initialType,
      title: "",
      isPrivate: initialType === "interview",
      scheduledFor: "",
      durationMinutes: 45,
      questions: "",
    },
  });
  const [type, scheduledFor] = useWatch({ control, name: ["type", "scheduledFor"] });
  const { errors } = formState;
  const isInterview = type === "interview";

  const submit = handleSubmit((values) => {
    const title = values.title.trim();
    create.mutate(
      {
        type: values.type,
        title: title || undefined,
        isPrivate: values.isPrivate,
        scheduledFor: values.scheduledFor ? new Date(values.scheduledFor).toISOString() : null,
        ...(isInterview && {
          position: title || undefined,
          durationMinutes: values.durationMinutes,
          questions: values.questions.split("\n").map((q) => q.trim()).filter(Boolean),
        }),
      },
      {
        onSuccess: (meeting) => {
          onDone();
          if (meeting.scheduledFor) {
            toast.success(`Scheduled for ${formatDateTime(meeting.scheduledFor)}`);
          } else {
            void navigate({ to: "/m/$code", params: { code: meeting.code } });
          }
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Type</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(MEETING_TYPES).map(([key, { label, icon: Icon, summary }]) => (
            <label
              key={key}
              className="cursor-pointer rounded-md border p-3 transition-colors hover:bg-accent has-checked:border-peer has-checked:bg-peer-soft has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                value={key}
                className="sr-only"
                {...register("type", {
                  onChange: () => setValue("isPrivate", key === "interview"),
                })}
              />
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Icon className="size-4" aria-hidden="true" /> {label}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">{summary}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field
        id="title"
        label={isInterview ? "Position" : "Title"}
        error={errors.title?.message}
        hint={isInterview ? "The candidate sees this as the meeting title." : undefined}
      >
        <Input
          id="title"
          placeholder={isInterview ? "Senior frontend engineer" : "Fix the flaky checkout test"}
          aria-invalid={Boolean(errors.title)}
          {...register("title")}
        />
      </Field>

      <Field
        id="scheduledFor"
        label="Start time (optional)"
        hint="Leave empty to start now."
        error={errors.scheduledFor?.message}
      >
        <Input
          id="scheduledFor"
          type="datetime-local"
          aria-invalid={Boolean(errors.scheduledFor)}
          {...register("scheduledFor")}
        />
      </Field>

      {isInterview && (
        <>
          <Field
            id="durationMinutes"
            label="Length in minutes"
            error={errors.durationMinutes?.message}
          >
            <Input
              id="durationMinutes"
              type="number"
              min={5}
              max={240}
              aria-invalid={Boolean(errors.durationMinutes)}
              {...register("durationMinutes", { valueAsNumber: true })}
            />
          </Field>
          <Field
            id="questions"
            label="Questions, one per line (optional)"
            hint="Hidden from the candidate until you reveal each one."
            error={errors.questions?.message}
          >
            <Textarea id="questions" rows={4} {...register("questions")} />
          </Field>
        </>
      )}

      <div className="flex items-start justify-between gap-4">
        <div className={cn("grid gap-1")}>
          <Label htmlFor="isPrivate">Ask before letting people in</Label>
          <p className="text-sm text-muted-foreground">
            You approve each person. Otherwise the link is enough.
          </p>
        </div>
        <Controller
          control={control}
          name="isPrivate"
          render={({ field }) => (
            <Switch id="isPrivate" checked={field.value} onCheckedChange={field.onChange} />
          )}
        />
      </div>

      <DialogFooter>
        <Button type="submit" disabled={create.isPending}>
          {scheduledFor ? "Schedule meeting" : "Create and open"}
        </Button>
      </DialogFooter>
    </form>
  );
}
