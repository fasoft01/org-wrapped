import { Notice } from "@/components/notice";

export const metadata = { title: "Share link expired" };

export default function InvalidTeamPass() {
  return (
    <Notice
      title="This share link no longer works"
      body="It has expired, or it was cut short when it was copied. Ask the organization owner who sent it for a new one."
    />
  );
}
