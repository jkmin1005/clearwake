import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="shell py-24">
      <p className="text-[13px] font-medium text-wake">404</p>
      <h1 className="mt-3 font-serif text-[32px] font-medium">이 페이지는 없습니다.</h1>
      <p className="mt-3 max-w-md text-[15px] text-muted-foreground">
        이 주소의 풀이나 보고는 목록에 없습니다.
      </p>
      <Button nativeButton={false} className="mt-6 h-10 rounded-md px-4" render={<Link href="/" />}>
        홈으로
      </Button>
    </div>
  );
}
