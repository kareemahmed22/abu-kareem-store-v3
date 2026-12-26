import type { Metadata } from "next";
import Link from "next/link";

import { StatusScreen } from "@/components/shared/status-screen";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "الصفحة دي مش موجودة" };

/** For `notFound()` inside public pages: the layout already provides the shell. */
export default function PublicNotFound() {
  return (
    <StatusScreen
      eyebrow="٤٠٤"
      title="الصفحة دي مش موجودة"
      description="يمكن الرابط اتغير أو المنتج اتشال. شوف المنتجات أو ارجع للرئيسية."
    >
      <Button asChild>
        <Link href="/products">شوف المنتجات</Link>
      </Button>
    </StatusScreen>
  );
}
