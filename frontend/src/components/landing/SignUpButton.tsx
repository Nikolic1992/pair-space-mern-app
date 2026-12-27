import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const SignUpButton = ({ className }: { className?: string }) => (
  <Button asChild size="lg" className={`h-12 px-7 text-base ${className ?? ""}`}>
    <Link to="/sign-up/$" params={{ _splat: "" }}>
      Create an account
    </Link>
  </Button>
);
