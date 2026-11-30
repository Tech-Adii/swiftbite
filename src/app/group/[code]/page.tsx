import { GroupOrderRoom } from "@/components/customer/GroupOrderRoom";

export default async function GroupOrderPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <GroupOrderRoom code={code} />;
}
