import type { InterviewFeedbackView } from "@contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { type Control, Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useInterviewMutation } from "@/hooks/queries";
import { type FeedbackInput, api, errorMessage } from "@/lib/api";
import { RECOMMENDATIONS } from "@/constants/recommendations";
import { Field } from "./Field";

const rating = z.number({ error: "Choose a score" }).int().min(1).max(5);
const schema = z.object({
  technical: rating,
  problemSolving: rating,
  communication: rating,
  recommendation: z.enum(["strong_yes", "yes", "no", "strong_no"], { error: "Choose one" }),
  summary: z.string().max(5000, "Keep it under 5000 characters"),
});

const chip =
  "cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors hover:bg-accent has-checked:border-peer has-checked:bg-peer-soft has-checked:font-medium has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50";

function Choice<Value extends string | number>({
  control,
  name,
  label,
  options,
  error,
}: {
  control: Control<FeedbackInput>;
  name: keyof FeedbackInput;
  label: string;
  options: readonly (readonly [Value, string])[];
  error?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 text-sm font-medium">{label}</legend>
          <div className="flex flex-wrap gap-2">
            {options.map(([value, text], index) => (
              <label key={value} className={chip}>
                <input
                  type="radio"
                  className="sr-only"
                  name={field.name}
                  ref={index === 0 ? field.ref : undefined}
                  checked={field.value === value}
                  onChange={() => field.onChange(value)}
                  onBlur={field.onBlur}
                />
                {text}
              </label>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </fieldset>
      )}
    />
  );
}

const SCORES = [1, 2, 3, 4, 5].map((n) => [n, String(n)] as const);

export function FeedbackForm({
  code,
  feedback,
}: {
  code: string;
  feedback: InterviewFeedbackView | null;
}) {
  const { register, control, handleSubmit, formState } = useForm<FeedbackInput>({
    resolver: zodResolver(schema),
    defaultValues: feedback ?? { summary: "" },
  });
  const { errors } = formState;
  const save = useInterviewMutation(code, (input: FeedbackInput) => api.saveFeedback(code, input));
  const submit = handleSubmit((values) =>
    save.mutate(values, {
      onSuccess: () => toast.success("Feedback saved"),
      onError: (error) => toast.error(errorMessage(error)),
    }),
  );
  const score = { control, options: SCORES };
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        Scores run from 1 (weak) to 5 (excellent). The candidate never sees this.
      </p>
      <Choice {...score} name="technical" label="Technical skills" error={errors.technical?.message} />
      <Choice {...score} name="problemSolving" label="Problem solving" error={errors.problemSolving?.message} />
      <Choice {...score} name="communication" label="Communication" error={errors.communication?.message} />
      <Choice
        control={control}
        name="recommendation"
        label="Recommendation"
        options={RECOMMENDATIONS}
        error={errors.recommendation?.message}
      />
      <Field id="summary" label="Summary (optional)" error={errors.summary?.message}>
        <Textarea id="summary" rows={5} {...register("summary")} />
      </Field>
      <Button type="submit" disabled={save.isPending} className="justify-self-start">
        {feedback ? "Update feedback" : "Save feedback"}
      </Button>
    </form>
  );
}
