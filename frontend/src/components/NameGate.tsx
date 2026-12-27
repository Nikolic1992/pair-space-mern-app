import { zodResolver } from "@hookform/resolvers/zod";
import type { UserProfile } from "@contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { PageLoader } from "@/components/Feedback";
import { Field } from "@/components/Field";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keys, useMe } from "@/hooks/queries";
import { api, errorMessage } from "@/lib/api";

/**
 * Asks for a first and last name if the account has none. The sign-up form can
 * require them, but Google, GitHub and older accounts may still lack one.
 */
export function NameGate({ children }: { children: ReactNode }) {
  const { data: me, isPending } = useMe();
  if (isPending) return <PageLoader label="Loading your account" />;
  if (me && !(me.firstName && me.lastName)) return <NameForm me={me} />;
  // If loading failed, the page behind this explains it and offers a retry.
  return children;
}

const schema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(50),
  lastName: z.string().trim().min(1, "Enter your last name").max(50),
});

function NameForm({ me }: { me: UserProfile }) {
  const client = useQueryClient();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { firstName: me.firstName, lastName: me.lastName },
  });
  const save = useMutation({
    mutationFn: api.updateMyName,
    onSuccess: (next) => client.setQueryData(keys.me, next),
    onError: (error) => toast.error(errorMessage(error)),
  });
  const { errors } = formState;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-4 py-10">
      <Logo className="text-lg" />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">What's your name?</h1>
        <p className="text-muted-foreground">It's how people recognise you in calls and chat.</p>
      </div>
      <form noValidate onSubmit={handleSubmit((name) => save.mutate(name))} className="grid gap-5">
        <Field id="firstName" label="First name" error={errors.firstName?.message}>
          <Input
            id="firstName"
            autoComplete="given-name"
            maxLength={50}
            aria-invalid={Boolean(errors.firstName)}
            aria-describedby="firstName-note"
            {...register("firstName")}
          />
        </Field>
        <Field id="lastName" label="Last name" error={errors.lastName?.message}>
          <Input
            id="lastName"
            autoComplete="family-name"
            maxLength={50}
            aria-invalid={Boolean(errors.lastName)}
            aria-describedby="lastName-note"
            {...register("lastName")}
          />
        </Field>
        <Button type="submit" disabled={save.isPending}>
          Continue
        </Button>
      </form>
    </main>
  );
}
