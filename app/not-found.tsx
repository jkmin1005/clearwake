import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="shell py-24">
      <p className="font-mono text-[13px] font-semibold text-wake">404</p>
      <h1 className="mt-3 font-serif text-[32px] font-medium">페이지를 찾을 수 없습니다.</h1>
      <p className="mt-3 max-w-md text-[15px] text-muted-foreground">
        요청하신 선박 풀이나 감축 검증 보고가 존재하지 않습니다.
      </p>
      <Button nativeButton={false} className="mt-6 h-10 rounded-lg bg-wake px-5 text-white hover:bg-wake/90" render={<Link href="/" />}>
        홈으로 돌아가기
      </Button>
    </div>
  );
}
