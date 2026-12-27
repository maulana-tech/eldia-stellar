"use client";
import { isPoolId } from "@eldia/stellar";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PoolScreen } from "../../../../components/market/PoolScreen";
import { SubHeader } from "../../../../components/ui/SubHeader";

export default function PoolPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="flex flex-col">
      <SubHeader title="Pool" />
      {isPoolId(id) ? (
        <PoolScreen id={id} />
      ) : (
        <p className="text-[14px] text-muted">
          There is no such pool here.{" "}
          <Link href="/pools" className="text-ink underline">
            See the pools
          </Link>
        </p>
      )}
    </div>
  );
}
