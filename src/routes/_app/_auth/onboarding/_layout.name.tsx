import * as validators from "@/utils/validators";

import { convexQuery, useConvexMutation } from "@convex-dev/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { Route as UserTypeRoute } from "@/routes/_app/_auth/onboarding/_layout.usertype";
import { api } from "~/convex/_generated/api";
import { useForm } from "@tanstack/react-form";
import { zodValidator } from "@tanstack/zod-form-adapter";

export const Route = createFileRoute("/_app/_auth/onboarding/_layout/name")({
  component: OnboardingName,
  beforeLoad: () => ({
    title: `Your Name`,
  }),
});

export default function OnboardingName() {
  const { data: user } = useQuery(convexQuery(api.app.getCurrentUser, {}));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { mutateAsync: updateName } = useMutation({
    mutationFn: useConvexMutation(api.app.updateName),
  });
  const navigate = useNavigate();

  const form = useForm({
    validatorAdapter: zodValidator(),
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      setIsSubmitting(true);
      await updateName({
        name: value.name,
      });
      setIsSubmitting(false);
      navigate({ to: UserTypeRoute.fullPath });
    },
  });

  useEffect(() => {
    if (user?.name) {
      navigate({ to: UserTypeRoute.fullPath });
    }
  }, [user?.name]);

  return (
    <div className="mx-auto flex h-full w-full max-w-96 flex-col items-center justify-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <span className="mb-2 select-none text-6xl">👋</span>
        <h3 className="text-center text-2xl font-medium text-primary">
          Welcome!
        </h3>
        <p className="text-center text-base font-normal text-primary/60">
          Let's get started by entering your name.
        </p>
      </div>
      <form
        className="flex w-full flex-col items-start gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
      >
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="name" className="sr-only">
            Name
          </label>
          <form.Field
            name="name"
            validators={{
              onSubmit: validators.name,
            }}
            children={(field) => (
              <Input
                placeholder="Name"
                autoComplete="off"
                required
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                className={`bg-transparent ${
                  field.state.meta?.errors.length > 0 &&
                  "border-destructive focus-visible:ring-destructive"
                }`}
              />
            )}
          />
        </div>

        <div className="flex flex-col">
          {form.state.fieldMeta.name?.errors.length > 0 && (
            <span className="mb-2 text-sm text-destructive dark:text-destructive-foreground">
              {form.state.fieldMeta.name?.errors.join(" ")}
            </span>
          )}
        </div>

        <Button type="submit" size="sm" className="w-full">
          {isSubmitting ? <Loader2 className="animate-spin" /> : "Continue"}
        </Button>
      </form>

      <p className="px-6 text-center text-sm font-normal leading-normal text-primary/60">
        You can update your name at any time from your account settings.
      </p>
    </div>
  );
}
