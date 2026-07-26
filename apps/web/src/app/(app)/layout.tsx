import { AppShell } from "@/components/leads/app-shell";

const ApplicationLayout = ({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element => <AppShell>{children}</AppShell>;

export default ApplicationLayout;
