import Library from "../../library";
export const metadata = { robots: { index: false, follow: false } };
export default async function Share({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <Library share={(await params).id} />;
}
