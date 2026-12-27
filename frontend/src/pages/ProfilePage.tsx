import { UserProfile } from "@clerk/react";
import { Page } from "@/components/Layout";

export default function ProfilePage() {
  return (
    <Page title="Profile" description="Your name, photo, email addresses, password and active sessions.">
      <UserProfile routing="hash" />
    </Page>
  );
}
