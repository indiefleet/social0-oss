import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { Link } from "react-router-dom";
import { getXLinkUsage } from "@/api/posts";

/**
 * Shown only to a user who already has 30+ X link posts this month: the server
 * answers null before that, so nothing renders and nothing about the limit
 * reaches anyone else.
 */
export function XLinkNotice({
  enabled,
  billingHref,
}: {
  enabled: boolean;
  billingHref: string;
}) {
  const usage = useQuery({
    queryKey: ["x-link-usage"],
    queryFn: getXLinkUsage,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
  const u = usage.data;
  if (!enabled || !u) return null;
  return (
    <p className="flex items-start gap-2 text-xs text-text-muted" role="note">
      <Info className="mt-0.5 size-3.5 shrink-0 text-info" aria-hidden />
      <span>
        X link posts this month: {u.used} of {u.limit}. X charges extra for links, so link posts on X have a monthly
        limit. Posts without links are unlimited.{" "}
        {u.isAgency ? null : (
          <Link to={billingHref} className="font-medium text-accent hover:text-accent-hover">
            Upgrade to Agency
          </Link>
        )}
      </span>
    </p>
  );
}
